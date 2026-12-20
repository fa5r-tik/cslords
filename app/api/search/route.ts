import { NextResponse } from "next/server";
import { searchAcademicContent } from "@/lib/academic-search";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const kindFilter = searchParams.get("kind") || "all";
  if (!q || q.length < 2) return NextResponse.json({ results: [] });

  const results = await searchAcademicContent(q, { kind: kindFilter, limit: 25 });
  return NextResponse.json({
    results: results.map((r) => ({
      kind: r.kind,
      title: r.title,
      subtitle: r.subtitle,
      href: r.href,
      ...(r.external ? { external: true } : {}),
    })),
  });
}
