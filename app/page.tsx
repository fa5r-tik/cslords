import Link from "next/link";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = getLang();
  const content = await getContent();
  const { subjects } = content;
  const years = getYears(content);

  return (
    <div className="py-4">
      <h1 className="mb-6 text-center text-2xl font-bold">{t(lang).chooseYear}</h1>
      <div className="grid gap-6 sm:grid-cols-2">
        {years.map((y) => {
          const yearSubjects = subjects.filter((s) => (s.year || "year-1") === y.slug);
          return (
            <Link key={y.slug} href={`/y/${y.slug}`} className="glass p-10 text-center transition hover:scale-[1.01]">
              <div className="text-5xl">🎓</div>
              <div className="mt-4 text-2xl font-bold">{lang === "ar" && y.nameAr ? y.nameAr : y.name}</div>
              <div className="mt-2 text-sm opacity-70">
                {yearSubjects.length} {t(lang).subjects}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
