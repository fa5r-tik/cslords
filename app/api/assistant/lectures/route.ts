import { NextResponse } from "next/server";
import { z } from "zod";
import { getLang } from "@/lib/lang";
import { getGeminiConfig } from "@/lib/ai/gemini";
import { ensureLectureProcessed } from "@/lib/lectures/processor";
import {
  getAllChunksForFile,
  getAllPlatformLectures,
  getLectureDocument,
  getPlatformFileById,
  getStudentLectureProgress,
  listLectureDocuments,
  upsertStudentLectureProgress,
} from "@/lib/lectures/store";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("process"),
    fileId: z.string().uuid(),
    forceRefresh: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("progress"),
    fileId: z.string().uuid(),
    status: z
      .enum(["not_started", "in_progress", "explanation_completed", "revision_completed", "mastered"])
      .optional(),
    currentUnitNumber: z.coerce.number().int().min(1).max(500).optional(),
    addReviewedUnits: z.array(z.coerce.number().int().min(1).max(500)).max(50).optional(),
    quizScore: z.coerce.number().int().min(0).max(50).optional(),
    quizTotal: z.coerce.number().int().min(1).max(50).optional(),
    lastMode: z.string().max(40).optional(),
  }),
  z.object({
    action: z.literal("quiz"),
    fileId: z.string().uuid(),
    count: z.coerce.number().int().min(3).max(20).optional(),
  }),
  z.object({
    action: z.literal("flashcards"),
    fileId: z.string().uuid(),
    count: z.coerce.number().int().min(3).max(16).optional(),
  }),
]);

