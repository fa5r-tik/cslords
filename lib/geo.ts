// Shared Edge-compatible client IP, CDN GeoIP, allowlist, and internal signature helpers.
// Safe in both Next.js Edge Middleware and Node.js route handlers (uses Web Crypto APIs only).

export type TrustedProxyProvider = "vercel" | "cloudflare" | "nginx";

export function normalizeIp(raw?: string | null): string {
  if (!raw) return "unknown";
  let ip = raw.trim();
  if (!ip) return "unknown";
  // Strip IPv6 brackets or trailing :port on IPv4:port
  if (ip.startsWith("[") && ip.includes("]")) {
    ip = ip.slice(1, ip.indexOf("]"));
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.slice(0, ip.lastIndexOf(":"));
  }
  // Normalize IPv4-mapped IPv6 addresses (e.g. ::ffff:197.49.141.80 -> 197.49.141.80)
  if (/^::ffff:/i.test(ip)) {
    const mapped = ip.slice(7);
    if (ipv4ToInt(mapped) !== null) return mapped;
  }
  const lowered = ip.toLowerCase();
  if (isValidIpLiteral(lowered)) return lowered;
  return "unknown";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = ((num << 8) | n) >>> 0;
  }
  return num;
}

export function isValidIpLiteral(ip: string): boolean {
  if (!ip) return false;
  if (ipv4ToInt(ip) !== null) return true;
  // Strict structural IPv6 check (at least 2 colons, valid hex groups, at most one "::")
  if (!ip.includes(":")) return false;
  if (!/^[0-9a-f:]+$/i.test(ip)) return false;
  const dblColonCount = ip.split("::").length - 1;
  if (dblColonCount > 1) return false;
  const groups = ip.split(":").filter((g) => g.length > 0);
  if (dblColonCount === 0 && groups.length !== 8) return false;
  if (dblColonCount === 1 && groups.length > 7) return false;
  return groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g));
}

/**
 * Resolves the configured reverse-proxy provider so spoofable CDN headers
 * (e.g., cf-connecting-ip when not behind Cloudflare) are NEVER trusted.
 */
export function getTrustedProxyProvider(): TrustedProxyProvider {
  const configured = (process.env.TRUSTED_PROXY_PROVIDER || "").trim().toLowerCase();
  if (configured === "cloudflare" || configured === "nginx" || configured === "vercel") {
    return configured;
  }
  return "vercel";
}

/**
 * Extracts real client IP strictly from the header stamped by the active hosting proxy.
 * Ignores spoofable headers from unrelated CDNs/proxies.
 */
export function extractClientIp(headers: Headers): string {
  const provider = getTrustedProxyProvider();

  if (provider === "cloudflare") {
    const cfIp = normalizeIp(headers.get("cf-connecting-ip"));
    if (cfIp !== "unknown") return cfIp;
    const trueClientIp = normalizeIp(headers.get("true-client-ip"));
    if (trueClientIp !== "unknown") return trueClientIp;
  } else if (provider === "nginx") {
    const realIp = normalizeIp(headers.get("x-real-ip"));
    if (realIp !== "unknown") return realIp;
  } else {
    // Vercel (default): x-vercel-forwarded-for & x-real-ip are overwritten by Vercel Edge
    const vercelIp = normalizeIp(headers.get("x-vercel-forwarded-for")?.split(",")[0]);
    if (vercelIp !== "unknown") return vercelIp;
    const realIp = normalizeIp(headers.get("x-real-ip"));
    if (realIp !== "unknown") return realIp;
    if (process.env.VERCEL === "1" || process.env.NODE_ENV !== "production") {
      const xff = normalizeIp(headers.get("x-forwarded-for")?.split(",")[0]);
      if (xff !== "unknown") return xff;
    }
  }

  return "unknown";
}

export function isLoopbackOrPrivateIp(ip: string): boolean {
  if (!ip || ip === "unknown") return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost") return true;
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^(fc|fd|fe80:)/i.test(ip)) return true;
  return false;
}

export type CountryResolution = {
  country: string | null;
  source: "cloudflare" | "vercel" | "proxy" | "none";
};

/**
 * Resolves 2-letter ISO country code strictly from the active trusted hosting provider.
 */
export function extractCountryCode(headers: Headers): CountryResolution {
  const provider = getTrustedProxyProvider();
  const candidates: Array<[string, CountryResolution["source"]]> =
    provider === "cloudflare"
      ? [["cf-ipcountry", "cloudflare"]]
      : provider === "nginx"
      ? [["x-country-code", "proxy"]]
      : [["x-vercel-ip-country", "vercel"]];

  for (const [headerName, source] of candidates) {
    const val = headers.get(headerName)?.trim().toUpperCase();
    if (!val || val === "XX") continue;
    if (/^[A-Z0-9]{2}$/.test(val)) {
      return { country: val, source };
    }
  }

  return { country: null, source: "none" };
}

export type ParsedAllowlist = {
  exact: Set<string>;
  cidrs: Array<{ network: number; mask: number }>;
};

let cachedAllowlistRaw: string | undefined;
let cachedAllowlistParsed: ParsedAllowlist = { exact: new Set(), cidrs: [] };

export function parseIpAllowlist(rawEnv = process.env.IP_ALLOWLIST || ""): ParsedAllowlist {
  if (cachedAllowlistRaw === rawEnv) return cachedAllowlistParsed;
  const exact = new Set<string>();
  const cidrs: Array<{ network: number; mask: number }> = [];

  for (const token of rawEnv.split(",")) {
    const item = token.trim();
    if (!item) continue;
    if (item.includes("/")) {
      const [baseRaw, bitsRaw] = item.split("/");
      const base = ipv4ToInt(normalizeIp(baseRaw));
      const bits = Number(bitsRaw);
      if (base !== null && Number.isInteger(bits) && bits >= 0 && bits <= 32) {
        const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
        cidrs.push({ network: (base & mask) >>> 0, mask });
      }
    } else {
      const norm = normalizeIp(item);
      if (norm !== "unknown") exact.add(norm);
    }
  }

  cachedAllowlistRaw = rawEnv;
  cachedAllowlistParsed = { exact, cidrs };
  return cachedAllowlistParsed;
}

export function isIpInAllowlist(ip: string, rawEnv = process.env.IP_ALLOWLIST || ""): boolean {
  if (!ip || ip === "unknown") return false;
  const norm = normalizeIp(ip);
  const { exact, cidrs } = parseIpAllowlist(rawEnv);
  if (exact.has(norm)) return true;
  if (!cidrs.length) return false;
  const ipNum = ipv4ToInt(norm);
  if (ipNum === null) return false;
  return cidrs.some((c) => ((ipNum & c.mask) >>> 0) === c.network);
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signInternalRequest(): Promise<string> {
  const secret = process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!";
  const ts = String(Date.now());
  const sig = await hmacHex(secret, `internal:${ts}`);
  return `${ts}.${sig}`;
}

export async function verifyInternalRequest(headerVal: string | null): Promise<boolean> {
  if (!headerVal) return false;
  const [tsRaw, sig] = headerVal.split(".");
  if (!tsRaw || !sig) return false;
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 30_000) return false;
  const secret = process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!";
  const expected = await hmacHex(secret, `internal:${tsRaw}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  }
  return diff === 0;
}
