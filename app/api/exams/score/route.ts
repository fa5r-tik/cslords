import { NextResponse } from "next/server";
import { z } from "zod";

const postSchema = z.object({
  examSlug: z.string().min(1).max(100),
  modelId: z.string().min(1).max(50),
  studentName: z.string().trim().min(2).max(100),
  score: z.number().int().min(0).max(100),
  total: z.number().int().min(1).max(100),
});

const sbHdr = (prefer?: string): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const exam = searchParams.get("exam") || "";
  const model = searchParams.get("model") || "";
  if (!exam || !model || !process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
    return NextResponse.json({ scores: [] });
  }
  const r = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/exam_scores?exam_slug=eq.${encodeURIComponent(exam)}&model_id=eq.${encodeURIComponent(model)}&order=score.desc,created_at.asc&limit=50`,
    { headers: sbHdr(), cache: "no-store" }
  );
  if (!r.ok) return NextResponse.json({ scores: [] });
  return NextResponse.json({ scores: await r.json() });
}

export async function POST(req: Request) {
  const b = postSchema.safeParse(await req.json().catch(() => null));
  if (!b.success || b.data.score > b.data.total) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/exam_scores`, {
    method: "POST",
    headers: sbHdr("return=representation"),
    body: JSON.stringify({
      exam_slug: b.data.examSlug,
      model_id: b.data.modelId,
      student_name: b.data.studentName,
      score: b.data.score,
      total: b.data.total,
    }),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to save score" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
