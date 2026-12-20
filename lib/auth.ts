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

async function countRecentFailuresByIp(ip: string, windowMinutes = 15): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_KEY;
  if (!url || !sbKey || !ip || ip === "unknown") return 0;
  try {
    const since = new Date(Date.now() - windowMinutes * 60_000).toISOString();
    const q = `audit_logs?select=id&ip=eq.${encodeURIComponent(ip)}&action=in.(failed-login,sqli-attempt,xss-attempt,rate-limited,locked-login,security-alert)&ts=gte.${encodeURIComponent(since)}`;
    const r = await fetch(`${url}/rest/v1/${q}`, {
      method: "HEAD",
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, Prefer: "count=exact" },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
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

  if (f && f.until > now) {
    const shouldAudit = now - f.lastBlockedLogAt >= 30_000;
    if (shouldAudit) ipFails.set(ip, { ...f, lastBlockedLogAt: now });
    return { ok: false as const, locked: true, reason: payloadKind !== "normal" ? payloadKind : ("rate-limited" as const), skipAudit: !shouldAudit };
  }

  // Persistent DB rate limit check across serverless cold starts (locks by IP, regardless of username changes)
  const dbRecentFails = await countRecentFailuresByIp(ip, 15);
  if (dbRecentFails >= 8) {
    const lockUntil = now + 15 * 60_000;
    const shouldAudit = !f || now - f.lastBlockedLogAt >= 30_000;
    ipFails.set(ip, { n: dbRecentFails, attackHits: f?.attackHits || 0, until: lockUntil, lastBlockedLogAt: shouldAudit ? now : f?.lastBlockedLogAt || 0 });
    return { ok: false as const, locked: true, reason: payloadKind !== "normal" ? payloadKind : ("rate-limited" as const), skipAudit: !shouldAudit };
  }

  // Reject SQLi/XSS payloads immediately before touching DB user table or running bcrypt
  if (payloadKind !== "normal") {
    const attackHits = (f?.attackHits || 0) + 1;
    const n = (f?.n || 0) + 1;
    const locked = attackHits >= 2 || n >= 8;
    ipFails.set(ip, {
      n,
      attackHits,
      until: locked ? now + 30 * 60_000 : 0,
      lastBlockedLogAt: locked ? now : f?.lastBlockedLogAt || 0,
    });
    return { ok: false as const, locked, reason: payloadKind, skipAudit: false };
  }

  const user = (await loadUsers()).admins.find((a) => a.username === username && !a.disabled);
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY); // constant-time-ish, runs even for unknown users
  if (!ok || !user) {
    const n = (f?.n || 0) + 1;
    const locked = n >= 8;
    ipFails.set(ip, {
      n,
      attackHits: f?.attackHits || 0,
      until: locked ? now + 15 * 60_000 : 0,
      lastBlockedLogAt: locked ? now : f?.lastBlockedLogAt || 0,
    });
    return { ok: false as const, locked, reason: "failed-login" as const, skipAudit: false };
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
