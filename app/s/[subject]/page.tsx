import Link from "next/link";
import { notFound } from "next/navigation";
import { getContent, getYear, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
export const dynamic = "force-dynamic";
export default async function SubjectPage({ params }: { params: { subject: string } }) {
  const lang = getLang();
  const content = await getContent();
  const s = content.subjects.find((x) => x.slug === params.subject);
  if (!s) notFound();
  const y = getYear(s.year, getYears(content));
  return (
    <>
      <nav className="mb-6 text-sm opacity-80"><Link href="/">{t(lang).home}</Link> / <Link href={`/y/${y.slug}`}>{lang === "ar" ? y.nameAr : y.name}</Link> / {lang === "ar" && s.nameAr ? s.nameAr : s.name}</nav>
      <div className="grid gap-5 sm:grid-cols-2">
        {[...s.folders].sort((a, b) => a.order - b.order).map((f) => (
          <Link key={f.id} href={`/s/${s.slug}/${f.slug}`} className="glass p-8 text-center">
            <div className="text-5xl">📁</div><div className="mt-3 text-xl font-bold">{f.name}</div>
            <div className="text-xs opacity-70">{f.files.length} {t(lang).files}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
