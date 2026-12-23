import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth";
import {
  DEVICE_COOKIE,
  LEGACY_VID_COOKIE,
  SESSION_COOKIE,
  clearAllTrackingCookies,
  setConsentPreferenceCookie,
  verifySignedDeviceId,
} from "@/lib/privacy";
import { checkRateLimit } from "@/lib/rateLimit";
import { deleteCallerVisitorData } from "@/lib/visitorIdentity";

const forgetSchema = z.object({
  confirm: z.literal(true),
});

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  const limit = checkRateLimit("privacy-forget", ip, 5, 300_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many deletion requests. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const parsed = forgetSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Explicit confirmation is required" }, { status: 400 });
  }

  // Strictly derive identity ONLY from verified HTTP-only cookies (never accept arbitrary IDs from body)
  const jar = cookies();
  const deviceId = verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value);
  const legacyVid = jar.get(LEGACY_VID_COOKIE)?.value || null;
  const legacySid = jar.get(SESSION_COOKIE)?.value || null;

  const delRes = await deleteCallerVisitorData({ deviceId, legacyVid, legacySid });
  if (!delRes.ok) {
    return NextResponse.json({ ok: false, error: "Failed to delete stored visitor data" }, { status: 500 });
  }

  const res = NextResponse.json(
    {
      ok: true,
      consent: "declined",
      deleted: delRes.deleted || {},
      migrationPending: Boolean(delRes.migrationPending),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  setConsentPreferenceCookie(res, "declined");
  clearAllTrackingCookies(res);
  return res;
}
