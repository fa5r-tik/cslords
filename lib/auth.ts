import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { storage } from "./storage";

export type Permissions = {
  years: string[];
  subjects: string[];
  folders?: string[];
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManageYears: boolean;
  canManageSubjects: boolean;
  canViewLogs: boolean;
  canManageAnnouncements?: boolean;
  canManageStaff?: boolean;
  canManageRequests?: boolean;
  canViewLeaderboard?: boolean;
  requiresApproval?: boolean;
};

export const FULL_PERMISSIONS: Permissions = {
  years: ["*"],
  subjects: ["*"],
  folders: ["*"],
  canAdd: true,
  canEdit: true,
  canDelete: true,
  canManageYears: true,
  canManageSubjects: true,
  canViewLogs: true,
  canManageAnnouncements: true,
  canManageStaff: true,
  canManageRequests: true,
  canViewLeaderboard: true,
  requiresApproval: false,
};

export type Admin = {
  id: string;
  username: string;
  passwordHash: string;
  role: "owner" | "editor";
  permissions?: Permissions;
  createdAt: string;
  disabled: boolean;
};
const key = () => {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    console.error("[SECURITY WARNING] SESSION_SECRET is not set in production!");
  }
  return new TextEncoder().encode(secret || "dev-secret-change-me-please-32chars!!");
};

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export type LoginPayloadKind = "normal" | "sqli-attempt" | "xss-attempt";

export function classifyLoginPayload(username: string): LoginPayloadKind {
  if (/(<\s*script|onerror\s*=|onload\s*=|javascript:)/i.test(username)) {
    return "xss-attempt";
  }
  if (
    /(['";=()<>\\]|--|\*\/|\/\*|\0|\b(?:elt|union\s+all|union\s+select|select\s+from|sleep|benchmark|waitfor|extractvalue|updatexml|information_schema)\b)/i.test(
      username
    )
  ) {
    return "sqli-attempt";
  }
  return "normal";
}
export const COOKIE = "admin_session";

export async function makeSession(u: { id: string; username: string; role: string }) {
  return new SignJWT({ u: u.username, r: u.role }).setSubject(u.id).setProtectedHeader({ alg: "HS256" })
    .setIssuedAt().setExpirationTime("8h").sign(key());
}
export async function getSession() {
  const t = cookies().get(COOKIE)?.value;
  if (!t) return null;
  try { const { payload } = await jwtVerify(t, key()); return { id: String(payload.sub), username: String(payload.u), role: String(payload.r) }; }
  catch { return null; }
}

export async function getPermissions(session: { id: string; role: string }): Promise<Permissions> {
  if (session.role === "owner") return FULL_PERMISSIONS;
  const db = await loadUsers();
  const user = db.admins.find((a) => a.id === session.id && !a.disabled);
  if (!user) {
    return { years: [], subjects: [], canAdd: false, canEdit: false, canDelete: false, canManageYears: false, canManageSubjects: false, canViewLogs: false };
  }
  return user.permissions || FULL_PERMISSIONS;
}

export function hasScope(perms: Permissions, yearSlug?: string, subjectSlug?: string, folderSlug?: string) {
  const yearOk = !yearSlug || perms.years.includes("*") || perms.years.includes(yearSlug);
  const subOk = !subjectSlug || perms.subjects.includes("*") || perms.subjects.includes(subjectSlug);
  const folderOk =
    !folderSlug ||
    !perms.folders?.length ||
    perms.folders.includes("*") ||
    perms.folders.includes(folderSlug) ||
    (subjectSlug ? perms.folders.includes(`${subjectSlug}:${folderSlug}`) : false);
  return yearOk && subOk && folderOk;
}

async function loadUsers() {
  const db = await storage.read<{ admins: Admin[] }>("users.json", { admins: [] });
  if (!db.admins.length && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD) {
    db.admins.push({ id: crypto.randomUUID(), username: process.env.ADMIN_USERNAME, passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
      role: "owner", createdAt: new Date().toISOString(), disabled: false });
    await storage.write("users.json", db);
  }
  return db;
}

const DUMMY = bcrypt.hashSync("dummy-password", 12);
const ipFails = new Map<string, { n: number; attackHits: number; until: number; lastBlockedLogAt: number }>();

const isLoopback = (ip: string) => !ip || ip === "unknown" || ip === "127.0.0.1" || ip === "::1";

function isHighConfidenceExploit(username: string): boolean {
  return /(\b(?:elt|sleep|benchmark|extractvalue|updatexml)\s*\(|\bunion\s+(?:all\s+)?select\b|\bwaitfor\s+delay\b|\binformation_schema\b|<\s*script)/i.test(
    username
  );
}

async function isIpBlockedInDb(ip: string): Promise<boolean> {
  const url = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_KEY;
  if (!url || !sbKey || isLoopback(ip)) return false;
  try {
    const r = await fetch(
      `${url}/rest/v1/blocked_ips?ip=eq.${encodeURIComponent(ip)}&active=eq.true&select=ip,expires_at&limit=1`,
      {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      }
    );
    if (!r.ok) return false;
    const rows = (await r.json()) as Array<{ expires_at?: string | null }>;
    if (!rows.length) return false;
    const exp = rows[0].expires_at;
    return !exp || new Date(exp).getTime() > Date.now();
  } catch {
    return false;
  }
}

async function triggerPersistentBan(ip: string, reason: string, baseMinutes = 30): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_KEY;
  if (!url || !sbKey || isLoopback(ip)) return;
  try {
    await fetch(`${url}/rest/v1/rpc/record_security_ban`, {
      method: "POST",
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ target_ip: ip, ban_reason: reason, base_minutes: baseMinutes }),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Non-fatal: in-memory lock still protects this instance
  }
}

async function countRecentFailuresByIp(ip: string, windowMinutes = 10): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_KEY;
  if (!url || !sbKey || isLoopback(ip)) return 0;
  try {
    const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
    const q = `audit_logs?select=id&ip=eq.${encodeURIComponent(ip)}&action=in.(failed-login,sqli-attempt,xss-attempt,rate-limited,locked-login,security-alert,ip-blocked)&ts=gte.${encodeURIComponent(since)}`;
    const r = await fetch(`${url}/rest/v1/${q}`, {
      method: "HEAD",
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: "count=exact" },
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!r.ok) return 0;
    const range = r.headers.get("content-range") || "";
    const total = range.includes("/") ? Number(range.split("/")[1]) : 0;
    return Number.isFinite(total) ? total : 0;
  } catch {
    return 0;
  }
}

