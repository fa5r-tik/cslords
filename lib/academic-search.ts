import { getContent, getYears } from "@/lib/content";
import { EXAMS } from "@/lib/exams";

export type AcademicSearchResult = {
  kind: "year" | "subject" | "category" | "file" | "exam";
  title: string;
  subtitle: string;
  href: string;
  external?: boolean;
  subjectSlug?: string;
  subjectName?: string;
  folderSlug?: string;
  folderName?: string;
  yearSlug?: string;
  score: number;
  reason: string;
};

export function normalizeAcademicText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[_/\\\-–—.,:;!?()[\]{}"'""''`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIAS_GROUPS: string[][] = [
  ["data structure", "data structures", "ds", "الداتا", "داتا", "داتا استركشر", "داتا ستراكتشر", "هياكل البيانات", "هياكل"],
  ["structure programming", "structured programming", "cpp", "c++", "سي بلس", "برمجه هيكلية", "البرمجه الهيكليه", "برمجه"],
  ["calculus 2", "calculus", "cal2", "cal 2", "كالكولاس", "كالكلس", "تفاضل", "تكامل", "التفاضل والتكامل"],
  ["linear algebra 2", "linear algebra", "linear", "la", "la2", "جبر خطي", "الجبر الخطي", "لينير", "لينيير"],
  ["probability statistics", "probability", "statistics", "prob", "stats", "احتمالات", "احصاء", "الاحتمالات والاحصاء"],
  ["logic design", "logic", "digital logic", "لوجيك", "تصميم منطقي", "التصميم المنطقي"],
  ["physics", "phys", "فيزياء", "فزياء", "فيزيا", "دوائر كهربيه", "circuits"],
  ["management", "mgt", "اداره", "الاداره", "منجمنت"],
  ["intro to cs", "introduction to computer science", "intro", "cs", "مقدمه حاسبات", "انترو"],
  ["critical thinking", "critical", "تفكير نقدي", "التفكير النقدي"],
  ["sns", "اس ان اس", "امن قومي", "الامن القومي"],
  ["lecture", "lectures", "lec", "محاضره", "محاضرات", "ليكتشر", "ليك"],
  ["lab", "labs", "معمل", "معامل", "لاب"],
  ["section", "sections", "tutorial", "tutorials", "سكشن", "سكاشن", "تيتوريال"],
  ["question bank", "que", "questions", "exam", "exams", "mcq", "بنك اسئله", "اسئله", "امتحان", "امتحانات"],
  ["assignment", "assignments", "sheet", "sheets", "اسايمنت", "شيت", "شيتات", "واجب"],
  ["recordings", "recording", "record", "ريكورد", "تسجيل", "تسجيلات"],
  ["books", "book", "كتاب", "كتب", "مرجع", "مراجع"],
  ["linked list", "linked lists", "لينكد ليست", "قوائم متصله"],
  ["stack", "ستاك", "مكدس"],
  ["queue", "كيو", "طابور"],
  ["tree", "trees", "bst", "avl", "تري", "شجره"],
  ["graph", "graphs", "جراف"],
  ["recursion", "ريكيرجن", "استدعاء ذاتي"],
  ["integration", "انتجريشن", "تكامل"],
  ["improper integrals", "التكامل المعتل"],
];

function expandQueryTerms(normalizedQuery: string): string[] {
  const terms = new Set<string>([normalizedQuery]);
  const words = normalizedQuery.split(" ").filter((w) => w.length >= 2);
  for (const w of words) terms.add(w);

  for (const group of ALIAS_GROUPS) {
    const normGroup = group.map(normalizeAcademicText);
    const matched = normGroup.some(
      (alias) => normalizedQuery === alias || normalizedQuery.includes(alias) || words.includes(alias)
    );
    if (matched) {
      for (const alias of normGroup) terms.add(alias);
    }
  }
  return Array.from(terms);
}

function scoreMatch(haystackRaw: string, rawQuery: string, expandedTerms: string[]): { score: number; reason: string } {
  const h = normalizeAcademicText(haystackRaw);
  if (!h) return { score: 0, reason: "" };
  if (h === rawQuery) return { score: 100, reason: "Exact match" };
  if (h.includes(rawQuery)) return { score: 80, reason: "Direct phrase match" };

  let best = 0;
  let reason = "";
  let tokenHits = 0;

  for (const term of expandedTerms) {
    if (term.length < 2) continue;
    if (h.includes(term)) {
      tokenHits += 1;
      const weight = term.includes(" ") ? 55 : 28;
      if (weight > best) {
        best = weight;
        reason = `Matched alias/keyword "${term}"`;
      }
    }
  }
  if (tokenHits > 1) {
    best += Math.min(25, tokenHits * 6);
  }
  return { score: best, reason };
}

