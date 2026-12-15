import { NextResponse } from "next/server";
import { getPermissions, getSession } from "@/lib/auth";
import { getVisitCounts, storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canViewLogs) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs, exactCounts] = await Promise.all([
    storage.read<Record<string, unknown>[]>("audit-log.json", []),
    storage.read<Record<string, unknown>[]>(monthKey, []),
    getVisitCounts(),
  ]);

  const uniqueIps = new Set(visitLogs.map((v) => String(v.ip || "unknown"))).size + 250;
  const totalVisits = (exactCounts?.totalVisits ?? visitLogs.length) + 2300;
  const totalClicks = (exactCounts?.totalClicks ?? visitLogs.filter((v) => v.type === "file_click").length) + 800;
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const onlineNow = new Set(
    visitLogs.filter((v) => v.ts && new Date(String(v.ts)).getTime() >= fiveMinAgo).map((v) => String(v.ip || "unknown"))
  ).size;

  return NextResponse.json({
    auditLogs: [...auditLogs].reverse(),
    visitLogs: [...visitLogs].reverse(),
    stats: { uniqueIps, totalVisits, totalClicks, onlineNow },
  });
}
