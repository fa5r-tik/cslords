import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth";
import {
  DEVICE_COOKIE,
  GOOGLE_NONCE_COOKIE,
  GOOGLE_NONCE_MAX_AGE_SEC,
  SESSION_COOKIE,
  hasAcceptedConsent,
  hashSha256Hex,
  isProdEnv,
  issueGoogleNonceToken,
  setDeviceCookies,
  verifyGoogleNonceCookie,
  verifySignedDeviceId,
} from "@/lib/privacy";
import { checkRateLimit } from "@/lib/rateLimit";
import { linkGoogleAccountToDevice } from "@/lib/visitorIdentity";

const oneTapSchema = z.object({
  credential: z.string().min(20).max(4096),
  fingerprintId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,128}$/)
    .optional(),
});

function getGoogleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
}

export async function GET(req: Request) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return NextResponse.json({ ok: true, enabled: false }, { headers: { "Cache-Control": "no-store" } });
  }

  if (!hasAcceptedConsent(cookies())) {
    return NextResponse.json({ ok: false, enabled: false, error: "Consent required" }, { status: 403 });
  }

  const ip = clientIp(req.headers);
  const limit = checkRateLimit("google-nonce", ip, 12, 300_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many auth challenge requests" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const rawNonce = crypto.randomUUID();
  const jti = crypto.randomUUID();
  const nonceHash = hashSha256Hex(rawNonce);
  const signedCookie = await issueGoogleNonceToken(nonceHash, jti);

  const res = NextResponse.json(
    { ok: true, enabled: true, clientId, nonce: nonceHash },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(GOOGLE_NONCE_COOKIE, signedCookie, {
    httpOnly: true,
    secure: isProdEnv(),
    sameSite: "lax",
    path: "/",
    maxAge: GOOGLE_NONCE_MAX_AGE_SEC,
  });
  return res;
}

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  const limit = checkRateLimit("google-onetap", ip, 12, 300_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many authentication attempts" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const jar = cookies();
  if (!hasAcceptedConsent(jar)) {
    return NextResponse.json({ ok: false, error: "Consent required before linking account" }, { status: 403 });
  }

  const parsed = oneTapSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid Google credential payload" }, { status: 400 });
  }

  const nonceCookie = await verifyGoogleNonceCookie(jar.get(GOOGLE_NONCE_COOKIE)?.value);
  if (!nonceCookie) {
    const failRes = NextResponse.json({ ok: false, error: "Missing or expired Google One Tap nonce" }, { status: 401 });
    failRes.cookies.set(GOOGLE_NONCE_COOKIE, "", { httpOnly: true, secure: isProdEnv(), sameSite: "lax", path: "/", maxAge: 0 });
    return failRes;
  }

  const currentDeviceId = verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value);
  const ua = req.headers.get("user-agent") || null;

  const linked = await linkGoogleAccountToDevice({
    credential: parsed.data.credential,
    expectedNonceHash: nonceCookie.nonceHash,
    currentDeviceId,
    fingerprintId: parsed.data.fingerprintId || null,
    ip,
    ua,
  });

  if (!linked.ok) {
    const failRes = NextResponse.json({ ok: false, error: linked.error }, { status: linked.status });
    failRes.cookies.set(GOOGLE_NONCE_COOKIE, "", { httpOnly: true, secure: isProdEnv(), sameSite: "lax", path: "/", maxAge: 0 });
    return failRes;
  }

  const sid = jar.get(SESSION_COOKIE)?.value || crypto.randomUUID();
  const res = NextResponse.json(
    {
      ok: true,
      linked: true,
      email: linked.email,
      rotatedDeviceForAccountSwitch: linked.rotatedDeviceForAccountSwitch,
      mergedSameGoogle: linked.mergedSameGoogle,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(GOOGLE_NONCE_COOKIE, "", { httpOnly: true, secure: isProdEnv(), sameSite: "lax", path: "/", maxAge: 0 });
  setDeviceCookies(res, linked.deviceId, sid);
  return res;
}
