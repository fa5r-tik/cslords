import Link from "next/link";
import { notFound } from "next/navigation";
import ExamPlayer from "@/components/ExamPlayer";
import { getExam } from "@/lib/exams";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export default function ExamPage({ params }: { params: { slug: string } }) {
  const lang = getLang();
  const exam = getExam(params.slug);
  if (!exam) notFound();

  return (
    <div className="py-4">
      <div dir="rtl" className="mb-4 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-center text-sm font-semibold text-amber-200">
        ⚠️ تنويه: هذه الأسئلة والإجابات هي اجتهاد شخصي من طالب للمساعدة في المذاكرة وليست نماذج امتحانات رسمية.
      </div>
      <nav className="glass mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link href="/exams" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <Link href="/exams" className="hover:underline">Exams</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{exam.subject} ({exam.year})</span>
        </div>
      </nav>
      <ExamPlayer examSlug={exam.slug} models={exam.models} />
    </div>
  );
}
