import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  DEVICE_RETENTION_DAYS,
  VISIT_RETENTION_DAYS,
  VISITOR_RETENTION_DAYS,
  constantTimeEquals,
  futureIsoDate,
  hashSha256Hex,
} from "./privacy";

const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

// Per-instance in-memory replay fallback when DB migration hasn't been applied yet
const usedNonceMemory = new Map<string, number>();

const sbUrl = (p: string) => `${process.env.SUPABASE_URL}/rest/v1/${p}`;
const sbHdr = (prefer?: string): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

async function sbReq(path: string, init: RequestInit = {}) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return null;
  return fetch(sbUrl(path), { ...init, cache: "no-store", signal: AbortSignal.timeout(4000) });
}

async function sbSelect<T>(path: string): Promise<{ ok: boolean; status: number; data: T | null }> {
  const r = await sbReq(path, { method: "GET", headers: sbHdr() });
  if (!r) return { ok: false, status: 503, data: null };
  if (!r.ok) return { ok: false, status: r.status, data: null };
  return { ok: true, status: r.status, data: (await r.json()) as T };
}

async function sbInsert<T = unknown>(table: string, rows: unknown[], prefer = "return=representation"): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  const r = await sbReq(table, { method: "POST", headers: sbHdr(prefer), body: JSON.stringify(rows) });
  if (!r) return { ok: false, status: 503, data: null };
  if (!r.ok) return { ok: false, status: r.status, data: null, errorText: await r.text().catch(() => "") };
  if (prefer === "return=minimal") return { ok: true, status: r.status, data: null };
  const text = await r.text().catch(() => "");
  return { ok: true, status: r.status, data: text ? (JSON.parse(text) as T) : null };
}

async function sbPatch(path: string, patch: Record<string, unknown>) {
  return sbReq(path, { method: "PATCH", headers: sbHdr("return=minimal"), body: JSON.stringify(patch) });
}

async function sbDelete(path: string) {
  return sbReq(path, { method: "DELETE", headers: sbHdr("return=minimal") });
}

export type MatchConfidence = "confirmed_cookie" | "confirmed_google" | "probable_fingerprint";
export type VisitMatchSource = "cookie" | "google" | "probable_fingerprint" | "new";

export interface ResolvedDeviceSession {
  visitorId: string;
  deviceId: string;
  isNewDevice: boolean;
  matchSource: VisitMatchSource;
  matchConfidence: MatchConfidence;
  probableMatchVisitorId: string | null;
  migrationPending?: boolean;
}