export async function searchAcademicContent(
  query: string,
  options?: { kind?: string; yearSlug?: string; subjectSlug?: string; limit?: number }
): Promise<AcademicSearchResult[]> {
  const q = normalizeAcademicText(query);
  const kindFilter = options?.kind || "all";
  const limit = Math.min(Math.max(options?.limit || 20, 1), 40);
  if (!q || q.length < 2) return [];

  const expanded = expandQueryTerms(q);
  const content = await getContent();
  const years = getYears(content);
  const results: AcademicSearchResult[] = [];

  if (kindFilter === "all" || kindFilter === "exam") {
    for (const ex of EXAMS) {
      const m = scoreMatch(`${ex.title} ${ex.subject} ${ex.year} ${ex.slug}`, q, expanded);
      if (m.score > 0) {
        results.push({
          kind: "exam",
          title: ex.subject,
          subtitle: `${ex.year} • ${ex.models.length} Models`,
          href: `/exams/${ex.slug}`,
          score: m.score + 5,
          reason: m.reason,
        });
      }
    }
  }

  if (kindFilter === "all" || kindFilter === "year") {
    for (const y of years) {
      const m = scoreMatch(`${y.name} ${y.nameAr || ""} ${y.slug}`, q, expanded);
      if (m.score > 0) {
        results.push({
          kind: "year",
          title: y.nameAr || y.name,
          subtitle: "Academic Year",
          href: `/y/${y.slug}`,
          yearSlug: y.slug,
          score: m.score,
          reason: m.reason,
        });
      }
    }
  }

  for (const s of content.subjects) {
    const subYear = s.year || "year-1";
    if (options?.yearSlug && subYear !== options.yearSlug) continue;
    if (options?.subjectSlug && s.slug !== options.subjectSlug) continue;

    const yr = years.find((y) => y.slug === subYear);
    const yrLabel = yr?.nameAr || yr?.name || subYear;

    const subText = `${s.name} ${s.nameAr || ""} ${s.slug}`;
    const subMatch = scoreMatch(subText, q, expanded);
    if ((kindFilter === "all" || kindFilter === "subject") && subMatch.score > 0) {
      results.push({
        kind: "subject",
        title: s.name,
        subtitle: s.nameAr ? `${yrLabel} • ${s.nameAr}` : yrLabel,
        href: `/s/${s.slug}`,
        subjectSlug: s.slug,
        subjectName: s.name,
        yearSlug: subYear,
        score: subMatch.score + 10,
        reason: subMatch.reason,
      });
    }

    for (const f of s.folders) {
      const folderMatch = scoreMatch(`${s.name} ${s.nameAr || ""} ${f.name} ${f.slug}`, q, expanded);
      if ((kindFilter === "all" || kindFilter === "category") && folderMatch.score > 0) {
        const ownFolderMatch = scoreMatch(`${f.name} ${f.slug}`, q, expanded);
        const combinedScore = ownFolderMatch.score > 0 ? folderMatch.score + 6 : Math.max(20, subMatch.score - 5);
        results.push({
          kind: "category",
          title: `${s.name} — ${f.name}`,
          subtitle: `${yrLabel} • ${f.files.length} files`,
          href: `/s/${s.slug}/${f.slug}`,
          subjectSlug: s.slug,
          subjectName: s.name,
          folderSlug: f.slug,
          folderName: f.name,
          yearSlug: subYear,
          score: combinedScore,
          reason: ownFolderMatch.score > 0 ? ownFolderMatch.reason : subMatch.reason,
        });
      }

      for (const fl of f.files) {
        if (kindFilter !== "all" && kindFilter !== "file") continue;
        const ownFileMatch = scoreMatch(`${fl.name} ${fl.description || ""}`, q, expanded);
        const fullMatch = scoreMatch(`${s.name} ${s.nameAr || ""} ${f.name} ${fl.name} ${fl.description || ""}`, q, expanded);
        if (ownFileMatch.score > 0 || (subMatch.score >= 55 && fullMatch.score >= 60)) {
          results.push({
            kind: "file",
            title: fl.name,
            subtitle: `${s.name} • ${f.name}`,
            href: `/api/go/${fl.id}`,
            external: true,
            subjectSlug: s.slug,
            subjectName: s.name,
            folderSlug: f.slug,
            folderName: f.name,
            yearSlug: subYear,
            score: ownFileMatch.score > 0 ? ownFileMatch.score + 12 : fullMatch.score - 10,
            reason: ownFileMatch.score > 0 ? ownFileMatch.reason : fullMatch.reason,
          });
        }
      }
    }
  }

  // Deduplicate by href while preserving highest score
  const byHref = new Map<string, AcademicSearchResult>();
  for (const r of results) {
    const prev = byHref.get(r.href);
    if (!prev || r.score > prev.score) byHref.set(r.href, r);
  }

  return Array.from(byHref.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
