import Link from "next/link";
import { notFound } from "next/navigation";
import CopyLinkButton from "@/components/CopyLinkButton";
import ResourceTracker from "@/components/ResourceTracker";
import ShareButton from "@/components/ShareButton";
import { getContent, getYear, getYears } from "@/lib/content";
import { getExamsBySubject } from "@/lib/exams";
import { getGuidesBySubject } from "@/lib/guides";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export default async function SubjectPage({ params }: { params: { subject: string } }) {
  const lang = getLang();
  const content = await getContent();
  const subjectParam = decodeURIComponent(params.subject);
  const s = content.subjects.find((x) => x.slug === subjectParam);
  if (!s) notFound();
  const y = getYear(s.year, getYears(content));
  const sec = s.section ? y.sections?.find((x) => x.slug === s.section) : undefined;
  const guides = getGuidesBySubject(s.slug);
  const exams = getExamsBySubject(s.slug);

  return (
    <>
      <nav className="glass mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link
          href={sec ? `/y/${y.slug}/${sec.slug}` : `/y/${y.slug}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20"
        >
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <Link href={`/y/${y.slug}`} className="hover:underline">{lang === "ar" ? y.nameAr : y.name}</Link>
          {sec && (
            <>
              <span className="opacity-50">/</span>
              <Link href={`/y/${y.slug}/${sec.slug}`} className="hover:underline">{lang === "ar" && sec.nameAr ? sec.nameAr : sec.name}</Link>
            </>
          )}
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{lang === "ar" && s.nameAr ? s.nameAr : s.name}</span>
        </div>
        <div className="ms-auto">
          <ShareButton path={`/s/${s.slug}`} title={lang === "ar" && s.nameAr ? s.nameAr : s.name} lang={lang} />
        </div>
        <ResourceTracker id={`sub:${s.slug}`} kind="subject" title={lang === "ar" && s.nameAr ? s.nameAr : s.name} href={`/s/${s.slug}`} />
      </nav>

      {(guides.length > 0 || exams.length > 0) && (
        <section className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {guides.map((g) => (
            <div
              key={g.slug}
              className="glass-panel flex flex-col justify-between gap-4 border-amber-400/25 p-5"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-2xl">
                  📖
                </span>
                <div className="min-w-0">
                  <div className="mb-1 inline-flex items-center rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    {lang === "ar" ? g.badgeAr : g.badge}
                  </div>
                  <h2 className="text-base font-extrabold text-white">
                    {lang === "ar" ? g.titleAr : g.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {lang === "ar" ? g.descriptionAr : g.description}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={g.href}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E6EFF] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#3985FF]"
                >
                  <span>📖</span>
                  <span>{lang === "ar" ? "فتح ملف الشرح" : "Open Study Guide"}</span>
                </Link>
                <a
                  href={g.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 hover:text-white"
                >
                  {lang === "ar" ? "فتح في تبويب منفصل ↗" : "New Tab ↗"}
                </a>
                <CopyLinkButton path={g.standalonePath} lang={lang} />
              </div>
            </div>
          ))}

          {exams.map((ex) => {
            const totalQs = ex.models.reduce((acc, m) => acc + m.questions.length, 0);
            return (
              <div
                key={ex.slug}
                className="glass-panel flex flex-col justify-between gap-4 border-[#1E6EFF]/30 p-5"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#1E6EFF]/35 bg-[#1E6EFF]/15 text-2xl">
                    📝
                  </span>
                  <div className="min-w-0">
                    <div className="mb-1 inline-flex items-center rounded-full border border-[#1E6EFF]/35 bg-[#1E6EFF]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#3985FF]">
                      {ex.models.length} {lang === "ar" ? "نماذج تفاعلية" : "Practice Models"} • {totalQs}{" "}
                      {lang === "ar" ? "سؤال" : "Questions"}
                    </div>
                    <h2 className="text-base font-extrabold text-white">{ex.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {lang === "ar"
                        ? "اختبر نفسك في نماذج الامتحانات مع تصحيح فوري، شرح الإجابات، وحفظ الدرجة."
                        : "Practice interactive exam models with instant grading and answer explanations."}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/exams/${ex.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E6EFF] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#3985FF]"
                  >
                    <span>📝</span>
                    <span>{lang === "ar" ? "ابدأ حل نماذج الامتحان" : "Start Practice Exams"}</span>
                  </Link>
                  <CopyLinkButton path={`/exams/${ex.slug}`} lang={lang} />
                </div>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...s.folders].sort((a, b) => a.order - b.order).map((f) => (
          <div
            key={f.id}
            className="glass-card glass-hover flex items-center justify-between gap-3 p-5"
          >
            <Link href={`/s/${s.slug}/${f.slug}`} className="flex min-w-0 flex-1 items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1E6EFF]/25 bg-[#1E6EFF]/10 text-2xl">
                📁
              </span>
              <div className="min-w-0">
                <div className="truncate text-base font-bold text-white">{f.name}</div>
                <div className="text-xs text-zinc-400">
                  {f.files.length} {t(lang).files}
                </div>
              </div>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <ShareButton path={`/s/${s.slug}/${f.slug}`} title={`${s.name} — ${f.name}`} lang={lang} compact />
              <Link href={`/s/${s.slug}/${f.slug}`} className="text-xs font-semibold text-zinc-400 hover:text-white">
                {lang === "ar" ? "←" : "→"}
              </Link>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
