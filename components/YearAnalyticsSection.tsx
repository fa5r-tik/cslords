"use client";
import type { Lang } from "@/lib/i18n";
import type { VisitAnalytics } from "@/lib/storage";

export type DashboardStats = Pick<VisitAnalytics, "uniqueIps" | "totalVisits" | "totalClicks"> &
  Partial<Pick<VisitAnalytics, "uniqueVisitors" | "onlineNow" | "byYear" | "allYears" | "general" | "daily">>;

export default function YearAnalyticsSection({
  stats,
  lang = "en",
  allowedYearSlugs,
  isOwner,
}: {
  stats: DashboardStats;
  lang?: Lang;
  allowedYearSlugs?: string[];
  isOwner?: boolean;
}) {
  const isAr = lang === "ar";
  const allByYear = stats.byYear || [];
  const visibleYears = isOwner || !allowedYearSlugs
    ? allByYear
    : allByYear.filter((y) => allowedYearSlugs.includes(y.yearSlug));

  const allYears = stats.allYears;
  const general = stats.general;
  const totalYearVisitorsBase =
    allYears?.uniqueVisitors && allYears.uniqueVisitors > 0
      ? allYears.uniqueVisitors
      : visibleYears.reduce((acc, y) => acc + y.uniqueVisitors, 0);

  if (!visibleYears.length && !allYears) return null;

  return (
    <div className="rounded-xl border border-[#1E6EFF]/25 bg-[#0B111C]/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-white sm:text-base">
            <span>
              {isAr ? "📚 تحليلات الزوار والملفات حسب الـ IP والسنين" : "📚 IP-Based Year & File Visitor Analytics"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </span>
          </h3>
          <p className="text-[11px] text-zinc-400">
            {isAr
              ? "حساب عدد الأشخاص (عبر الـ IP الفريد) لكل سنة، ومن دخلوا على ملفاتها، ومن دخلوا السنتين معاً"
              : "Unique IP count per year's links, file clicks, exclusive vs shared (both years), and all-years totals"}
          </p>
        </div>
      </div>

      {/* Summary across All Years, Overlap (Both Years), & General site */}
      {(isOwner || !allowedYearSlugs) && allYears && (
        <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/[0.08] p-3">
            <div className="text-[11px] font-semibold text-emerald-200">
              {isAr ? "🎓 إجمالي السنين عامةً (بالـ IP)" : "🎓 All Years Total (Unique IPs)"}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-300">
              {allYears.uniqueVisitors.toLocaleString("en-US")}{" "}
              <span className="text-xs font-medium text-emerald-200/80">IP</span>
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {allYears.totalEvents.toLocaleString("en-US")}{" "}
              {isAr ? "زيارة على روابط السنين (بدون تكرار)" : "visits across year links (deduplicated)"}
            </div>
          </div>

          <div className="rounded-xl border border-purple-400/35 bg-purple-500/[0.1] p-3">
            <div className="text-[11px] font-semibold text-purple-200">
              {isAr ? "🔀 دخلوا على السنتين معاً (أكتر من سنة)" : "🔀 Entered Both / Multi-Year"}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-purple-300">
              {allYears.multiYearVisitors.toLocaleString("en-US")}{" "}
              <span className="text-xs font-medium text-purple-200/80">IP</span>
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {allYears.multiYearFileVisitors.toLocaleString("en-US")}{" "}
              {isAr ? "IP فتحوا ملفات في أكتر من سنة" : "IPs opened files in multiple years"}
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.08] p-3">
            <div className="text-[11px] font-semibold text-amber-200">
              {isAr ? "📁 فتحوا الملفات (السنين عامةً)" : "📁 File Clicks Users (All Years)"}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-amber-300">
              {allYears.fileVisitors.toLocaleString("en-US")}{" "}
              <span className="text-xs font-medium text-amber-200/80">IP</span>
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {allYears.fileClicks.toLocaleString("en-US")}{" "}
              {isAr ? "ضغطة/تحميل ملف إجمالاً" : "total file clicks"}
            </div>
          </div>

          {general && (
            <div className="rounded-xl border border-white/15 bg-white/[0.04] p-3">
              <div className="text-[11px] font-semibold text-zinc-300">
                {isAr ? "🌐 صفحات عامة (خارج السنين)" : "🌐 General Site (Non-Year Pages)"}
              </div>
              <div className="mt-1 text-2xl font-extrabold text-white">
                {general.uniqueVisitors.toLocaleString("en-US")}{" "}
                <span className="text-xs font-medium text-zinc-400">IP</span>
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-400">
                {general.totalEvents.toLocaleString("en-US")}{" "}
                {isAr ? "زيارة (الرئيسية، GPA، الامتحانات...)" : "visits (Home, GPA, Exams...)"}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Breakdown per Academic Year */}
      <div className="grid gap-3 md:grid-cols-2">
        {visibleYears.map((y) => {
          const sharePct =
            totalYearVisitorsBase > 0 ? Math.min(100, Math.round((y.uniqueVisitors / totalYearVisitorsBase) * 100)) : 0;
          const displayTitle = isAr && y.nameAr ? y.nameAr : y.name;
          return (
            <div
              key={y.yearSlug}
              className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#101827] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{displayTitle}</span>
                    <span className="rounded-full border border-[#1E6EFF]/30 bg-[#1E6EFF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#3985FF]">
                      {y.yearSlug}
                    </span>
                  </div>
                </div>
                <div className={isAr ? "text-left" : "text-right"}>
                  <div className="text-xl font-extrabold text-emerald-300">
                    {y.uniqueVisitors.toLocaleString("en-US")}{" "}
                    <span className="text-xs font-normal text-emerald-200/80">IP</span>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {isAr ? "دخلوا روابط السنة" : "entered this year's links"}
                  </div>
                </div>
              </div>

              {/* Share progress bar */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-zinc-400">
                  <span>
                    {isAr ? "نسبة الـ IPs في هذه السنة من إجمالي السنين" : "Share of all-year unique IPs"}
                  </span>
                  <span className="font-bold text-zinc-200">{sharePct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1E6EFF] to-emerald-400 transition-all duration-500"
                    style={{ width: `${sharePct}%` }}
                  />
                </div>
              </div>

              {/* Sub-metrics */}
              <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                  <div className="text-sm font-extrabold text-amber-300">{y.fileVisitors.toLocaleString("en-US")}</div>
                  <div className="text-[10px] text-zinc-300">{isAr ? "فتحوا الملفات" : "File IPs"}</div>
                  <div className="text-[9px] text-zinc-500">
                    {y.fileClicks.toLocaleString("en-US")} {isAr ? "ضغطة" : "clicks"}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                  <div className="text-sm font-extrabold text-[#3985FF]">{y.exclusiveVisitors.toLocaleString("en-US")}</div>
                  <div className="text-[10px] text-zinc-300">{isAr ? "هذه السنة فقط" : "Only This Year"}</div>
                  <div className="text-[9px] text-zinc-500">{isAr ? "IP حصري" : "exclusive IPs"}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                  <div className="text-sm font-extrabold text-purple-300">{y.sharedVisitors.toLocaleString("en-US")}</div>
                  <div className="text-[10px] text-zinc-300">{isAr ? "دخل الاتنين أيضاً" : "In Both Years"}</div>
                  <div className="text-[9px] text-zinc-500">{isAr ? "IP مشترك" : "shared IPs"}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                  <div className="text-sm font-extrabold text-emerald-300">{y.contentVisitors.toLocaleString("en-US")}</div>
                  <div className="text-[10px] text-zinc-300">{isAr ? "المواد والملفات" : "Subjects & Files"}</div>
                  <div className="text-[9px] text-zinc-500">
                    {y.totalEvents.toLocaleString("en-US")} {isAr ? "زيارة" : "visits"}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
