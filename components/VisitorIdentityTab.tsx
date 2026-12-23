"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { VisitorIdentityAnalytics } from "@/lib/visitorIdentity";

export default function VisitorIdentityTab({
  data,
  lang,
}: {
  data: VisitorIdentityAnalytics;
  lang: Lang;
}) {
  const isAr = lang === "ar";
  const [filter, setFilter] = useState<"all" | "ip_changed" | "confirmed" | "google" | "probable">("all");
  const t = data.totals;

  const filtered = data.visitors.filter((v) => {
    if (filter === "ip_changed") return v.distinctIps >= 2;
    if (filter === "confirmed") return v.visitCount >= 2 || v.deviceCount >= 2;
    if (filter === "google") return v.hasGoogle;
    if (filter === "probable") return v.hasProbableFp;
    return true;
  });

  const fmtDate = (iso?: string | null) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true });
    } catch {
      return String(iso);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {data.migrationPending && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-xs text-amber-200">
          ⚠️ {isAr
            ? "جداول الهوية الجديدة (visitors / visitor_devices / visitor_visits) غير مطبقة على قاعدة البيانات بعد. راجع ملف 20261223_visitor_identity_consent.sql وخذ نسخة احتياطية قبل تطبيقه."
            : "Identity tables (visitors / visitor_devices / visitor_visits) are not applied on the database yet. Review 20261223_visitor_identity_consent.sql and take a backup first."}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-6">
        <div className="rounded-lg border border-white/10 bg-black/40 p-2.5">
          <div className="text-lg font-bold text-white">{t.uniqueVisitors}</div>
          <div className="opacity-70">{isAr ? "الزوار الفريدون" : "Unique Visitors"}</div>
        </div>
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5">
          <div className="text-lg font-bold text-emerald-300">{t.returningVisitors}</div>
          <div className="opacity-80">{isAr ? "زوار متكررون" : "Returning"}</div>
        </div>
        <div className="rounded-lg border border-[#1E6EFF]/35 bg-[#1E6EFF]/15 p-2.5">
          <div className="text-lg font-bold text-[#7BB2FF]">{t.ipChangedReturningVisitors}</div>
          <div className="opacity-85">{isAr ? "عادوا بعد تغيّر IP" : "Returned w/ New IP"}</div>
        </div>
        <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 p-2.5">
          <div className="text-lg font-bold text-sky-300">{t.totalDevices}</div>
          <div className="opacity-80">{isAr ? "إجمالي الأجهزة" : "Devices"}</div>
        </div>
        <div className="rounded-lg border border-purple-500/25 bg-purple-500/10 p-2.5">
          <div className="text-lg font-bold text-purple-300">{t.googleLinkedVisitors}</div>
          <div className="opacity-80">{isAr ? "مرتبط بـ Google" : "Google Linked"}</div>
        </div>
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
          <div className="text-lg font-bold text-amber-300">{t.probableFpVisitors}</div>
          <div className="opacity-85">{isAr ? "بصمة محتملة (غير مدمج)" : "Probable FP Only"}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 p-2 text-[11px]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all" as const, label: isAr ? `الكل (${data.visitors.length})` : `All (${data.visitors.length})` },
            { id: "ip_changed" as const, label: isAr ? "🔄 تغيّر الـ IP" : "🔄 IP Changed" },
            { id: "confirmed" as const, label: isAr ? "✅ متكرر مؤكد" : "✅ Returning" },
            { id: "google" as const, label: isAr ? "🔵 Google One Tap" : "🔵 Google Linked" },
            { id: "probable" as const, label: isAr ? "🟡 تطابق بصمة محتمل" : "🟡 Probable FP" },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                filter === btn.id ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-zinc-400">
          {isAr ? "الاحتفاظ: 90 يوم زيارات • 180 يوم أجهزة" : "Retention: 90d visits • 180d devices"}
        </span>
      </div>

      <div className="max-h-96 space-y-2 overflow-y-auto rounded-lg bg-black/50 p-2 text-xs" dir="ltr">
        {!filtered.length ? (
          <p className="p-4 text-center opacity-60">
            {isAr ? "لا توجد بيانات زوار مطابقة لهذا الفلتر." : "No consented visitor records match this filter."}
          </p>
        ) : (
          filtered.map((v) => {
            const isReturning = v.visitCount >= 2 || v.deviceCount >= 2 || v.distinctIps >= 2;
            return (
              <details key={v.id} className="rounded-lg border border-white/10 bg-black/45 p-3">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-white">
                      {v.hasGoogle && v.googleEmail ? v.googleEmail : `Visitor ${v.id.slice(0, 8)}`}
                    </span>
                    {v.hasGoogle && (
                      <span className="rounded-full border border-purple-400/40 bg-purple-500/20 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                        Google Verified
                      </span>
                    )}
                    {v.distinctIps >= 2 && (
                      <span className="rounded-full border border-[#1E6EFF]/45 bg-[#1E6EFF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#8EC0FF]">
                        IP Changed ({v.distinctIps} IPs)
                      </span>
                    )}
                    {isReturning && (
                      <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Returning ({v.visitCount} visits)
                      </span>
                    )}
                    {v.hasProbableFp && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        Probable FP (Unmerged)
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] opacity-75">
                    {v.deviceCount} device(s) • Last: {fmtDate(v.lastSeenAt)}
                  </span>
                </summary>

                <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2 text-[11px] text-zinc-300">
                  <div className="flex flex-wrap gap-3 opacity-80">
                    <span>Visitor ID: <code>{v.id}</code></span>
                    <span>Consent: <strong>{v.consentStatus}</strong></span>
                    <span>Expires: {fmtDate(v.expiresAt)}</span>
                  </div>
                  {v.ipList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="opacity-70">IPs seen:</span>
                      {v.ipList.map((ip) => (
                        <span key={ip} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                          {ip}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {v.devices.map((dev) => (
                      <div key={dev.deviceId} className="rounded border border-white/10 bg-black/40 px-2.5 py-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sky-300">Device: {dev.deviceId}</span>
                          <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold">
                            {dev.matchConfidence}
                          </span>
                        </div>
                        {dev.probableMatchVisitorId && (
                          <div className="mt-1 text-[10px] text-amber-300">
                            Probable FP match with Visitor <code>{dev.probableMatchVisitorId}</code> (kept unmerged)
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap gap-3 text-[10px] opacity-70">
                          <span>Last IP: {dev.lastIp || "—"}</span>
                          <span>Device Expires: {fmtDate(dev.expiresAt)}</span>
                          {dev.lastUa && <span className="max-w-md truncate">UA: {dev.lastUa}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            );
          })
        )}
      </div>
    </div>
  );
}
