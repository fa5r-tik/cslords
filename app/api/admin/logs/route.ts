import { NextResponse } from "next/server";
import { getPermissions, getSession } from "@/lib/auth";
import { getVisitAnalytics, getVisitCounts, storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canViewLogs) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs, rpcAnalytics, exactCounts] = await Promise.all([
    storage.read<Record<string, unknown>[]>("audit-log.json", []),
    storage.read<Record<string, unknown>[]>(monthKey, []),
    getVisitAnalytics(5),
    getVisitCounts(),
  ]);

  const uniqueIps = rpcAnalytics?.uniqueIps ?? new Set(visitLogs.map((v) => String(v.ip || "unknown"))).size;
  const uniqueVisitors = rpcAnalytics?.uniqueVisitors ?? uniqueIps;
  const totalVisits = rpcAnalytics?.totalVisits ?? exactCounts?.totalVisits ?? visitLogs.length;
  const totalClicks = rpcAnalytics?.totalClicks ?? exactCounts?.totalClicks ?? visitLogs.filter((v) => v.type === "file_click").length;
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const onlineNow =
    rpcAnalytics?.onlineNow ??
    new Set(
      visitLogs.filter((v) => v.ts && new Date(String(v.ts)).getTime() >= fiveMinAgo).map((v) => String(v.ip || "unknown"))
    ).size;

  return NextResponse.json({
    auditLogs: [...auditLogs].reverse(),
    visitLogs: [...visitLogs].reverse(),
    stats: { uniqueIps, uniqueVisitors, totalVisits, totalClicks, onlineNow },
  });
}
