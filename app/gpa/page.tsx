import Link from "next/link";
import GpaCalculator from "@/components/GpaCalculator";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export default function GpaPage() {
  const lang = getLang();
  return (
    <div className="py-4">
      <nav className="glass mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20"
        >
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">ACU GPA Calculator</span>
        </div>
      </nav>
      <GpaCalculator />
    </div>
  );
}
