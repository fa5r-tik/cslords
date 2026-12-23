import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientIp } from "./auth";
import {
  DEVICE_COOKIE,
  SESSION_COOKIE,
  hasAcceptedConsent,
  setDeviceCookies,
  verifySignedDeviceId,
} from "./privacy";
import { recordConsentedVisit, resolveOrCreateDeviceSession } from "./visitorIdentity";

const BOT = /bot|crawl|spider|slurp|preview|headless|curl|wget/i;

export async function record(
  req: Request,
  event: { type: "page_view" | "folder_view" | "file_click"; path: string; referrer?: string },
  extra: { fingerprintId?: string | null; subject?: string | null; folder?: string | null; file?: string | null } = {},
  targetResponse?: NextResponse
) {
  const ua = req.headers.get("user-agent") || null;
  const jar = cookies();

  // Strict privacy gate: NEVER set identifying cookies or record tracking without explicit consent
  if ((ua && BOT.test(ua)) || jar.get("admin_session") || !hasAcceptedConsent(jar)) {
    return { tracked: false as const };
  }

  const ip = clientIp(req.headers);
  const existingDeviceId = verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value);
  const sid = jar.get(SESSION_COOKIE)?.value || crypto.randomUUID();

  const resolved = await resolveOrCreateDeviceSession({
    existingDeviceId,
    fingerprintId: extra.fingerprintId || null,
    ip,
    ua,
  });

  if (targetResponse) {
    setDeviceCookies(targetResponse, resolved.deviceId, sid);
  }

  await recordConsentedVisit({
    visitorId: resolved.visitorId,
    deviceId: resolved.deviceId,
    sessionId: sid,
    eventType: event.type,
    path: event.path,
    matchSource: resolved.matchSource,
    ip,
    ua,
    subject: extra.subject || null,
    folder: extra.folder || null,
    file: extra.file || null,
    migrationPending: resolved.migrationPending,
  });

  return {
    tracked: true as const,
    deviceId: resolved.deviceId,
    sessionId: sid,
    matchSource: resolved.matchSource,
    matchConfidence: resolved.matchConfidence,
    probableMatch: Boolean(resolved.probableMatchVisitorId),
  };
}
