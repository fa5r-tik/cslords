import { createHash, createHmac, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const CONSENT_COOKIE = "cslords_consent";
export const DEVICE_COOKIE = "cslords_device_id";
export const SESSION_COOKIE = "sid";
export const LEGACY_VID_COOKIE = "vid";
export const GOOGLE_NONCE_COOKIE = "cslords_g_nonce";

export const VISIT_RETENTION_DAYS = 90;
export const DEVICE_RETENTION_DAYS = 180;
export const VISITOR_RETENTION_DAYS = 180;
export const DEVICE_COOKIE_MAX_AGE_SEC = DEVICE_RETENTION_DAYS * 24 * 60 * 60; // 180 days
export const SESSION_COOKIE_MAX_AGE_SEC = 1800; // 30 minutes
export const GOOGLE_NONCE_MAX_AGE_SEC = 300; // 5 minutes

export type ConsentStatus = "accepted" | "declined" | "withdrawn" | "unset";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSecretString(): string {
  return process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!";
}

function getSecretBytes(): Uint8Array {
  return new TextEncoder().encode(getSecretString());
}

export function isProdEnv(): boolean {
  return process.env.NODE_ENV === "production";
}

export function hashSha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

export function getConsentStatusFromCookieStore(jar = cookies()): ConsentStatus {
  const val = jar.get(CONSENT_COOKIE)?.value;
  if (val === "accepted" || val === "declined" || val === "withdrawn") return val;
  return "unset";
}

export function hasAcceptedConsent(jar = cookies()): boolean {
  return getConsentStatusFromCookieStore(jar) === "accepted";
}

export function signDeviceId(deviceId: string): string {
  const mac = createHmac("sha256", getSecretString()).update(`device:${deviceId}`).digest("hex");
  return `${deviceId}.${mac}`;
}

export function verifySignedDeviceId(token?: string | null): string | null {
  if (!token) return null;
  const idx = token.indexOf(".");
  if (idx <= 0) return null;
  const id = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  if (!UUID_RE.test(id) || !/^[0-9a-f]{64}$/i.test(sig)) return null;
  const expected = createHmac("sha256", getSecretString()).update(`device:${id}`).digest("hex");
  return constantTimeEquals(sig, expected) ? id.toLowerCase() : null;
}

export function setConsentPreferenceCookie(res: NextResponse, status: "accepted" | "declined" | "withdrawn") {
  res.cookies.set(CONSENT_COOKIE, status, {
    httpOnly: false, // UI banner reads consent preference (non-identifying state only)
    secure: isProdEnv(),
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE_SEC,
  });
}

export function setDeviceCookies(res: NextResponse, deviceId: string, sessionId: string) {
  const secure = isProdEnv();
  res.cookies.set(DEVICE_COOKIE, signDeviceId(deviceId), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE_SEC, // Matches 180-day device retention policy
  });
  res.cookies.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE_SEC,
  });
  // Clean up legacy unconsented vid cookie so only consent-gated deviceId exists
  res.cookies.set(LEGACY_VID_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function clearAllTrackingCookies(res: NextResponse) {
  const secure = isProdEnv();
  for (const name of [DEVICE_COOKIE, SESSION_COOKIE, LEGACY_VID_COOKIE, GOOGLE_NONCE_COOKIE]) {
    res.cookies.set(name, "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
}

export async function issueGoogleNonceToken(nonceHash: string, jti: string): Promise<string> {
  return new SignJWT({ nh: nonceHash, jti })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${GOOGLE_NONCE_MAX_AGE_SEC}s`)
    .sign(getSecretBytes());
}

export async function verifyGoogleNonceCookie(token?: string | null): Promise<{ nonceHash: string; jti: string } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretBytes());
    const nh = typeof payload.nh === "string" ? payload.nh : "";
    const jti = typeof payload.jti === "string" ? payload.jti : "";
    if (!nh || !jti) return null;
    return { nonceHash: nh, jti };
  } catch {
    return null;
  }
}

export function futureIsoDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