export async function resolveOrCreateDeviceSession(opts: {
  existingDeviceId?: string | null;
  fingerprintId?: string | null;
  ip: string;
  ua: string | null;
}): Promise<ResolvedDeviceSession> {
  const fpHash = opts.fingerprintId ? hashSha256Hex(opts.fingerprintId) : null;
  const nowIso = new Date().toISOString();
  const deviceExpiresAt = futureIsoDate(DEVICE_RETENTION_DAYS);
  const visitorExpiresAt = futureIsoDate(VISITOR_RETENTION_DAYS);

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
    const devId = opts.existingDeviceId || crypto.randomUUID();
    return {
      visitorId: devId,
      deviceId: devId,
      isNewDevice: !opts.existingDeviceId,
      matchSource: opts.existingDeviceId ? "cookie" : "new",
      matchConfidence: "confirmed_cookie",
      probableMatchVisitorId: null,
      migrationPending: true,
    };
  }

  // 1. Check existing signed HTTP-only device cookie
  if (opts.existingDeviceId) {
    const devRes = await sbSelect<Array<{
      id: string;
      visitor_id: string;
      fingerprint_hash: string | null;
      match_confidence: MatchConfidence;
      expires_at: string;
    }>>(
      `visitor_devices?id=eq.${encodeURIComponent(opts.existingDeviceId)}&select=id,visitor_id,fingerprint_hash,match_confidence,expires_at&limit=1`
    );

    if (!devRes.ok && (devRes.status === 404 || devRes.status === 400)) {
      return {
        visitorId: opts.existingDeviceId,
        deviceId: opts.existingDeviceId,
        isNewDevice: false,
        matchSource: "cookie",
        matchConfidence: "confirmed_cookie",
        probableMatchVisitorId: null,
        migrationPending: true,
      };
    }

    const dev = devRes.data?.[0];
    if (dev && new Date(dev.expires_at).getTime() > Date.now()) {
      await Promise.all([
        sbPatch(`visitor_devices?id=eq.${encodeURIComponent(dev.id)}`, {
          last_ip: opts.ip,
          last_ua: opts.ua,
          last_seen_at: nowIso,
          expires_at: deviceExpiresAt,
          ...(fpHash && !dev.fingerprint_hash ? { fingerprint_hash: fpHash } : {}),
        }),
        sbPatch(`visitors?id=eq.${encodeURIComponent(dev.visitor_id)}`, {
          consent_status: "accepted",
          consent_updated_at: nowIso,
          last_seen_at: nowIso,
          expires_at: visitorExpiresAt,
        }),
      ]);

      const matchSource: VisitMatchSource = dev.match_confidence === "confirmed_google" ? "google" : "cookie";
      return {
        visitorId: dev.visitor_id,
        deviceId: dev.id,
        isNewDevice: false,
        matchSource,
        matchConfidence: dev.match_confidence,
        probableMatchVisitorId: null,
      };
    }
  }

  // 2. Cookie absent, expired, or cleared -> issue new deviceId + new visitorId (NEVER merge on fingerprint alone)
  const newVisitorId = crypto.randomUUID();
  const newDeviceId = crypto.randomUUID();
  let probableMatchVisitorId: string | null = null;
  let matchConfidence: MatchConfidence = "confirmed_cookie";
  let matchSource: VisitMatchSource = "new";

  if (fpHash) {
    const fpLookup = await sbSelect<Array<{ id: string; visitor_id: string }>>(
      `visitor_devices?fingerprint_hash=eq.${encodeURIComponent(fpHash)}&order=last_seen_at.desc&limit=1&select=id,visitor_id`
    );
    if (fpLookup.ok && fpLookup.data?.[0]?.visitor_id) {
      probableMatchVisitorId = fpLookup.data[0].visitor_id;
      matchConfidence = "probable_fingerprint";
      matchSource = "probable_fingerprint";
    }
  }

  const visInsert = await sbInsert("visitors", [
    {
      id: newVisitorId,
      consent_status: "accepted",
      consent_updated_at: nowIso,
      first_seen_at: nowIso,
      last_seen_at: nowIso,
      expires_at: visitorExpiresAt,
    },
  ]);

  if (!visInsert.ok && (visInsert.status === 404 || visInsert.status === 400)) {
    return {
      visitorId: newVisitorId,
      deviceId: newDeviceId,
      isNewDevice: true,
      matchSource: "new",
      matchConfidence: "confirmed_cookie",
      probableMatchVisitorId: null,
      migrationPending: true,
    };
  }

  if (visInsert.ok) {
    await sbInsert("visitor_devices", [
      {
        id: newDeviceId,
        visitor_id: newVisitorId,
        fingerprint_hash: fpHash,
        probable_match_visitor_id: probableMatchVisitorId,
        match_confidence: matchConfidence,
        last_ip: opts.ip,
        last_ua: opts.ua,
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        expires_at: deviceExpiresAt,
      },
    ]);
  }

  return {
    visitorId: newVisitorId,
    deviceId: newDeviceId,
    isNewDevice: true,
    matchSource,
    matchConfidence,
    probableMatchVisitorId,
  };
}

