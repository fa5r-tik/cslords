"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { SecurityAnalytics } from "@/lib/storage";

function formatEventTime(ts: string, isAr: boolean) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(isAr ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "short",
    timeStyle: "medium",
    hour12: true,
  });
}

function actionBadge(action: string, isAr: boolean) {
  if (action === "sqli-attempt") {
    return {
      label: isAr ? "💉 حقن SQL" : "💉 SQLi Attempt",
      cls: "border-red-500/40 bg-red-500/20 text-red-200",
    };
  }
  if (action === "xss-attempt") {
    return {
      label: isAr ? "🧪 حقن XSS" : "🧪 XSS Attempt",
      cls: "border-orange-500/40 bg-orange-500/20 text-orange-200",
    };
  }
  if (action === "geo-blocked") {
    return {
      label: isAr ? "🌍 حظر جغرافي (خارج مصر)" : "🌍 Geo-Blocked (Non-EG)",
      cls: "border-cyan-500/40 bg-cyan-500/20 text-cyan-200",
    };
  }
  if (action === "rate-limited" || action === "locked-login" || action === "ip-blocked") {
    return {
      label: isAr ? "🛡️ تم الصد (حظر)" : "🛡️ Blocked / Rate Limited",
      cls: "border-purple-500/40 bg-purple-500/20 text-purple-200",
    };
  }
  return {
    label: isAr ? "⚠️ دخول خاطئ" : "⚠️ Failed Login",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-200",
  };
}

