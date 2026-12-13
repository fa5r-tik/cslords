import Link from "next/link";
import { notFound } from "next/navigation";
import SubjectGrid from "@/components/SubjectGrid";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function YearPage({ params }: { params: { year: string } }) {
  const lang = getLang();
  const content = await getContent();
  const year = getYears(content).find((y) => y.slug === params.year);
  if (!year) notFound();

  const yearSections = [...(content.sections || [])]
    .filter((sec) => sec.year === year.slug)
    .sort((a, b) => a.order - b.order);

  const yearSubjects = [...content.subjects]
    .filter((s) => (s.year || "year-1") === year.slug)
    .sort((a, b) => a.order - b.order);

  const unassignedSubjects = yearSections.length
    ? yearSubjects.filter((s) => !s.section || !yearSections.some((sec) => sec.slug === s.section))
    : yearSubjects;

  const cards = unassignedSubjects.map((s) => {
    const files = s.folders.flatMap((f) => f.files);
    return {
      slug: s.slug,
      title: lang === "ar" && s.nameAr ? s.nameAr : s.name,
      image: s.image,
      count: files.length,
      fileNames: [s.name, s.nameAr || "", ...files.map((f) => f.name)],
    };
  });

  return (
    <>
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
          <span className="font-semibold text-white">{lang === "ar" ? year.nameAr : year.name}</span>
        </div>
      </nav>

      {yearSections.length > 0 && (
        <div className="mb-8 grid gap-5 sm:grid-cols-2">
          {yearSections.map((sec) => {
            const count = yearSubjects.filter((s) => s.section === sec.slug).length;
            return (
              <Link
                key={sec.id}
                href={`/y/${year.slug}/${sec.slug}`}
                className="glass flex flex-col items-center justify-center p-8 text-center transition hover:scale-[1.01]"
              >
                <div className="text-5xl">📂</div>
                <div className="mt-3 text-xl font-bold">{lang === "ar" && sec.nameAr ? sec.nameAr : sec.name}</div>
                {sec.author && <div className="mt-1 text-sm text-emerald-300">{sec.author}</div>}
                <div className="mt-2 text-xs opacity-70">
                  {count} {t(lang).subjects}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {!yearSections.length && !cards.length ? (
        <p className="py-16 text-center opacity-70">{t(lang).empty}</p>
      ) : cards.length > 0 ? (
        <SubjectGrid cards={cards} placeholder={t(lang).search} label={t(lang).files} none={t(lang).none} />
      ) : null}
    </>
  );
}