export async function login(username: string, password: string, ip: string) {
  const now = Date.now();
  const payloadKind = classifyLoginPayload(username);
  const f = ipFails.get(ip);

  // 1. Instant persistent blocklist check (0-second enforcement after dashboard ban or auto-ban)
  if (await isIpBlockedInDb(ip)) {
    const shouldAudit = !f || now - f.lastBlockedLogAt >= 30_000;
    ipFails.set(ip, { n: (f?.n || 0) + 1, attackHits: f?.attackHits || 0, until: now + 30 * 60_000, lastBlockedLogAt: shouldAudit ? now : f?.lastBlockedLogAt || 0 });
    return {
      ok: false as const,
      locked: true,
      hardBlocked: true,
      reason: payloadKind !== "normal" ? payloadKind : ("ip-blocked" as const),
      skipAudit: !shouldAudit,
    };
  }

  if (f && f.until > now) {
    const shouldAudit = now - f.lastBlockedLogAt >= 30_000;
    if (shouldAudit) ipFails.set(ip, { ...f, lastBlockedLogAt: now });
    return {
      ok: false as const,
      locked: true,
      hardBlocked: false,
      reason: payloadKind !== "normal" ? payloadKind : ("rate-limited" as const),
      skipAudit: !shouldAudit,
    };
  }

  // 2. Persistent cross-instance DB rate limit across ALL failure types (6 fails in 10 mins)
  const dbRecentFails = await countRecentFailuresByIp(ip, 10);
  if (dbRecentFails >= 6) {
    const lockUntil = now + 30 * 60_000;
    const shouldAudit = !f || now - f.lastBlockedLogAt >= 30_000;
    ipFails.set(ip, { n: dbRecentFails, attackHits: f?.attackHits || 0, until: lockUntil, lastBlockedLogAt: shouldAudit ? now : f?.lastBlockedLogAt || 0 });
    await triggerPersistentBan(ip, `Auto-banned after ${dbRecentFails} failed/suspicious login attempts in 10m`, 30);
    return {
      ok: false as const,
      locked: true,
      hardBlocked: true,
      reason: payloadKind !== "normal" ? payloadKind : ("rate-limited" as const),
      skipAudit: !shouldAudit,
    };
  }

  // 3. Reject SQLi/XSS payloads immediately before touching users or running bcrypt
  if (payloadKind !== "normal") {
    const attackHits = (f?.attackHits || 0) + 1;
    const n = (f?.n || 0) + 1;
    const instantExploit = isHighConfidenceExploit(username);
    const shouldBan = instantExploit || attackHits >= 2 || n >= 6;
    ipFails.set(ip, {
      n,
      attackHits,
      until: shouldBan ? now + 30 * 60_000 : 0,
      lastBlockedLogAt: shouldBan ? now : f?.lastBlockedLogAt || 0,
    });
    if (shouldBan) {
      await triggerPersistentBan(ip, `Auto-banned for ${payloadKind} probe`, 60);
    }
    return { ok: false as const, locked: shouldBan, hardBlocked: shouldBan, reason: payloadKind, skipAudit: false };
  }

  // 4. Normal credential verification (only runs for clean usernames under threshold)
  const user = (await loadUsers()).admins.find((a) => a.username === username && !a.disabled);
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY); // constant-time-ish
  if (!ok || !user) {
    const n = (f?.n || 0) + 1;
    const shouldLock = n >= 6;
    ipFails.set(ip, {
      n,
      attackHits: f?.attackHits || 0,
      until: shouldLock ? now + 30 * 60_000 : 0,
      lastBlockedLogAt: shouldLock ? now : f?.lastBlockedLogAt || 0,
    });
    if (shouldLock) {
      await triggerPersistentBan(ip, `Auto-banned after ${n} failed login attempts`, 30);
    }
    return { ok: false as const, locked: shouldLock, hardBlocked: shouldLock, reason: "failed-login" as const, skipAudit: false };
  }
  ipFails.delete(ip);
  return { ok: true as const, user };
}

export async function audit(entry: Record<string, unknown>) {
  try {
    const log = await storage.read<unknown[]>("audit-log.json", []);
    log.push({ ts: new Date().toISOString(), ...entry });
    await storage.write("audit-log.json", log.slice(-5000));
  } catch {
    // Ignore audit write failures on read-only filesystems
  }
}
export const clientIp = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
