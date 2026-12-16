import Link from "next/link";
import { notFound } from "next/navigation";
import ResourceTracker from "@/components/ResourceTracker";
import { getContent, getYear, getYears } from "@/lib/content";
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
        <ResourceTracker id={`sub:${s.slug}`} kind="subject" title={lang === "ar" && s.nameAr ? s.nameAr : s.name} href={`/s/${s.slug}`} />
      </nav>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...s.folders].sort((a, b) => a.order - b.order).map((f) => (
          <Link
            key={f.id}
            href={`/s/${s.slug}/${f.slug}`}
            className="glass-card glass-hover flex items-center justify-between gap-4 p-5"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1E6EFF]/25 bg-[#1E6EFF]/10 text-2xl">
                📁
              </span>
              <div className="min-w-0">
                <div className="truncate text-base font-bold text-white">{f.name}</div>
                <div className="text-xs text-zinc-400">
                  {f.files.length} {t(lang).files}
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-zinc-400">{lang === "ar" ? "←" : "→"}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
