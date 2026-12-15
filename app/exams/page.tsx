import Link from "next/link";
import { EXAMS } from "@/lib/exams";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export default function ExamsIndexPage() {
  const lang = getLang();
  return (
    <div className="py-4">
      <nav className="glass mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">Exam Question Banks</span>
        </div>
      </nav>
      <div className="grid gap-5 sm:grid-cols-2">
        {EXAMS.map((ex) => (
          <Link key={ex.slug} href={`/exams/${ex.slug}`} className="glass p-6 transition hover:scale-[1.01]">
            <div className="text-xs font-bold text-sky-300">{ex.year}</div>
            <div className="mt-1 text-lg font-bold">{ex.subject}</div>
            <div className="mt-2 text-xs opacity-70">{ex.models.length} Models</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