export default function SecurityAttacksTab({
  data,
  lang = "en",
  canManageBlocks = false,
  onRefresh,
}: {
  data: SecurityAnalytics;
  lang?: Lang;
  canManageBlocks?: boolean;
  onRefresh?: () => Promise<void> | void;
}) {
  const isAr = lang === "ar";
  const [filter, setFilter] = useState<"all" | "injection" | "blocked" | "failed">("all");
  const [query, setQuery] = useState("");
  const [banIpInput, setBanIpInput] = useState("");
  const [banReasonInput, setBanReasonInput] = useState("");
  const [banDuration, setBanDuration] = useState<string>("permanent");
  const [busyIp, setBusyIp] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const { totals, blockedIps, byIp } = data;
  const q = query.trim().toLowerCase();

  async function banIp(ip: string, reason?: string, durationStr = "permanent") {
    const cleanIp = ip.trim();
    if (!cleanIp) return;
    setBusyIp(cleanIp);
    setNotice(null);
    const durationMinutes = durationStr === "permanent" ? null : Number(durationStr);
    try {
      const r = await fetch("/api/admin/security/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ip: cleanIp,
          reason: reason?.trim() || undefined,
          durationMinutes,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setNotice({
          ok: true,
          text: d?.pendingApproval
            ? d.message
            : isAr
              ? `تم حظر ${cleanIp} على مستوى الموقع وقاعدة البيانات.`
              : `Blocked ${cleanIp} across HTTP firewall & login.`,
        });
        setBanIpInput("");
        setBanReasonInput("");
        if (!d?.pendingApproval) await onRefresh?.();
      } else {
        setNotice({ ok: false, text: d.error || (isAr ? "فشل تنفيذ الحظر." : "Failed to block IP.") });
      }
    } finally {
      setBusyIp(null);
    }
  }

  async function unbanIp(ip: string) {
    setBusyIp(ip);
    setNotice(null);
    try {
      const r = await fetch("/api/admin/security/blocks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setNotice({
          ok: true,
          text: d?.pendingApproval
            ? d.message
            : isAr
              ? `تم فك الحظر عن ${ip}.`
              : `Unbanned ${ip}.`,
        });
        if (!d?.pendingApproval) await onRefresh?.();
      } else {
        setNotice({ ok: false, text: d.error || (isAr ? "فشل فك الحظر." : "Failed to unban IP.") });
      }
    } finally {
      setBusyIp(null);
    }
  }

  const filteredIps = byIp
    .map((group) => {
      const events = group.events.filter((ev) => {
        if (filter === "injection" && ev.action !== "sqli-attempt" && ev.action !== "xss-attempt") return false;
        if (filter === "blocked" && ev.action !== "rate-limited" && ev.action !== "locked-login" && ev.action !== "ip-blocked") return false;
        if (filter === "failed" && ev.action !== "failed-login") return false;
        if (
          q &&
          !group.ip.toLowerCase().includes(q) &&
          !ev.username.toLowerCase().includes(q) &&
          !(ev.ua || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
      return { ...group, matchedEvents: events };
    })
    .filter((group) => {
      if (filter === "injection") return group.sqliCount + group.xssCount > 0 && group.matchedEvents.length > 0;
      if (filter === "blocked") return group.blockedCount > 0 && group.matchedEvents.length > 0;
      if (filter === "failed") return group.failedCount > 0 && group.matchedEvents.length > 0;
      return q ? group.ip.toLowerCase().includes(q) || group.matchedEvents.length > 0 : true;
    });

  return (
    <div className="flex flex-col gap-3" dir={isAr ? "rtl" : "ltr"}>
      {notice && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            notice.ok
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              : "border-red-500/40 bg-red-500/15 text-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Security KPI Cards */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-red-500/35 bg-red-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-red-200">
            {isAr ? "🚨 إجمالي المحاولات والهجمات" : "🚨 Total Attacks & Fails"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-red-300">
            {totals.totalEvents.toLocaleString("en-US")}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {totals.latestTs
              ? `${isAr ? "آخر محاولة:" : "Latest:"} ${formatEventTime(totals.latestTs, isAr)}`
              : isAr ? "لا توجد محاولات" : "No events yet"}
          </div>
        </div>

        <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-amber-200">
            {isAr ? "🕵️ عناوين IP المهاجمة/المشبوهة" : "🕵️ Source Attacker IPs"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">
            {totals.attackerIps.toLocaleString("en-US")} <span className="text-xs font-medium text-amber-200/80">IP</span>
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {isAr ? "حظر تلقائي بعد 6 فشل أو محاولتي حقن" : "Auto-bans at 6 fails or SQLi/XSS"}
          </div>
        </div>

        <div className="rounded-xl border border-orange-400/35 bg-orange-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-orange-200">
            {isAr ? "💉 محاولات حقن (SQLi / XSS)" : "💉 Injection Probes (SQLi / XSS)"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-orange-300">
            {(totals.sqliAttempts + totals.xssAttempts).toLocaleString("en-US")}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {totals.sqliAttempts.toLocaleString("en-US")} SQLi • {totals.xssAttempts.toLocaleString("en-US")} XSS
          </div>
        </div>

        <div className="rounded-xl border border-purple-400/35 bg-purple-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-purple-200">
            {isAr ? "🚫 عناوين IP محظورة الآن (403)" : "🚫 Active HTTP IP Blocks (403)"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-purple-300">
            {(totals.activeBlocks || blockedIps.length).toLocaleString("en-US")}{" "}
            <span className="text-xs font-normal text-zinc-400">
              • {totals.blockedAttempts.toLocaleString("en-US")} {isAr ? "مصدود" : "hits"}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {isAr ? "يُمنع على مستوى Middleware قبل الداتابيز" : "Enforced at Edge middleware before DB"}
          </div>
        </div>
      </div>

      {/* Active Blocked IPs & Manual Ban Controls */}
      <div className="rounded-xl border border-purple-500/30 bg-[#0A0F1A] p-3 text-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-purple-200">
            {isAr ? `🚫 قائمة الحظر الفوري (${blockedIps.length})` : `🚫 Active Firewall Blocklist (${blockedIps.length})`}
          </h4>
          <span className="text-[10px] text-zinc-400">
            {isAr
              ? "أي IP هنا يأخذ 403 Forbidden في الطلبات التلقائية ولا يصل للأدمن أو الداتابيز"
              : "Blocked IPs receive HTTP 403 at Edge middleware before hitting admin/DB"}
          </span>
        </div>

        {canManageBlocks && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void banIp(banIpInput, banReasonInput, banDuration);
            }}
            className="mb-3 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto_auto]"
          >
            <input
              value={banIpInput}
              onChange={(e) => setBanIpInput(e.target.value)}
              required
              placeholder={isAr ? "أدخل الـ IP لحظره (مثلاً 1.2.3.4)" : "IP address to block"}
              className="rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-purple-400"
              dir="ltr"
            />
            <input
              value={banReasonInput}
              onChange={(e) => setBanReasonInput(e.target.value)}
              placeholder={isAr ? "سبب الحظر (اختياري)" : "Reason (optional)"}
              className="rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white outline-none focus:border-purple-400"
            />
            <select
              value={banDuration}
              onChange={(e) => setBanDuration(e.target.value)}
              className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs text-white outline-none"
            >
              <option value="30">{isAr ? "30 دقيقة" : "30 min"}</option>
              <option value="360">{isAr ? "6 ساعات" : "6 hours"}</option>
              <option value="1440">{isAr ? "24 ساعة" : "24 hours"}</option>
              <option value="10080">{isAr ? "7 أيام" : "7 days"}</option>
              <option value="permanent">{isAr ? "حظر دائم" : "Permanent"}</option>
            </select>
            <button
              type="submit"
              disabled={!!busyIp}
              className="rounded-lg bg-red-600 px-3.5 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {isAr ? "🚫 حظر IP" : "🚫 Block IP"}
            </button>
          </form>
        )}

        {!blockedIps.length ? (
          <p className="text-[11px] text-zinc-500">
            {isAr ? "لا توجد عناوين IP محظورة حالياً." : "No IPs are currently blocked."}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {blockedIps.map((b) => (
              <div
                key={b.ip}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-purple-500/25 bg-black/45 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-red-300" dir="ltr">
                      {b.ip}
                    </span>
                    <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                      {b.expiresAt
                        ? `${isAr ? "ينتهي:" : "Expires:"} ${formatEventTime(b.expiresAt, isAr)}`
                        : isAr ? "حظر دائم" : "Permanent"}
                    </span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-400">
                      {isAr ? "بواسطة:" : "By:"} {b.blockedBy} • #{b.strikeCount}
                    </span>
                  </div>
                  {b.reason && <div className="mt-0.5 text-[11px] text-zinc-300">{b.reason}</div>}
                </div>
                {canManageBlocks && (
                  <button
                    type="button"
                    disabled={busyIp === b.ip}
                    onClick={() => void unbanIp(b.ip)}
                    className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    {isAr ? "✅ فك الحظر" : "✅ Unban"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 p-2.5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", isAr ? "الكل" : "All"],
              ["injection", isAr ? "💉 حقن SQLi/XSS" : "💉 SQLi / XSS"],
              ["blocked", isAr ? "🛡️ المحظورة" : "🛡️ Blocked"],
              ["failed", isAr ? "⚠️ دخول خاطئ عادي" : "⚠️ Normal Fails"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                filter === k ? "bg-red-600 text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? "بحث بالـ IP أو الـ Payload..." : "Search IP or payload..."}
          className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white outline-none focus:border-red-400 sm:w-64"
        />
      </div>

      {/* Grouped Attacker IPs with Expandable Stacked Attempts */}
      {!filteredIps.length ? (
        <div className="rounded-xl border border-white/10 bg-black/30 p-6 text-center text-xs text-zinc-400">
          {isAr ? "لا توجد محاولات هجوم مطابقة للفلتر." : "No matching security events found."}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredIps.map((g, idx) => (
            <details
              key={g.ip}
              open={idx === 0 && filteredIps.length <= 3}
              className="rounded-xl border border-red-500/25 bg-[#0A0E17] p-3.5"
            >
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-red-300" dir="ltr">
                    {g.ip}
                  </span>
                  {g.isBlockedNow && (
                    <span className="rounded-full border border-purple-400/50 bg-purple-500/25 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                      🚫 {isAr ? "محظور حالياً" : "BLOCKED"}
                    </span>
                  )}
                  <span className="rounded-full border border-red-500/40 bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold text-red-200">
                    {g.totalAttempts.toLocaleString("en-US")} {isAr ? "محاولة" : "attempts"}
                  </span>
                  {g.sqliCount > 0 && (
                    <span className="rounded-full border border-orange-400/40 bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold text-orange-200">
                      💉 {g.sqliCount.toLocaleString("en-US")} SQLi
                    </span>
                  )}
                  {g.xssCount > 0 && (
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      🧪 {g.xssCount.toLocaleString("en-US")} XSS
                    </span>
                  )}
                  {g.blockedCount > 0 && (
                    <span className="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                      🛡️ {g.blockedCount.toLocaleString("en-US")} {isAr ? "مصدود" : "blocked"}
                    </span>
                  )}
                  {g.failedCount > 0 && (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300">
                      ⚠️ {g.failedCount.toLocaleString("en-US")} {isAr ? "خطأ عادي" : "failed"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <span>
                    {isAr ? "آخر محاولة:" : "Last:"} {formatEventTime(g.lastTs, isAr)}
                  </span>
                  {canManageBlocks && g.ip !== "::1" && g.ip !== "127.0.0.1" && (
                    <button
                      type="button"
                      disabled={busyIp === g.ip}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (g.isBlockedNow) void unbanIp(g.ip);
                        else void banIp(g.ip, `Manual ban from attack log (${g.totalAttempts} attempts)`, "permanent");
                      }}
                      className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition disabled:opacity-50 ${
                        g.isBlockedNow
                          ? "bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                          : "bg-red-600 text-white hover:bg-red-500"
                      }`}
                    >
                      {g.isBlockedNow ? (isAr ? "فك الحظر" : "Unban") : (isAr ? "🚫 حظر دائم" : "🚫 Block IP")}
                    </button>
                  )}
                </div>
              </summary>

              <div className="mt-2.5 border-t border-white/10 pt-2.5 text-[11px] text-zinc-400">
                <div className="mb-2 flex flex-wrap gap-3">
                  <span>
                    <strong className="text-zinc-200">{isAr ? "أول محاولة:" : "First:"}</strong>{" "}
                    {formatEventTime(g.firstTs, isAr)}
                  </span>
                  <span>
                    <strong className="text-zinc-200">{isAr ? "آخر محاولة:" : "Last:"}</strong>{" "}
                    {formatEventTime(g.lastTs, isAr)}
                  </span>
                  {g.userAgents.length > 0 && (
                    <span className="break-all">
                      <strong className="text-zinc-200">User-Agent:</strong> {g.userAgents[0]}
                    </span>
                  )}
                </div>

                {/* All Detailed Attempts Stacked Vertically */}
                <div className="max-h-96 overflow-y-auto rounded-lg border border-white/10 bg-black/50 p-2" dir="ltr">
                  <div className="mb-1.5 px-1 text-[10px] font-semibold text-zinc-400">
                    {isAr
                      ? `عرض ${g.matchedEvents.length} من إجمالي ${g.totalAttempts} محاولة لهذا الـ IP (مرتبة من الأحدث للأقدم):`
                      : `Showing ${g.matchedEvents.length} of ${g.totalAttempts} attempts for this IP (newest first):`}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {g.matchedEvents.map((ev, eIdx) => {
                      const b = actionBadge(ev.action, isAr);
                      return (
                        <div
                          key={`${ev.ts}-${eIdx}`}
                          className="flex flex-col gap-1 rounded-md border border-white/5 bg-white/[0.03] px-2.5 py-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-bold text-zinc-500">#{eIdx + 1}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                                {b.label}
                              </span>
                              {ev.target && (
                                <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                                  {ev.target}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-zinc-400">{formatEventTime(ev.ts, isAr)}</span>
                          </div>
                          <div className="break-all font-mono text-[11px] text-emerald-300">
                            Payload / User: <span className="text-white">{ev.username || "(empty)"}</span>
                          </div>
                          {ev.ua && <div className="truncate text-[10px] text-zinc-500">UA: {ev.ua}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
