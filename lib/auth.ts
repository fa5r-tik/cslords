import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { storage } from "./storage";

export type Admin = { id: string; username: string; passwordHash: string; role: "owner" | "editor"; createdAt: string; disabled: boolean };
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!");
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
const fails = new Map<string, { n: number; until: number }>();

export async function login(username: string, password: string, ip: string) {
  const k = `${ip}|${username.toLowerCase()}`;
  const f = fails.get(k);
  if (f && f.until > Date.now()) return { ok: false as const, locked: true };
  const user = (await loadUsers()).admins.find((a) => a.username === username && !a.disabled);
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY); // constant-time-ish, runs even for unknown users
  if (!ok || !user) {
    const n = (f?.n || 0) + 1;
    fails.set(k, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
    return { ok: false as const, locked: false };
  }
  fails.delete(k);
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