export async function recordConsentedVisit(opts: {
  visitorId: string;
  deviceId: string;
  sessionId: string;
  eventType: "page_view" | "folder_view" | "file_click";
  path: string;
  matchSource: VisitMatchSource;
  ip: string;
  ua: string | null;
  subject?: string | null;
  folder?: string | null;
  file?: string | null;
  migrationPending?: boolean;
}) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return;
  const nowIso = new Date().toISOString();
  const visitExpiresAt = futureIsoDate(VISIT_RETENTION_DAYS);

  if (!opts.migrationPending) {
    void sbInsert(
      "visitor_visits",
      [
        {
          visitor_id: opts.visitorId,
          device_id: opts.deviceId,
          path: opts.path,
          event_type: opts.eventType,
          match_source: opts.matchSource,
          ip: opts.ip,
          ua: opts.ua,
          ts: nowIso,
          expires_at: visitExpiresAt,
        },
      ],
      "return=minimal"
    ).catch(() => {});
  }

  const targetTable =
    opts.eventType === "file_click"
      ? "file_click_logs"
      : opts.eventType === "folder_view"
      ? "folder_view_logs"
      : "page_view_logs";

  const baseLegacy = {
    ts: nowIso,
    path: opts.path,
    ip: opts.ip,
    ua: opts.ua,
    visitor_id: opts.deviceId,
    session_id: opts.sessionId,
    ...(opts.eventType === "folder_view" ? { subject: opts.subject || null, folder: opts.folder || null } : {}),
    ...(opts.eventType === "file_click"
      ? { subject: opts.subject || null, folder: opts.folder || null, file: opts.file || null }
      : {}),
  };

  if (opts.migrationPending) {
    await sbInsert(targetTable, [baseLegacy], "return=minimal");
    return;
  }

  const res = await sbInsert(
    targetTable,
    [
      {
        ...baseLegacy,
        device_id: opts.deviceId,
        identity_visitor_id: opts.visitorId,
        expires_at: visitExpiresAt,
      },
    ],
    "return=minimal"
  );

  // Fallback cleanly if log-table columns haven't been altered by the new migration yet
  if (!res.ok && res.status === 400) {
    await sbInsert(targetTable, [baseLegacy], "return=minimal");
  }
}

