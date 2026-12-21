import { NextRequest, NextResponse } from "next/server";
import { buildBlockedHtml, type BlockReason } from "@/lib/blockedPage";
import { extractClientIp, extractCountryCode } from "@/lib/geo";

export const dynamic = "force-dynamic";

const ALLOWED_REASONS = new Set<BlockReason>(["geo", "ip", "waf"]);

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const rawReason = searchParams.get("reason");
  const reason: BlockReason =
    rawReason && ALLOWED_REASONS.has(rawReason as BlockReason)
      ? (rawReason as BlockReason)
      : "geo";

  const ip = extractClientIp(req.headers);
  const { country } = extractCountryCode(req.headers);
  const fromPath = searchParams.get("from") || "/blocked";

  const html = buildBlockedHtml({
    reason,
    country,
    ip,
    path: fromPath,
  });

  return new NextResponse(html, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
