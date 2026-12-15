import { getContent, getStaffEmails, getYears } from "@/lib/content";
import { getPermissions, getSession, hasScope } from "@/lib/auth";
import { getVisitAnalytics, getVisitCounts, storage } from "@/lib/storage";
import { redirect } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export type LogEntry = Record<string, unknown>;

export default async function Admin() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  const perms = await getPermissions(s);
  const content = await getContent();
  const years = getYears(content).filter((y) => hasScope(perms, y.slug));
  const subjects = [...content.subjects]
    .filter((sub) => hasScope(perms, sub.year || "year-1", sub.slug))
    .sort((a, b) => a.order - b.order);

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs, rpcAnalytics, exactCounts] = perms.canViewLogs
    ? await Promise.all([
      storage.read<LogEntry[]>("audit-log.json", []),
      storage.read<LogEntry[]>(monthKey, []),
      getVisitAnalytics(5),
      getVisitCounts(),
    ])
    : [[], [], null, null];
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
  return (
    <div className="glass p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-xs opacity-70">
            Signed in as <span className="font-semibold text-emerald-300">{s.username}</span> ({s.role})
          </p>
        </div>
      </div>
      <AdminPanel
        role={s.role}
        permissions={perms}
        years={years}
        subjects={subjects}
        allYears={getYears(content)}
        allSubjects={[...content.subjects].sort((a, b) => a.order - b.order)}
        staffEmails={getStaffEmails(content)}
        auditLogs={[...auditLogs].reverse()}
        visitLogs={[...visitLogs].reverse()}
        stats={{ uniqueIps, uniqueVisitors, totalVisits, totalClicks, onlineNow }}
      />
    </div>
  );
}
