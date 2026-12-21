// Shared Edge-compatible client IP, CDN GeoIP, allowlist, and internal signature helpers.
// Safe in both Next.js Edge Middleware and Node.js route handlers (uses Web Crypto APIs only).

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
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(mapped)) return mapped;
  }
  return ip.toLowerCase();
}

/**
 * Extracts real client IP behind Cloudflare, Vercel, Nginx, or other reverse proxies.
 * Precedence prioritizes proxy-overwritten single-IP headers before X-Forwarded-For.
 */
export function extractClientIp(headers: Headers): string {
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) return normalizeIp(cfIp);

  const realIp = headers.get("x-real-ip");
  if (realIp) return normalizeIp(realIp);

  const trueClientIp = headers.get("true-client-ip");
  if (trueClientIp) return normalizeIp(trueClientIp);

  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return normalizeIp(first);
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
  source: "cloudflare" | "vercel" | "cloudfront" | "proxy" | "none";
};

/**
 * Resolves 2-letter ISO country code from trusted CDN / reverse-proxy headers.
 * Note: "XX" (Cloudflare unknown) resolves to null; "T1" (Cloudflare Tor exit node) is kept as "T1" so it gets blocked.
 */
export function extractCountryCode(headers: Headers): CountryResolution {
  const candidates: Array<[string, CountryResolution["source"]]> = [
    ["cf-ipcountry", "cloudflare"],
    ["x-vercel-ip-country", "vercel"],
    ["cloudfront-viewer-country", "cloudfront"],
    ["x-country-code", "proxy"],
  ];

  for (const [headerName, source] of candidates) {
    const val = headers.get(headerName)?.trim().toUpperCase();
    if (!val || val === "XX") continue;
    if (/^[A-Z0-9]{2}$/.test(val)) {
      return { country: val, source };
    }
  }

  return { country: null, source: "none" };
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
      exact.add(normalizeIp(item));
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
