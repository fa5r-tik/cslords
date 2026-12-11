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

  const { subjects } = content;
  const cards = [...subjects]
    .filter((s) => (s.year || "year-1") === year.slug)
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
      <nav className="mb-6 text-sm opacity-80">
        <Link href="/">{t(lang).home}</Link> / {lang === "ar" ? year.nameAr : year.name}
      </nav>
      {!cards.length ? (
        <p className="py-16 text-center opacity-70">{t(lang).empty}</p>
      ) : (
        <SubjectGrid cards={cards} placeholder={t(lang).search} label={t(lang).files} none={t(lang).none} />
      )}
    </>
  );
}
