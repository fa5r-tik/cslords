import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth";
import { hasAcceptedConsent, setDeviceCookies } from "@/lib/privacy";
import { checkRateLimit } from "@/lib/rateLimit";
import { record } from "@/lib/track";

const trackSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(300)
    .refine((p) => p.startsWith("/") && !p.startsWith("//"), "Invalid path"),
  referrer: z.string().max(500).optional(),
  screen: z.string().max(24).optional(),
  tz: z.string().max(64).optional(),
  fingerprintId: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{8,128}$/)
    .optional(),
});

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  const limit = checkRateLimit("track", ip, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many tracking requests" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const parsed = trackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Invalid payload" }, { status: 400 });
  }

  // Strict opt-in enforcement before issuing device cookies or writing visitor data
  if (!hasAcceptedConsent(cookies())) {
    return NextResponse.json(
      { ok: true, tracked: false, reason: "consent_required" },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const segs = parsed.data.path.split("/").filter(Boolean);
  const type = segs[0] === "s" && segs.length > 2 ? "folder_view" : "page_view";

  const result = await record(
    req,
    { type, path: parsed.data.path, referrer: parsed.data.referrer },
    { fingerprintId: parsed.data.fingerprintId || null }
  );

  if (!result.tracked) {
    return NextResponse.json({ ok: true, tracked: false }, { headers: { "Cache-Control": "no-store" } });
  }

  const res = NextResponse.json(
    {
      ok: true,
      tracked: true,
      matchSource: result.matchSource,
      matchConfidence: result.matchConfidence,
      probableMatch: result.probableMatch,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  setDeviceCookies(res, result.deviceId, result.sessionId);
  return res;
}
