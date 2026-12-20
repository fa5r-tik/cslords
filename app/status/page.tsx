import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { isDatabaseHealthy } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function StatusPage() {
  const lang = getLang();
  const start = Date.now();
  const dbOk = await isDatabaseHealthy();
  const latency = Date.now() - start;

  const services = [
    {
      name: lang === "ar" ? "تطبيق الويب (CS Lords)" : "Web Application (CS Lords)",
      ok: true,
      detail: "Operational",
    },
    {
      name: lang === "ar" ? "قاعدة البيانات (Supabase)" : "Database PostgreSQL",
      ok: dbOk,
      detail: dbOk ? `Operational (${latency}ms)` : "Degraded / Unreachable",
    },
    {
      name: lang === "ar" ? "تتبع الملفات والروابط" : "File Tracking & Redirects",
      ok: dbOk,
      detail: dbOk ? "Operational" : "Unavailable",
    },
  ];

  const allOk = services.every((s) => s.ok);

  return (
    <div className="py-2">
      <AutoRefresh ms={5000} />
      <nav className="glass-panel mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{lang === "ar" ? "حالة النظام" : "System Status"}</span>
        </div>
      </nav>

      <div className="glass-panel mx-auto max-w-2xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">
              {lang === "ar" ? "حالة خدمات CS Lords" : "CS Lords System Status"}
            </h1>
            <p className="mt-1 text-xs text-zinc-400">Powered by Mix Host</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${allOk ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
              }`}
          >
            {allOk
              ? lang === "ar"
                ? "● جميع الأنظمة تعمل"
                : "● All Systems Operational"
              : lang === "ar"
                ? "● توجد مشكلة تقنية"
                : "● Partial Outage"}
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {services.map((s) => (
            <div key={s.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070B]/70 px-4 py-3.5 text-sm">
              <span className="font-semibold text-white">{s.name}</span>
              <span className={`text-xs font-bold ${s.ok ? "text-emerald-400" : "text-red-400"}`}>
                {s.ok ? "● " : "● "}
                {s.detail}
              </span>
            </div>
          ))}
        </div>

        {!allOk && (
          <div className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-center text-xs text-red-200">
            {lang === "ar" ? "هناك مشكلة جاري الحل — تواصل مع @mix.host" : "Experiencing an issue — contact @mix.host"}
          </div>
        )}
      </div>
    </div>
  );
}
