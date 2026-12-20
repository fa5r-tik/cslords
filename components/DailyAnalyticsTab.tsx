"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { DailyVisitStats } from "@/lib/storage";
import type { YearItem } from "@/lib/years";
import type { DashboardStats } from "./YearAnalyticsSection";

function formatDayLabel(dateStr: string, todayStr: string, yesterdayStr: string, isAr: boolean) {
  if (dateStr === todayStr) return isAr ? "اليوم" : "Today";
  if (dateStr === yesterdayStr) return isAr ? "أمس" : "Yesterday";
  return dateStr;
}

export default function DailyAnalyticsTab({
  daily = [],
  years,
  overall,
  lang = "en",
  isOwner = true,
}: {
  daily?: DailyVisitStats[];
  years: YearItem[];
  overall: DashboardStats;
  lang?: Lang;
  isOwner?: boolean;
}) {
  const isAr = lang === "ar";
  const [range, setRange] = useState<7 | 30 | 90>(30);

  const now = new Date();
  const cairoFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });
  const todayStr = cairoFmt.format(now);
  const yesterdayStr = cairoFmt.format(new Date(now.getTime() - 24 * 60 * 60 * 1000));

  const shownDays = daily.slice(0, range);
  const todayRow = daily.find((d) => d.date === todayStr) || daily[0];

  const totalDays = daily.length;
  const avgIpsPerDay =
    totalDays > 0 ? Math.round(daily.reduce((sum, d) => sum + d.uniqueIps, 0) / totalDays) : 0;
  const peakDay = daily.reduce<DailyVisitStats | null>(
    (best, d) => (!best || d.uniqueIps > best.uniqueIps ? d : best),
    null
  );

  const periodVisits = shownDays.reduce((acc, d) => acc + d.totalVisits, 0);
  const periodFileClicks = shownDays.reduce((acc, d) => acc + d.fileClicks, 0);

  if (!daily.length) {
    return (
      <div className="rounded-lg border border-white/10 bg-black/30 p-6 text-center text-xs text-zinc-400">
        {isAr ? "لا توجد بيانات يومية مسجلة حتى الآن." : "No daily statistics recorded yet."}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" dir={isAr ? "rtl" : "ltr"}>
      {/* Today + Daily Avg/Peak + Overall Totals */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {todayRow && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/[0.08] p-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-200">
              <span>
                {todayRow.date === todayStr
                  ? isAr ? "📅 زوار اليوم (توقيت القاهرة)" : "📅 Today's Visitors (Cairo)"
                  : isAr ? `📅 آخر يوم نشط (${todayRow.date})` : `📅 Latest Active Day (${todayRow.date})`}
              </span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                {todayRow.totalVisits.toLocaleString("en-US")} {isAr ? "زيارة" : "visits"}
              </span>
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-300">
              {todayRow.uniqueIps.toLocaleString("en-US")}{" "}
              <span className="text-xs font-medium text-emerald-200/80">IP</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
              {years.map((y) => (
                <span key={y.slug} className="rounded-full border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-2 py-0.5 text-[#7BB2FF]">
                  {isAr && y.nameAr ? y.nameAr : y.name}: {(todayRow.byYear[y.slug] || 0).toLocaleString("en-US")} IP
                </span>
              ))}
              {isOwner && (
                <>
                  <span className="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-purple-200">
                    {isAr ? "الاتنين:" : "Both:"} {todayRow.multiYearIps.toLocaleString("en-US")}
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-zinc-300">
                    {isAr ? "عام:" : "General:"} {todayRow.generalOnlyIps.toLocaleString("en-US")}
                  </span>
                </>
              )}
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200">
                {isAr ? "ملفات:" : "Files:"} {todayRow.fileIps.toLocaleString("en-US")} IP
              </span>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-[#1E6EFF]/35 bg-[#1E6EFF]/[0.08] p-3">
          <div className="text-[11px] font-semibold text-sky-200">
            {isAr ? "📈 المتوسط اليومي وأعلى يوم" : "📈 Daily Average & Peak Day"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#3985FF]">
            {avgIpsPerDay.toLocaleString("en-US")}{" "}
            <span className="text-xs font-medium text-sky-200/80">{isAr ? "IP / يوم" : "IPs / day"}</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-300">
            {peakDay
              ? isAr
                ? `أعلى يوم: ${peakDay.date} (${peakDay.uniqueIps.toLocaleString("en-US")} IP)`
                : `Peak: ${peakDay.date} (${peakDay.uniqueIps.toLocaleString("en-US")} IPs)`
              : "—"}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {isAr ? `إجمالي الأيام المسجلة: ${totalDays} يوم` : `Total tracked days: ${totalDays}`}
          </div>
        </div>

        <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.08] p-3 sm:col-span-2 lg:col-span-1">
          <div className="text-[11px] font-semibold text-amber-200">
            {isAr ? "🌐 التوتل العام (بدون تكرار عبر كل الأيام)" : "🌐 All-Time Totals (Deduplicated)"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">
            {overall.uniqueIps.toLocaleString("en-US")}{" "}
            <span className="text-xs font-medium text-amber-200/80">IP</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-300">
            {overall.totalVisits.toLocaleString("en-US")} {isAr ? "زيارة" : "visits"} •{" "}
            {overall.totalClicks.toLocaleString("en-US")} {isAr ? "ضغطة ملف" : "file clicks"}
          </div>
          {isOwner && overall.allYears && (
            <div className="mt-0.5 text-[10px] text-zinc-400">
              {isAr
                ? `منهم ${overall.allYears.uniqueVisitors.toLocaleString("en-US")} IP للسنين (${overall.allYears.multiYearVisitors.toLocaleString("en-US")} دخلوا الاتنين)`
                : `${overall.allYears.uniqueVisitors.toLocaleString("en-US")} academic IPs (${overall.allYears.multiYearVisitors.toLocaleString("en-US")} both)`}
            </div>
          )}
        </div>
      </div>

      {/* Period Filter & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {([7, 30, 90] as const).map((daysCount) => (
            <button
              key={daysCount}
              type="button"
              onClick={() => setRange(daysCount)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                range === daysCount ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {daysCount === 90
                ? isAr ? "كل الأيام (حتى 90)" : "All (up to 90d)"
                : isAr ? `آخر ${daysCount} أيام` : `Last ${daysCount} Days`}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-zinc-400">
          {isAr
            ? `الفترة المعروضة: ${shownDays.length} يوم • ${periodVisits.toLocaleString("en-US")} زيارة • ${periodFileClicks.toLocaleString("en-US")} ضغطة ملف`
            : `Showing ${shownDays.length} days • ${periodVisits.toLocaleString("en-US")} visits • ${periodFileClicks.toLocaleString("en-US")} file clicks`}
        </span>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-white/10 bg-[#070B12] md:block">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.03] text-zinc-400">
              <th className={`px-3 py-2.5 font-semibold ${isAr ? "text-right" : "text-left"}`}>
                {isAr ? "اليوم" : "Date"}
              </th>
              <th className="px-3 py-2.5 text-center font-semibold text-emerald-300">
                {isAr ? "الأشخاص (IP)" : "Unique IPs"}
              </th>
              {years.map((y) => (
                <th key={y.slug} className="px-3 py-2.5 text-center font-semibold text-[#7BB2FF]">
                  {isAr && y.nameAr ? y.nameAr : y.name}
                </th>
              ))}
              {isOwner && (
                <>
                  <th className="px-3 py-2.5 text-center font-semibold text-purple-300">
                    {isAr ? "الاتنين معاً" : "Both"}
                  </th>
                  <th className="px-3 py-2.5 text-center font-semibold text-zinc-300">
                    {isAr ? "عام فقط" : "General Only"}
                  </th>
                </>
              )}
              <th className="px-3 py-2.5 text-center font-semibold text-amber-300">
                {isAr ? "فتحوا ملفات" : "File IPs"}
              </th>
              <th className="px-3 py-2.5 text-center font-semibold text-sky-300">
                {isAr ? "إجمالي الزيارات" : "Total Visits"}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {shownDays.map((d) => {
              const badge = formatDayLabel(d.date, todayStr, yesterdayStr, isAr);
              const isSpecial = d.date === todayStr || d.date === yesterdayStr;
              return (
                <tr key={d.date} className="transition hover:bg-white/[0.03]">
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium text-white">
                    <span>{d.date}</span>
                    {isSpecial && (
                      <span
                        className={`ms-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          d.date === todayStr
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-sky-500/20 text-sky-300"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center font-extrabold text-emerald-300">
                    {d.uniqueIps.toLocaleString("en-US")}
                  </td>
                  {years.map((y) => {
                    const yCount = d.byYear[y.slug] || 0;
                    const yFileCount = d.byYearFiles[y.slug] || 0;
                    return (
                      <td key={y.slug} className="px-3 py-2.5 text-center">
                        <span className="font-bold text-white">{yCount.toLocaleString("en-US")}</span>
                        {yFileCount > 0 && (
                          <span className="block text-[10px] text-amber-300/80">
                            {yFileCount.toLocaleString("en-US")} {isAr ? "ملفات" : "files"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {isOwner && (
                    <>
                      <td className="px-3 py-2.5 text-center font-bold text-purple-300">
                        {d.multiYearIps.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-center text-zinc-300">
                        {d.generalOnlyIps.toLocaleString("en-US")}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2.5 text-center">
                    <span className="font-bold text-amber-300">{d.fileIps.toLocaleString("en-US")}</span>
                    <span className="block text-[10px] text-zinc-400">
                      {d.fileClicks.toLocaleString("en-US")} {isAr ? "ضغطة" : "clicks"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center font-semibold text-sky-300">
                    {d.totalVisits.toLocaleString("en-US")}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/15 bg-white/[0.04] font-bold text-white">
              <td className="px-3 py-2.5">
                {isAr ? "التوتل العام (بدون تكرار)" : "All-Time Totals (Deduplicated)"}
              </td>
              <td className="px-3 py-2.5 text-center text-emerald-300">
                {overall.uniqueIps.toLocaleString("en-US")}
              </td>
              {years.map((y) => {
                const ys = overall.byYear?.find((x) => x.yearSlug === y.slug);
                return (
                  <td key={y.slug} className="px-3 py-2.5 text-center text-[#7BB2FF]">
                    {(ys?.uniqueVisitors ?? 0).toLocaleString("en-US")}
                    {ys && ys.fileVisitors > 0 && (
                      <span className="block text-[10px] font-normal text-amber-300/80">
                        {ys.fileVisitors.toLocaleString("en-US")} {isAr ? "ملفات" : "files"}
                      </span>
                    )}
                  </td>
                );
              })}
              {isOwner && (
                <>
                  <td className="px-3 py-2.5 text-center text-purple-300">
                    {(overall.allYears?.multiYearVisitors ?? 0).toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-2.5 text-center text-zinc-300">
                    {Math.max(0, overall.uniqueIps - (overall.allYears?.uniqueVisitors ?? 0)).toLocaleString("en-US")}
                  </td>
                </>
              )}
              <td className="px-3 py-2.5 text-center text-amber-300">
                {(overall.allYears?.fileVisitors ?? 0).toLocaleString("en-US")}
                <span className="block text-[10px] font-normal text-zinc-400">
                  {overall.totalClicks.toLocaleString("en-US")} {isAr ? "ضغطة" : "clicks"}
                </span>
              </td>
              <td className="px-3 py-2.5 text-center text-sky-300">
                {overall.totalVisits.toLocaleString("en-US")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="flex flex-col gap-2.5 md:hidden">
        {shownDays.map((d) => {
          const badge = formatDayLabel(d.date, todayStr, yesterdayStr, isAr);
          const isSpecial = d.date === todayStr || d.date === yesterdayStr;
          return (
            <div key={d.date} className="rounded-xl border border-white/10 bg-[#0B111C] p-3 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-2 font-bold text-white">
                  <span>{d.date}</span>
                  {isSpecial && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        d.date === todayStr ? "bg-emerald-500/20 text-emerald-300" : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </div>
                <div className="font-extrabold text-emerald-300">
                  {d.uniqueIps.toLocaleString("en-US")} IP
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {years.map((y) => (
                  <span key={y.slug} className="rounded-lg border border-[#1E6EFF]/30 bg-[#1E6EFF]/10 px-2 py-1 text-[11px] text-[#7BB2FF]">
                    {isAr && y.nameAr ? y.nameAr : y.name}: <strong>{(d.byYear[y.slug] || 0).toLocaleString("en-US")}</strong>
                    {(d.byYearFiles[y.slug] || 0) > 0 && (
                      <span className="text-amber-300"> ({d.byYearFiles[y.slug]} {isAr ? "ملفات" : "files"})</span>
                    )}
                  </span>
                ))}
                {isOwner && (
                  <>
                    <span className="rounded-lg border border-purple-400/30 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-200">
                      {isAr ? "الاتنين:" : "Both:"} <strong>{d.multiYearIps}</strong>
                    </span>
                    <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-300">
                      {isAr ? "عام:" : "General:"} <strong>{d.generalOnlyIps}</strong>
                    </span>
                  </>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                <span className="text-amber-300">
                  📁 {d.fileIps.toLocaleString("en-US")} IP ({d.fileClicks.toLocaleString("en-US")} {isAr ? "ضغطة" : "clicks"})
                </span>
                <span className="text-sky-300">
                  {d.totalVisits.toLocaleString("en-US")} {isAr ? "زيارة" : "visits"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
