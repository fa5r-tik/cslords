import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { constantTimeEquals } from "@/lib/privacy";
import { runVisitorRetentionCleanup } from "@/lib/visitorIdentity";

export const dynamic = "force-dynamic";

async function handleCleanup(req: Request) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const isValidCronSecret = Boolean(cronSecret && bearerToken && constantTimeEquals(bearerToken, cronSecret));
  const adminSession = await getSession();
  const isOwner = adminSession?.role === "owner";

  if (!isValidCronSecret && !isOwner) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const res = await runVisitorRetentionCleanup();
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.migrationPending ? "Migration not applied yet" : "Retention cleanup failed" },
      { status: res.migrationPending ? 503 : 500 }
    );
  }

  return NextResponse.json({ ok: true, summary: res.summary }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: Request) {
  return handleCleanup(req);
}

export async function POST(req: Request) {
  return handleCleanup(req);
}
