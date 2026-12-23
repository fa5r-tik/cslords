import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth";
import {
  DEVICE_COOKIE,
  DEVICE_RETENTION_DAYS,
  SESSION_COOKIE,
  VISITOR_RETENTION_DAYS,
  VISIT_RETENTION_DAYS,
  clearAllTrackingCookies,
  getConsentStatusFromCookieStore,
  setConsentPreferenceCookie,
  setDeviceCookies,
  verifySignedDeviceId,
} from "@/lib/privacy";
import { checkRateLimit } from "@/lib/rateLimit";
import { markConsentWithdrawnInDb, resolveOrCreateDeviceSession } from "@/lib/visitorIdentity";

const consentSchema = z.object({
  status: z.enum(["accepted", "declined", "withdrawn"]),
  fingerprintId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,128}$/)
    .optional(),
});

export async function GET() {
  const jar = cookies();
  const consent = getConsentStatusFromCookieStore(jar);
  const deviceId = verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value);
  return NextResponse.json(
    {
      consent,
      hasDeviceCookie: Boolean(deviceId && consent === "accepted"),
      retentionDays: {
        visits: VISIT_RETENTION_DAYS,
        devices: DEVICE_RETENTION_DAYS,
        visitors: VISITOR_RETENTION_DAYS,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  const limit = checkRateLimit("consent", ip, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many consent requests" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const parsed = consentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid consent status" }, { status: 400 });
  }

  const jar = cookies();
  const existingDeviceId = verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value);

  if (parsed.data.status !== "accepted") {
    if (parsed.data.status === "withdrawn" && existingDeviceId) {
      await markConsentWithdrawnInDb(existingDeviceId);
    }
    const res = NextResponse.json(
      { ok: true, consent: parsed.data.status, trackingActive: false },
      { headers: { "Cache-Control": "no-store" } }
    );
    setConsentPreferenceCookie(res, parsed.data.status);
    clearAllTrackingCookies(res);
    return res;
  }

  const ua = req.headers.get("user-agent") || null;
  const sid = jar.get(SESSION_COOKIE)?.value || crypto.randomUUID();
  const resolved = await resolveOrCreateDeviceSession({
    existingDeviceId,
    fingerprintId: parsed.data.fingerprintId || null,
    ip,
    ua,
  });

  const res = NextResponse.json(
    {
      ok: true,
      consent: "accepted",
      trackingActive: true,
      matchSource: resolved.matchSource,
      probableMatch: Boolean(resolved.probableMatchVisitorId),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  setConsentPreferenceCookie(res, "accepted");
  setDeviceCookies(res, resolved.deviceId, sid);
  return res;
}
