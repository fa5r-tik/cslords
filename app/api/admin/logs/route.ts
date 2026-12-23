import { NextResponse } from "next/server";
import { getPermissions, getSession } from "@/lib/auth";
import { getDashboardStats, getFileActivityLogs, getSecurityAnalytics, storage } from "@/lib/storage";
import { getVisitorIdentityAnalytics } from "@/lib/visitorIdentity";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canViewLogs) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs, securityAnalytics, fileActivity, visitorIdentity] = await Promise.all([
    storage.read<Record<string, unknown>[]>("audit-log.json", []),
    storage.read<Record<string, unknown>[]>(monthKey, []),
    getSecurityAnalytics(),
    getFileActivityLogs(),
    getVisitorIdentityAnalytics(),
  ]);

  const stats = await getDashboardStats(visitLogs);

  return NextResponse.json({
    auditLogs: [...auditLogs].reverse(),
    visitLogs: [...visitLogs].reverse(),
    stats,
    securityAnalytics,
    fileActivity,
    visitorIdentity,
  });
}
