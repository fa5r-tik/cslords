import { getContent, getStaffEmails, getYears } from "@/lib/content";
import { getPermissions, getSession, hasScope } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { EMPTY_FILE_ACTIVITY, EMPTY_SECURITY_ANALYTICS, getDashboardStats, getFileActivityLogs, getSecurityAnalytics, storage } from "@/lib/storage";
import { EMPTY_VISITOR_IDENTITY_ANALYTICS, getVisitorIdentityAnalytics } from "@/lib/visitorIdentity";
import { redirect } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export type LogEntry = Record<string, unknown>;

export default async function Admin() {
  const lang = getLang();
  const isAr = lang === "ar";
  const s = await getSession();
  if (!s) redirect("/admin/login");
  const perms = await getPermissions(s);
  const content = await getContent();
  const allYears = getYears(content);
  const years = allYears.filter((y) => hasScope(perms, y.slug));
  const subjects = [...content.subjects]
    .filter((sub) => hasScope(perms, sub.year || "year-1", sub.slug))
    .sort((a, b) => a.order - b.order);

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const emptyStats = {
    totalVisits: 0,
    totalClicks: 0,
    uniqueIps: 0,
    uniqueVisitors: 0,
    onlineNow: 0,
    byYear: [],
    allYears: {
      uniqueVisitors: 0,
      multiYearVisitors: 0,
      multiYearFileVisitors: 0,
      contentVisitors: 0,
      fileVisitors: 0,
      fileClicks: 0,
      totalEvents: 0,
    },
    general: { uniqueVisitors: 0, totalEvents: 0 },
    daily: [],
  };
  const [auditLogs, visitLogs, securityAnalytics, fileActivity, visitorIdentity] = perms.canViewLogs
    ? await Promise.all([
        storage.read<LogEntry[]>("audit-log.json", []),
        storage.read<LogEntry[]>(monthKey, []),
        getSecurityAnalytics(),
        getFileActivityLogs(),
        getVisitorIdentityAnalytics(),
      ])
    : [[], [], EMPTY_SECURITY_ANALYTICS, EMPTY_FILE_ACTIVITY, EMPTY_VISITOR_IDENTITY_ANALYTICS];
  const stats = perms.canViewLogs ? await getDashboardStats(visitLogs, allYears, content.subjects) : emptyStats;
  return (
    <div className="glass p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold">{isAr ? "لوحة تحكم الإدارة" : "Admin Dashboard"}</h1>
          <p className="text-xs opacity-70">
            {isAr ? "مسجل الدخول بحساب" : "Signed in as"}{" "}
            <span className="font-semibold text-emerald-300">{s.username}</span> ({s.role})
          </p>
        </div>
      </div>
      <AdminPanel
        lang={lang}
        role={s.role}
        permissions={perms}
        years={years}
        subjects={subjects}
        allYears={allYears}
        allSubjects={[...content.subjects].sort((a, b) => a.order - b.order)}
        staffEmails={getStaffEmails(content)}
        auditLogs={[...auditLogs].reverse()}
        visitLogs={[...visitLogs].reverse()}
        stats={stats}
        securityAnalytics={securityAnalytics}
        fileActivity={fileActivity}
        visitorIdentity={visitorIdentity}
      />
    </div>
  );
}