async function generateStructuredStudyItems(
  fileId: string,
  mode: "quiz" | "flashcards",
  count: number,
  lang: "ar" | "en"
) {
  const proc = await ensureLectureProcessed(fileId);
  if (!proc.ok) {
    return { ok: false as const, message: proc.message, originalUrl: proc.originalUrl };
  }

  const chunks = await getAllChunksForFile(fileId);
  if (!chunks.length) {
    return { ok: false as const, message: "No extracted content found in this lecture." };
  }

  const { apiKey, model, configured } = getGeminiConfig();
  if (!configured) {
    return { ok: false as const, message: "Gemini API key is not configured on the server." };
  }

  // Sample evenly up to ~12 chunks so large lectures stay fast & within token budget
  const maxChunks = 12;
  const step = Math.max(1, Math.floor(chunks.length / maxChunks));
  const selected = [];
  for (let i = 0; i < chunks.length && selected.length < maxChunks; i += step) {
    selected.push(chunks[i]);
  }
  const sourceText = selected
    .map((c) => `[${c.unit_label} — ${c.heading}]\n${c.content}`)
    .join("\n\n---\n\n");

  const prompt =
    mode === "quiz"
      ? `Based ONLY on the following CS Lords lecture excerpts, generate ${count} multiple-choice questions (MCQs) in ${
          lang === "ar" ? "clear Arabic with English technical terms" : "clear English"
        }.
Return STRICT valid JSON only (no markdown code fence), matching:
{
  "questions": [
    {
      "id": 1,
      "question": "...",
      "options": ["...", "...", "...", "..."],
      "correctIndex": 0,
      "explanation": "...",
      "sourceRef": "Page X"
    }
  ]
}
Never invent concepts not present in the lecture.\n\n${sourceText}`
      : `Based ONLY on the following CS Lords lecture excerpts, generate ${count} study flashcards (Question & Answer) in ${
          lang === "ar" ? "clear Arabic with English technical terms" : "clear English"
        }.
Return STRICT valid JSON only (no markdown code fence), matching:
{
  "cards": [
    {
      "id": 1,
      "front": "...",
      "back": "...",
      "sourceRef": "Page X"
    }
  ]
}\n\n${sourceText}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const keyProp = mode === "quiz" ? "questions" : "cards";

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 4096,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        return { ok: false as const, message: `AI service returned HTTP ${res.status}` };
      }
      const d = await res.json();
      const raw = (d.candidates?.[0]?.content?.parts || [])
        .map((p: { text?: string }) => p.text || "")
        .join("")
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(raw);
      const normalized = Array.isArray(parsed) ? { [keyProp]: parsed } : parsed;
      if (Array.isArray(normalized?.[keyProp]) && normalized[keyProp].length > 0) {
        return { ok: true as const, data: normalized, title: proc.meta.title };
      }
    } catch (err) {
      clearTimeout(timer);
      if (attempt === 1) {
        return { ok: false as const, message: err instanceof Error ? err.message : "Failed generating study items" };
      }
    }
  }
  return { ok: false as const, message: "Could not generate valid structured items from lecture." };
}

export async function GET(req: Request) {
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const { searchParams } = new URL(req.url);
  const fileId = searchParams.get("fileId");

  if (fileId) {
    if (!z.string().uuid().safeParse(fileId).success) {
      return attachStudentCookie(NextResponse.json({ error: "Invalid file ID" }, { status: 400 }), newCookieToken);
    }
    const [meta, doc, prog] = await Promise.all([
      getPlatformFileById(fileId),
      getLectureDocument(fileId),
      getStudentLectureProgress(studentId, fileId),
    ]);
    if (!meta) {
      return attachStudentCookie(NextResponse.json({ error: "Lecture not found" }, { status: 404 }), newCookieToken);
    }
    return attachStudentCookie(
      NextResponse.json({
        meta,
        document: doc,
        progress: prog[0] || {
          file_id: fileId,
          status: "not_started",
          current_unit_number: 1,
          reviewed_units: [],
        },
      }),
      newCookieToken
    );
  }

  const [catalog, docs, progressList] = await Promise.all([
    getAllPlatformLectures(),
    listLectureDocuments(),
    getStudentLectureProgress(studentId),
  ]);

  const docByFile = new Map(docs.map((d) => [d.file_id, d]));
  const progByFile = new Map(progressList.map((p) => [p.file_id, p]));

  const items = catalog.map((c) => {
    const doc = docByFile.get(c.fileId);
    const prog = progByFile.get(c.fileId);
    return {
      ...c,
      processingStatus: doc?.status || "pending",
      totalUnits: doc?.total_pages || 0,
      format: doc?.file_format || null,
      ocrUsed: doc?.ocr_used || false,
      outline: doc?.outline || [],
      errorMessage: doc?.error_message || "",
      progress: prog || {
        file_id: c.fileId,
        status: "not_started",
        current_unit_number: 1,
        reviewed_units: [],
        quiz_score: null,
        quiz_total: null,
      },
    };
  });

  return attachStudentCookie(NextResponse.json({ lectures: items }), newCookieToken);
}

export async function POST(req: Request) {
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid lecture action payload" }, { status: 400 });
  }

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const lang = getLang();

  if (parsed.data.action === "process") {
    const proc = await ensureLectureProcessed(parsed.data.fileId, { forceRefresh: parsed.data.forceRefresh });
    const prog = await getStudentLectureProgress(studentId, parsed.data.fileId);
    if (!proc.ok) {
      return attachStudentCookie(
        NextResponse.json(
          {
            ok: false,
            reason: proc.reason,
            message: proc.message,
            originalUrl: proc.originalUrl,
            platformHref: proc.platformHref,
            meta: proc.meta,
          },
          { status: proc.reason === "not_in_catalog" ? 404 : 200 }
        ),
        newCookieToken
      );
    }
    return attachStudentCookie(
      NextResponse.json({
        ok: true,
        cached: proc.cached,
        cacheInvalidated: proc.cacheInvalidated,
        meta: proc.meta,
        document: proc.document,
        progress: prog[0] || {
          file_id: parsed.data.fileId,
          status: "not_started",
          current_unit_number: 1,
          reviewed_units: [],
        },
      }),
      newCookieToken
    );
  }

  if (parsed.data.action === "progress") {
    const meta = await getPlatformFileById(parsed.data.fileId);
    if (!meta) {
      return attachStudentCookie(NextResponse.json({ error: "Lecture not found" }, { status: 404 }), newCookieToken);
    }
    const saved = await upsertStudentLectureProgress(studentId, {
      fileId: parsed.data.fileId,
      subjectSlug: meta.subjectSlug,
      status: parsed.data.status,
      currentUnitNumber: parsed.data.currentUnitNumber,
      addReviewedUnits: parsed.data.addReviewedUnits,
      quizScore: parsed.data.quizScore,
      quizTotal: parsed.data.quizTotal,
      lastMode: parsed.data.lastMode,
    });
    return attachStudentCookie(NextResponse.json({ ok: !!saved, progress: saved }), newCookieToken);
  }

  if (parsed.data.action === "quiz") {
    const res = await generateStructuredStudyItems(
      parsed.data.fileId,
      "quiz",
      parsed.data.count || 5,
      lang
    );
    return attachStudentCookie(NextResponse.json(res, { status: res.ok ? 200 : 400 }), newCookieToken);
  }

  if (parsed.data.action === "flashcards") {
    const res = await generateStructuredStudyItems(
      parsed.data.fileId,
      "flashcards",
      parsed.data.count || 6,
      lang
    );
    return attachStudentCookie(NextResponse.json(res, { status: res.ok ? 200 : 400 }), newCookieToken);
  }

  return attachStudentCookie(NextResponse.json({ error: "Unsupported action" }, { status: 400 }), newCookieToken);
}
