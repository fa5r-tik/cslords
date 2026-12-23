import type { Metadata } from "next";
import Link from "next/link";
import SnsStudyGuide from "@/components/SnsStudyGuide";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "كراسة المفاهيم والشرح — الأمن القومي (SNS) | CS Lords",
  description: "كراسة المفاهيم والمراجعة الشاملة لمادة الأمن القومي ومفهوم الدولة والأمن المائي.",
};

export default function SnsGuidePage() {
  const lang = getLang();

  return (
    <div className="flex flex-col gap-6 py-2">
      <nav className="glass flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/s/sns"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20"
          >
            <span>{lang === "ar" ? "→" : "←"}</span>
            <span>{lang === "ar" ? "رجوع للمادة" : "Back to Subject"}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2 opacity-90">
            <Link href="/" className="hover:underline">{t(lang).home}</Link>
            <span className="opacity-50">/</span>
            <Link href="/y/year-1" className="hover:underline">{lang === "ar" ? "سنة أولى" : "First Year"}</Link>
            <span className="opacity-50">/</span>
            <Link href="/s/sns" className="hover:underline">sns</Link>
            <span className="opacity-50">/</span>
            <span className="font-semibold text-white">{lang === "ar" ? "ملف الشرح" : "Study Guide"}</span>
          </div>
        </div>
      </nav>

      <SnsStudyGuide lang={lang} />
    </div>
  );
}
