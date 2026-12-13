import Link from "next/link";
import { notFound } from "next/navigation";
import SubjectGrid from "@/components/SubjectGrid";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function SectionPage({ params }: { params: { year: string; section: string } }) {
  const lang = getLang();
  const content = await getContent();
  const year = getYears(content).find((y) => y.slug === params.year);
  const sec = (content.sections || []).find((x) => x.year === params.year && x.slug === params.section);
  if (!year || !sec) notFound();

  const cards = [...content.subjects]
    .filter((s) => (s.year || "year-1") === year.slug && s.section === sec.slug)
    .sort((a, b) => a.order - b.order)
    .map((s) => {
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
          href={`/y/${year.slug}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20"
        >
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <Link href={`/y/${year.slug}`} className="hover:underline">{lang === "ar" ? year.nameAr : year.name}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{lang === "ar" && sec.nameAr ? sec.nameAr : sec.name}</span>
        </div>
      </nav>
      {sec.author && (
        <div className="mb-6 text-center text-sm font-medium text-emerald-300">{sec.author}</div>
      )}
      {!cards.length ? (
        <p className="py-16 text-center opacity-70">{t(lang).empty}</p>
      ) : (
        <SubjectGrid cards={cards} placeholder={t(lang).search} label={t(lang).files} none={t(lang).none} />
      )}
    </>
  );
}
