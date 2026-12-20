import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const BLOCKLIST_TTL_MS = 30_000;
let cachedBlocks = new Map<string, number | null>();
let cacheExpiresAt = 0;
let refreshPromise: Promise<void> | null = null;

function getEdgeIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

function isScannerProbe(pathname: string, search: string): boolean {
  const lowerPath = pathname.toLowerCase();
  if (
    /(\/\.(env|git|aws|htaccess|htpasswd)|\/wp-admin|\/wp-login\.php|\/xmlrpc\.php|\/phpmyadmin|\/etc\/passwd|\.\.(?:\/|%2f|%5c))/i.test(
      lowerPath
    )
  ) {
    return true;
  }
  if (!search) return false;
  let decoded = search;
  try {
    decoded = decodeURIComponent(search);
  } catch {
    decoded = search;
  }
  return /(\b(?:elt|sleep|benchmark|extractvalue|updatexml)\s*\(|\bunion\s+(?:all\s+)?select\b|\bwaitfor\s+delay\b|<\s*script|javascript:|onerror\s*=|onload\s*=)/i.test(
    decoded
  );
}

async function refreshBlocklist(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    const r = await fetch(`${url}/rest/v1/blocked_ips?active=eq.true&select=ip,expires_at`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!r.ok) return;
    const rows = (await r.json()) as Array<{ ip: string; expires_at?: string | null }>;
    const next = new Map<string, number | null>();
    const now = Date.now();
    for (const row of rows) {
      if (!row.ip) continue;
      if (!row.expires_at) {
        next.set(row.ip, null);
      } else {
        const expMs = new Date(row.expires_at).getTime();
        if (Number.isFinite(expMs) && expMs > now) next.set(row.ip, expMs);
      }
    }
    cachedBlocks = next;
    cacheExpiresAt = now + BLOCKLIST_TTL_MS;
  } catch {
    // Keep last known blocklist on transient network error (never stall user traffic)
  } finally {
    clearTimeout(timer);
    refreshPromise = null;
  }
}

async function isIpBlockedAtEdge(ip: string): Promise<boolean> {
  if (!ip || ip === "unknown" || ip === "127.0.0.1" || ip === "::1") return false;
  const now = Date.now();
  if (now >= cacheExpiresAt) {
    if (!refreshPromise) refreshPromise = refreshBlocklist();
    await refreshPromise;
  }
  if (!cachedBlocks.has(ip)) return false;
  const exp = cachedBlocks.get(ip);
  return exp === null || (typeof exp === "number" && exp > now);
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");

  // 1. Edge WAF check: drop scanner probes & SQLi/XSS query payloads before page/DB execution
  if (isScannerProbe(pathname, search)) {
    return isApi
      ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
      : new NextResponse("403 Forbidden", { status: 403 });
  }

  // 2. Request-level IP blocklist enforcement (returns 403 before touching admin pages or DB)
  const ip = getEdgeIp(req);
  if (await isIpBlockedAtEdge(ip)) {
    return isApi
      ? NextResponse.json({ error: "Access denied" }, { status: 403 })
      : new NextResponse("403 Forbidden — Access Denied", {
          status: 403,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
  }

  // Public routes pass cleanly after WAF + Edge blocklist check
  if (!isAdminRoute) {
    return NextResponse.next();
  }

  const open = pathname === "/admin/login" || pathname === "/api/admin/login";

  // 3. CSRF: same-origin check on mutating admin requests
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        const expectedHost = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host");
        if (new URL(origin).host !== expectedHost) {
          return new NextResponse("Bad origin", { status: 403 });
        }
      } catch {
        return new NextResponse("Bad origin", { status: 403 });
      }
    }
  }

  if (open) return NextResponse.next();

  // 4. Admin JWT Verification
  const t = req.cookies.get("admin_session")?.value;
  try {
    if (!t) throw new Error();
    await jwtVerify(t, new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!"));
    return NextResponse.next();
  } catch {
    return isApi
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : NextResponse.redirect(new URL("/admin/login", req.url));
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|bg/).*)"],
};
