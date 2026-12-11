import Link from "next/link";
import { notFound } from "next/navigation";
import { getContent, getYear, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
export const dynamic = "force-dynamic";
const ICON: Record<string, string> = { pdf: "📕", docx: "📘", pptx: "📙", zip: "🗜️", video: "🎬", other: "📄" };
export default async function FolderPage({ params }: { params: { subject: string; folder: string } }) {
  const lang = getLang();
  const content = await getContent();
  const s = content.subjects.find((x) => x.slug === params.subject);
  const f = s?.folders.find((x) => x.slug === params.folder);
  if (!s || !f) notFound();
  const y = getYear(s.year, getYears(content));
  return (
    <>
      <nav className="mb-6 text-sm opacity-80"><Link href="/">{t(lang).home}</Link> / <Link href={`/y/${y.slug}`}>{lang === "ar" ? y.nameAr : y.name}</Link> / <Link href={`/s/${s.slug}`}>{lang === "ar" && s.nameAr ? s.nameAr : s.name}</Link> / {f.name}</nav>
      {!f.files.length && <p className="py-16 text-center opacity-70">{t(lang).empty}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {f.files.map((file) => (
          <a key={file.id} href={`/api/go/${file.id}`} target="_blank" rel="noopener noreferrer" className="glass flex items-start gap-3 p-4">
            <span className="text-3xl">{ICON[file.type] || ICON.other}</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold" dir="ltr">{file.name}</span>
              {file.description && <span className="block text-sm opacity-70">{file.description}</span>}
              <span className="block text-xs opacity-50">{new Date(file.createdAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}</span>
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
