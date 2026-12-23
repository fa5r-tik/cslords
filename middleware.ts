import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import {
  extractClientIp,
  extractCountryCode,
  isIpInAllowlist,
  isLoopbackOrPrivateIp,
  verifyInternalRequest,
} from "./lib/geo";
import { buildBlockedHtml, type BlockReason } from "./lib/blockedPage";

const BLOCKLIST_TTL_MS = 30_000;
const GEO_LOG_COOLDOWN_MS = 60_000;
let cachedBlocks = new Map<string, number | null>();
let cacheExpiresAt = 0;
let refreshPromise: Promise<void> | null = null;
const geoLogCooldown = new Map<string, number>();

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
    // Keep last known blocklist on transient network error
  } finally {
    clearTimeout(timer);
    refreshPromise = null;
  }
}

async function isIpBlockedAtEdge(ip: string): Promise<boolean> {
  if (isLoopbackOrPrivateIp(ip)) return false;
  const now = Date.now();
  if (now >= cacheExpiresAt) {
    if (!refreshPromise) refreshPromise = refreshBlocklist();
    await refreshPromise;
  }
  if (!cachedBlocks.has(ip)) return false;
  const exp = cachedBlocks.get(ip);
  return exp === null || (typeof exp === "number" && exp > now);
}

function logGeoBlock(
  ip: string,
  country: string | null,
  source: string,
  pathname: string,
  isAdminRoute: boolean,
  ua: string | null
) {
  const label = country || "UNKNOWN";
  console.warn(JSON.stringify({ event: "geo_blocked", ip, country: label, source, path: pathname }));

  // In production, persist GeoIP blocks on admin routes or unknown-country failures (throttled per IP)
  if (process.env.NODE_ENV !== "production") return;
  if (!isAdminRoute && country !== null) return;

  const now = Date.now();
  const last = geoLogCooldown.get(ip) || 0;
  if (now - last < GEO_LOG_COOLDOWN_MS) return;
  geoLogCooldown.set(ip, now);

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return;

  void fetch(`${url}/rest/v1/audit_logs`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify([
      {
        ts: new Date().toISOString(),
        action: "geo-blocked",
        username: `GEO:${label}`,
        target: pathname,
        after_data: [`country=${label}`, `source=${source}`],
        ip,
        ua,
      },
    ]),
  }).catch(() => {});
}

function forbiddenResponse(
  isApi: boolean,
  msg: string,
  opts: {
    reason: BlockReason;
    country?: string | null;
    ip?: string | null;
    path?: string | null;
  }
) {
  if (isApi) {
    const isGeo = opts.reason === "geo";
    return NextResponse.json(
      { error: msg, ...(isGeo ? { code: "GEO_BLOCKED", allowedCountry: "EG" } : {}) },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  const html = buildBlockedHtml({
    reason: opts.reason,
    country: opts.country,
    ip: opts.ip,
    path: opts.path,
  });
  return new NextResponse(html, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 0. Always allow SSL/TLS ACME challenge & verification paths
  if (pathname.startsWith("/.well-known/acme-challenge/")) {
    return NextResponse.next();
  }

  const isApi = pathname.startsWith("/api/");
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
  const ip = extractClientIp(req.headers);

  // 1. Edge WAF check: drop scanner probes & SQLi/XSS query payloads before page/DB execution
  if (isScannerProbe(pathname, search)) {
    return forbiddenResponse(isApi, "Forbidden", {
      reason: "waf",
      ip,
      path: pathname,
    });
  }

  // 2. Explicit IP blocklist check (bans take precedence even for local-country attackers)
  if (await isIpBlockedAtEdge(ip)) {
    return forbiddenResponse(isApi, "Access denied", {
      reason: "ip",
      ip,
      path: pathname,
    });
  }

  // Allow direct preview of /blocked & scheduled retention cron (guarded by CRON_SECRET/owner auth in route)
  if (pathname === "/blocked" || pathname === "/api/cron/retention") {
    return NextResponse.next();
  }

  // 3. Geographic Restriction: Allow Egypt (EG) only (controlled by ALLOW_EG_ONLY & IP_ALLOWLIST)
  const egOnlyEnabled = process.env.ALLOW_EG_ONLY !== "false";
  const egScope = (process.env.EG_ONLY_SCOPE || "all").toLowerCase();
  if (egOnlyEnabled && (egScope !== "admin" || isAdminRoute)) {
    const isInternal = await verifyInternalRequest(req.headers.get("x-cslords-internal"));
    const allowlisted = isIpInAllowlist(ip);

    if (!isInternal && !allowlisted) {
      const { country, source } = extractCountryCode(req.headers);
      const isProd = process.env.NODE_ENV === "production";

      if (country && country !== "EG") {
        logGeoBlock(ip, country, source, pathname, isAdminRoute, req.headers.get("user-agent"));
        return forbiddenResponse(isApi, "Access restricted to Egypt (EG) only.", {
          reason: "geo",
          country,
          ip,
          path: pathname,
        });
      }

      // If country could not be determined or request uses loopback/private IP:
      // Allow ONLY in development; reject & log in production.
      if (!country || isLoopbackOrPrivateIp(ip)) {
        if (isProd) {
          logGeoBlock(ip, country, source, pathname, isAdminRoute, req.headers.get("user-agent"));
          return forbiddenResponse(isApi, "Access restricted to Egypt (EG) only (country unverified).", {
            reason: "geo",
            country,
            ip,
            path: pathname,
          });
        }
      }
    }
  }

  // Public routes pass cleanly after WAF, blocklist, and Geo-lock checks
  if (!isAdminRoute) {
    return NextResponse.next();
  }

  const open = pathname === "/admin/login" || pathname === "/api/admin/login";

  // 4. CSRF: same-origin check on mutating admin requests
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

  // 5. Admin JWT Verification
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
