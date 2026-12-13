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
  const subjectParam = decodeURIComponent(params.subject);
  const folderParam = decodeURIComponent(params.folder);
  const s = content.subjects.find((x) => x.slug === subjectParam);
  const f = s?.folders.find((x) => x.slug === folderParam);
  if (!s || !f) notFound();
  const y = getYear(s.year, getYears(content));
  const sec = s.section ? y.sections?.find((x) => x.slug === s.section) : undefined;
  return (
    <>
      <nav className="glass mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link
          href={`/s/${s.slug}`}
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
          <Link href={`/s/${s.slug}`} className="hover:underline">{lang === "ar" && s.nameAr ? s.nameAr : s.name}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{f.name}</span>
        </div>
      </nav>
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
