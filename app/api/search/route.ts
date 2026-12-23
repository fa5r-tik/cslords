import { NextResponse } from "next/server";
import { getContent, getYears } from "@/lib/content";
import { EXAMS } from "@/lib/exams";
import { SUBJECT_GUIDES } from "@/lib/guides";

export const dynamic = "force-dynamic";

type SearchResult = {
  kind: "year" | "subject" | "category" | "file" | "exam";
  title: string;
  subtitle: string;
  href: string;
  external?: boolean;
};

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = norm((searchParams.get("q") || "").trim());
  const kindFilter = searchParams.get("kind") || "all";
  if (!q || q.length < 2) return NextResponse.json({ results: [] });

  const content = await getContent();
  const years = getYears(content);
  const results: SearchResult[] = [];

  if (kindFilter === "all" || kindFilter === "exam") {
    for (const ex of EXAMS) {
      if (norm(ex.title).includes(q) || norm(ex.subject).includes(q) || norm(ex.year).includes(q)) {
        results.push({ kind: "exam", title: ex.subject, subtitle: `${ex.year} • ${ex.models.length} Models`, href: `/exams/${ex.slug}` });
      }
    }
  }

  if (kindFilter === "all" || kindFilter === "file") {
    for (const g of SUBJECT_GUIDES) {
      if (
        norm(g.title).includes(q) ||
        norm(g.titleAr).includes(q) ||
        norm(g.description).includes(q) ||
        norm(g.descriptionAr).includes(q) ||
        norm(g.subjectSlug).includes(q) ||
        norm("شرح").includes(q)
      ) {
        results.push({
          kind: "file",
          title: g.titleAr,
          subtitle: `${g.subjectSlug.toUpperCase()} • ${g.badgeAr || "Guide"}`,
          href: g.href,
        });
      }
    }
  }

  for (const y of years) {
    if (kindFilter !== "all" && kindFilter !== "year") break;
    if (norm(y.name).includes(q) || norm(y.nameAr || "").includes(q)) {
      results.push({ kind: "year", title: y.nameAr || y.name, subtitle: "Academic Year", href: `/y/${y.slug}` });
    }
  }

  for (const s of content.subjects) {
    if (results.length >= 25) break;
    const yr = years.find((y) => y.slug === (s.year || "year-1"));
    const yrLabel = yr?.nameAr || yr?.name || s.year || "";
    if ((kindFilter === "all" || kindFilter === "subject") && (norm(s.name).includes(q) || norm(s.nameAr || "").includes(q))) {
      results.push({ kind: "subject", title: s.name, subtitle: yrLabel, href: `/s/${s.slug}` });
    }
    for (const f of s.folders) {
      if (results.length >= 25) break;
      if ((kindFilter === "all" || kindFilter === "category") && norm(f.name).includes(q)) {
        results.push({ kind: "category", title: f.name, subtitle: `${yrLabel} • ${s.name}`, href: `/s/${s.slug}/${f.slug}` });
      }
      for (const fl of f.files) {
        if (results.length >= 25) break;
        if ((kindFilter === "all" || kindFilter === "file") && (norm(fl.name).includes(q) || norm(fl.description || "").includes(q))) {
          results.push({
            kind: "file",
            title: fl.name,
            subtitle: `${s.name} • ${f.name}`,
            href: `/api/go/${fl.id}`,
            external: true,
          });
        }
      }
    }
  }

  return NextResponse.json({ results: results.slice(0, 25) });
}