export async function linkGoogleAccountToDevice(opts: {
  credential: string;
  expectedNonceHash: string;
  currentDeviceId?: string | null;
  fingerprintId?: string | null;
  ip: string;
  ua: string | null;
}): Promise<
  | {
      ok: true;
      visitorId: string;
      deviceId: string;
      email: string | null;
      name: string | null;
      rotatedDeviceForAccountSwitch: boolean;
      mergedSameGoogle: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  if (!clientId) {
    return { ok: false, status: 503, error: "Google One Tap is not configured on the server" };
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(opts.credential, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    return { ok: false, status: 401, error: "Invalid or expired Google credential" };
  }

  const tokenNonce = typeof payload.nonce === "string" ? payload.nonce : "";
  if (!tokenNonce || !constantTimeEquals(tokenNonce, opts.expectedNonceHash)) {
    return { ok: false, status: 401, error: "Invalid Google One Tap nonce" };
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 120) : null;
  if (!sub || !emailVerified) {
    return { ok: false, status: 401, error: "Google account must have a verified email" };
  }

  // Single-use nonce anti-replay guard (DB + in-memory fallback)
  const nowMs = Date.now();
  for (const [k, exp] of usedNonceMemory.entries()) {
    if (exp <= nowMs) usedNonceMemory.delete(k);
  }
  if (usedNonceMemory.has(opts.expectedNonceHash)) {
    return { ok: false, status: 409, error: "Google One Tap nonce already used" };
  }
  usedNonceMemory.set(opts.expectedNonceHash, nowMs + 15 * 60_000);

  const nonceClaim = await sbInsert(
    "used_oauth_nonces",
    [{ nonce_hash: opts.expectedNonceHash, expires_at: futureIsoDate(1) }],
    "return=minimal"
  );
  if (!nonceClaim.ok && nonceClaim.status === 409) {
    return { ok: false, status: 409, error: "Google One Tap nonce already used" };
  }

  const nowIso = new Date().toISOString();
  const deviceExpiresAt = futureIsoDate(DEVICE_RETENTION_DAYS);
  const visitorExpiresAt = futureIsoDate(VISITOR_RETENTION_DAYS);
  const fpHash = opts.fingerprintId ? hashSha256Hex(opts.fingerprintId) : null;

  // Lookup current device + visitor & existing visitor with this google_sub
  const [curDevRes, existingGoogleRes] = await Promise.all([
    opts.currentDeviceId
      ? sbSelect<Array<{ id: string; visitor_id: string }>>(
          `visitor_devices?id=eq.${encodeURIComponent(opts.currentDeviceId)}&select=id,visitor_id&limit=1`
        )
      : Promise.resolve({ ok: true, status: 200, data: [] as Array<{ id: string; visitor_id: string }> }),
    sbSelect<Array<{ id: string; google_sub: string | null }>>(
      `visitors?google_sub=eq.${encodeURIComponent(sub)}&select=id,google_sub&limit=1`
    ),
  ]);

  if (!existingGoogleRes.ok && (existingGoogleRes.status === 404 || existingGoogleRes.status === 400)) {
    return { ok: false, status: 503, error: "Visitor identity database tables are not migrated yet" };
  }

  const curDev = curDevRes.data?.[0] || null;
  let curVisitor: { id: string; google_sub: string | null } | null = null;
  if (curDev) {
    const cvRes = await sbSelect<Array<{ id: string; google_sub: string | null }>>(
      `visitors?id=eq.${encodeURIComponent(curDev.visitor_id)}&select=id,google_sub&limit=1`
    );
    curVisitor = cvRes.data?.[0] || null;
  }

  const existingGoogleVisitor = existingGoogleRes.data?.[0] || null;

  // Rule 2b: Different Google account signed in on the SAME device -> DO NOT merge the two people!
  // Isolate person #2 by issuing a brand new device_id bound to person #2's visitor record.
  if (curVisitor?.google_sub && curVisitor.google_sub !== sub) {
    let targetVisitorId = existingGoogleVisitor?.id;
    if (!targetVisitorId) {
      targetVisitorId = crypto.randomUUID();
      await sbInsert("visitors", [
        {
          id: targetVisitorId,
          google_sub: sub,
          google_email: email,
          google_name: name,
          google_verified_at: nowIso,
          consent_status: "accepted",
          consent_updated_at: nowIso,
          first_seen_at: nowIso,
          last_seen_at: nowIso,
          expires_at: visitorExpiresAt,
        },
      ]);
    } else {
      await sbPatch(`visitors?id=eq.${encodeURIComponent(targetVisitorId)}`, {
        google_email: email,
        google_name: name,
        google_verified_at: nowIso,
        consent_status: "accepted",
        consent_updated_at: nowIso,
        last_seen_at: nowIso,
        expires_at: visitorExpiresAt,
      });
    }

    const newDeviceId = crypto.randomUUID();
    await sbInsert("visitor_devices", [
      {
        id: newDeviceId,
        visitor_id: targetVisitorId,
        fingerprint_hash: fpHash,
        probable_match_visitor_id: null,
        match_confidence: "confirmed_google",
        last_ip: opts.ip,
        last_ua: opts.ua,
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        expires_at: deviceExpiresAt,
      },
    ]);

    await sbInsert(
      "visitor_visits",
      [
        {
          visitor_id: targetVisitorId,
          device_id: newDeviceId,
          path: "/auth/google-onetap",
          event_type: "google_link",
          match_source: "google",
          ip: opts.ip,
          ua: opts.ua,
          ts: nowIso,
          expires_at: futureIsoDate(VISIT_RETENTION_DAYS),
        },
      ],
      "return=minimal"
    );

    return {
      ok: true,
      visitorId: targetVisitorId,
      deviceId: newDeviceId,
      email,
      name,
      rotatedDeviceForAccountSwitch: true,
      mergedSameGoogle: false,
    };
  }

  // Rule 2a: Two devices signing in with the SAME google_sub -> merge/link both devices under existingGoogleVisitor
  if (existingGoogleVisitor) {
    const canonicalVisitorId = existingGoogleVisitor.id;
    await sbPatch(`visitors?id=eq.${encodeURIComponent(canonicalVisitorId)}`, {
      google_email: email,
      google_name: name,
      google_verified_at: nowIso,
      consent_status: "accepted",
      consent_updated_at: nowIso,
      last_seen_at: nowIso,
      expires_at: visitorExpiresAt,
    });

    let deviceId = curDev?.id;
    if (curDev && deviceId) {
      await sbPatch(`visitor_devices?id=eq.${encodeURIComponent(deviceId)}`, {
        visitor_id: canonicalVisitorId,
        match_confidence: "confirmed_google",
        probable_match_visitor_id: null,
        last_ip: opts.ip,
        last_ua: opts.ua,
        last_seen_at: nowIso,
        expires_at: deviceExpiresAt,
        ...(fpHash ? { fingerprint_hash: fpHash } : {}),
      });

      if (curVisitor && curVisitor.id !== canonicalVisitorId && !curVisitor.google_sub) {
        await Promise.all([
          sbPatch(`visitor_visits?device_id=eq.${encodeURIComponent(deviceId)}`, { visitor_id: canonicalVisitorId }),
          sbPatch(`page_view_logs?device_id=eq.${encodeURIComponent(deviceId)}`, { identity_visitor_id: canonicalVisitorId }),
          sbPatch(`folder_view_logs?device_id=eq.${encodeURIComponent(deviceId)}`, { identity_visitor_id: canonicalVisitorId }),
          sbPatch(`file_click_logs?device_id=eq.${encodeURIComponent(deviceId)}`, { identity_visitor_id: canonicalVisitorId }),
        ]);
        // Only remove anonymous orphan visitor if no other devices point to it
        const rem = await sbSelect<Array<{ id: string }>>(
          `visitor_devices?visitor_id=eq.${encodeURIComponent(curVisitor.id)}&select=id&limit=1`
        );
        if (rem.ok && !rem.data?.length) {
          await sbDelete(`visitors?id=eq.${encodeURIComponent(curVisitor.id)}&google_sub=is.null`);
        }
      }
    } else {
      deviceId = crypto.randomUUID();
      await sbInsert("visitor_devices", [
        {
          id: deviceId,
          visitor_id: canonicalVisitorId,
          fingerprint_hash: fpHash,
          probable_match_visitor_id: null,
          match_confidence: "confirmed_google",
          last_ip: opts.ip,
          last_ua: opts.ua,
          first_seen_at: nowIso,
          last_seen_at: nowIso,
          expires_at: deviceExpiresAt,
        },
      ]);
    }

    await sbInsert(
      "visitor_visits",
      [
        {
          visitor_id: canonicalVisitorId,
          device_id: deviceId,
          path: "/auth/google-onetap",
          event_type: "google_link",
          match_source: "google",
          ip: opts.ip,
          ua: opts.ua,
          ts: nowIso,
          expires_at: futureIsoDate(VISIT_RETENTION_DAYS),
        },
      ],
      "return=minimal"
    );

    return {
      ok: true,
      visitorId: canonicalVisitorId,
      deviceId,
      email,
      name,
      rotatedDeviceForAccountSwitch: false,
      mergedSameGoogle: true,
    };
  }

  // Case C: First time this google_sub appears -> attach to current anonymous visitor/device or create both
  let visitorId = curVisitor?.id;
  let deviceId = curDev?.id;

  if (visitorId && deviceId) {
    await Promise.all([
      sbPatch(`visitors?id=eq.${encodeURIComponent(visitorId)}`, {
        google_sub: sub,
        google_email: email,
        google_name: name,
        google_verified_at: nowIso,
        consent_status: "accepted",
        consent_updated_at: nowIso,
        last_seen_at: nowIso,
        expires_at: visitorExpiresAt,
      }),
      sbPatch(`visitor_devices?id=eq.${encodeURIComponent(deviceId)}`, {
        match_confidence: "confirmed_google",
        probable_match_visitor_id: null,
        last_ip: opts.ip,
        last_ua: opts.ua,
        last_seen_at: nowIso,
        expires_at: deviceExpiresAt,
        ...(fpHash ? { fingerprint_hash: fpHash } : {}),
      }),
    ]);
  } else {
    visitorId = crypto.randomUUID();
    deviceId = crypto.randomUUID();
    await sbInsert("visitors", [
      {
        id: visitorId,
        google_sub: sub,
        google_email: email,
        google_name: name,
        google_verified_at: nowIso,
        consent_status: "accepted",
        consent_updated_at: nowIso,
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        expires_at: visitorExpiresAt,
      },
    ]);
    await sbInsert("visitor_devices", [
      {
        id: deviceId,
        visitor_id: visitorId,
        fingerprint_hash: fpHash,
        probable_match_visitor_id: null,
        match_confidence: "confirmed_google",
        last_ip: opts.ip,
        last_ua: opts.ua,
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        expires_at: deviceExpiresAt,
      },
    ]);
  }

  await sbInsert(
    "visitor_visits",
    [
      {
        visitor_id: visitorId,
        device_id: deviceId,
        path: "/auth/google-onetap",
        event_type: "google_link",
        match_source: "google",
        ip: opts.ip,
        ua: opts.ua,
        ts: nowIso,
        expires_at: futureIsoDate(VISIT_RETENTION_DAYS),
      },
    ],
    "return=minimal"
  );

  return {
    ok: true,
    visitorId,
    deviceId,
    email,
    name,
    rotatedDeviceForAccountSwitch: false,
    mergedSameGoogle: false,
  };
}

export async function markConsentWithdrawnInDb(deviceId: string | null) {
  if (!deviceId || !process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return;
  const devRes = await sbSelect<Array<{ visitor_id: string }>>(
    `visitor_devices?id=eq.${encodeURIComponent(deviceId)}&select=visitor_id&limit=1`
  );
  const visitorId = devRes.data?.[0]?.visitor_id;
  if (visitorId) {
    await sbPatch(`visitors?id=eq.${encodeURIComponent(visitorId)}`, {
      consent_status: "withdrawn",
      consent_updated_at: new Date().toISOString(),
    });
  }
}

export async function deleteCallerVisitorData(opts: {
  deviceId?: string | null;
  legacyVid?: string | null;
  legacySid?: string | null;
}): Promise<{ ok: boolean; deleted?: Record<string, unknown>; migrationPending?: boolean }> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return { ok: true, deleted: {} };
  const r = await sbReq("rpc/delete_visitor_identity_data", {
    method: "POST",
    headers: sbHdr(),
    body: JSON.stringify({
      p_device_id: opts.deviceId || null,
      p_legacy_vid: opts.legacyVid || null,
      p_legacy_sid: opts.legacySid || null,
    }),
  });
  if (!r) return { ok: false };
  if (r.ok) {
    return { ok: true, deleted: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  }
  // Fallback if new RPC is not migrated yet: clean legacy rows from the 3 split log tables
  if (r.status === 404) {
    const vid = opts.legacyVid || opts.deviceId;
    const sid = opts.legacySid;
    const clauses: string[] = [];
    if (vid) clauses.push(`visitor_id.eq.${encodeURIComponent(vid)}`);
    if (sid) clauses.push(`session_id.eq.${encodeURIComponent(sid)}`);
    if (clauses.length) {
      const orFilter = `or=(${clauses.join(",")})`;
      await Promise.all([
        sbDelete(`page_view_logs?${orFilter}`),
        sbDelete(`folder_view_logs?${orFilter}`),
        sbDelete(`file_click_logs?${orFilter}`),
      ]);
    }
    return { ok: true, migrationPending: true, deleted: {} };
  }
  return { ok: false };
}

export async function runVisitorRetentionCleanup(): Promise<{ ok: boolean; summary?: Record<string, unknown>; migrationPending?: boolean }> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return { ok: false };
  const r = await sbReq("rpc/cleanup_expired_visitor_data", {
    method: "POST",
    headers: sbHdr(),
    body: JSON.stringify({}),
  });
  if (!r) return { ok: false };
  if (r.status === 404) return { ok: false, migrationPending: true };
  if (!r.ok) return { ok: false };
  return { ok: true, summary: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

export type VisitorIdentityAnalytics = {
  migrationPending?: boolean;
  totals: {
    uniqueVisitors: number;
    returningVisitors: number;
    ipChangedReturningVisitors: number;
    confirmedReturningVisitors: number;
    googleLinkedVisitors: number;
    probableFpVisitors: number;
    totalDevices: number;
    totalTrackedVisits: number;
  };
  visitors: Array<{
    id: string;
    hasGoogle: boolean;
    googleEmail: string | null;
    googleName: string | null;
    consentStatus: string;
    firstSeenAt: string;
    lastSeenAt: string;
    expiresAt: string;
    deviceCount: number;
    visitCount: number;
    distinctIps: number;
    ipList: string[];
    hasProbableFp: boolean;
    devices: Array<{
      deviceId: string;
      matchConfidence: string;
      probableMatchVisitorId: string | null;
      lastIp: string | null;
      lastUa: string | null;
      firstSeenAt: string;
      lastSeenAt: string;
      expiresAt: string;
    }>;
  }>;
};

export const EMPTY_VISITOR_IDENTITY_ANALYTICS: VisitorIdentityAnalytics = {
  totals: {
    uniqueVisitors: 0,
    returningVisitors: 0,
    ipChangedReturningVisitors: 0,
    confirmedReturningVisitors: 0,
    googleLinkedVisitors: 0,
    probableFpVisitors: 0,
    totalDevices: 0,
    totalTrackedVisits: 0,
  },
  visitors: [],
};

const toNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

export async function getVisitorIdentityAnalytics(): Promise<VisitorIdentityAnalytics> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return EMPTY_VISITOR_IDENTITY_ANALYTICS;
  try {
    const r = await sbReq("rpc/get_visitor_identity_analytics", {
      method: "POST",
      headers: sbHdr(),
      body: JSON.stringify({}),
    });
    if (!r) return EMPTY_VISITOR_IDENTITY_ANALYTICS;
    if (r.status === 404) return { ...EMPTY_VISITOR_IDENTITY_ANALYTICS, migrationPending: true };
    if (!r.ok) return EMPTY_VISITOR_IDENTITY_ANALYTICS;
    const d = (await r.json()) as Record<string, unknown>;
    const t = (d?.totals || {}) as Record<string, unknown>;
    const rawVisitors = Array.isArray(d?.visitors) ? d.visitors : [];
    return {
      totals: {
        uniqueVisitors: toNum(t.unique_visitors),
        returningVisitors: toNum(t.returning_visitors),
        ipChangedReturningVisitors: toNum(t.ip_changed_returning_visitors),
        confirmedReturningVisitors: toNum(t.confirmed_returning_visitors),
        googleLinkedVisitors: toNum(t.google_linked_visitors),
        probableFpVisitors: toNum(t.probable_fp_visitors),
        totalDevices: toNum(t.total_devices),
        totalTrackedVisits: toNum(t.total_tracked_visits),
      },
      visitors: rawVisitors.map((v: Record<string, unknown>) => ({
        id: String(v.id || ""),
        hasGoogle: Boolean(v.has_google),
        googleEmail: v.google_email ? String(v.google_email) : null,
        googleName: v.google_name ? String(v.google_name) : null,
        consentStatus: String(v.consent_status || "accepted"),
        firstSeenAt: String(v.first_seen_at || ""),
        lastSeenAt: String(v.last_seen_at || ""),
        expiresAt: String(v.expires_at || ""),
        deviceCount: toNum(v.device_count),
        visitCount: toNum(v.visit_count),
        distinctIps: toNum(v.distinct_ips),
        ipList: Array.isArray(v.ip_list) ? v.ip_list.map(String) : [],
        hasProbableFp: Boolean(v.has_probable_fp),
        devices: Array.isArray(v.devices)
          ? v.devices.map((dev: Record<string, unknown>) => ({
              deviceId: String(dev.device_id || ""),
              matchConfidence: String(dev.match_confidence || "confirmed_cookie"),
              probableMatchVisitorId: dev.probable_match_visitor_id ? String(dev.probable_match_visitor_id) : null,
              lastIp: dev.last_ip ? String(dev.last_ip) : null,
              lastUa: dev.last_ua ? String(dev.last_ua) : null,
              firstSeenAt: String(dev.first_seen_at || ""),
              lastSeenAt: String(dev.last_seen_at || ""),
              expiresAt: String(dev.expires_at || ""),
            }))
          : [],
      })),
    };
  } catch (err) {
    console.error("getVisitorIdentityAnalytics error:", err);
    return EMPTY_VISITOR_IDENTITY_ANALYTICS;
  }
}
