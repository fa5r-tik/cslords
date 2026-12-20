import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteMemory, listMemories, saveMemory, updateMemory } from "@/lib/assistant-store";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  memoryType: z.enum(["goal", "progress", "difficulty", "preference", "commitment"]),
  content: z.string().trim().min(2).max(500),
  confidence: z.enum(["confirmed", "inferred", "temporary"]).optional(),
  subjectSlug: z.string().max(120).optional().nullable(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  content: z.string().trim().min(2).max(500).optional(),
  memoryType: z.enum(["goal", "progress", "difficulty", "preference", "commitment"]).optional(),
  confidence: z.enum(["confirmed", "inferred", "temporary"]).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: Request) {
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const { searchParams } = new URL(req.url);
  const typeParam = searchParams.get("type");
  const validType = z.enum(["goal", "progress", "difficulty", "preference", "commitment"]).safeParse(typeParam);

  const memories = await listMemories(studentId, validType.success ? validType.data : undefined);
  return attachStudentCookie(NextResponse.json({ memories }), newCookieToken);
}

export async function POST(req: Request) {
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid memory input" }, { status: 400 });

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const memory = await saveMemory(studentId, {
    memory_type: parsed.data.memoryType,
    content: parsed.data.content,
    confidence: parsed.data.confidence || "confirmed",
    source: "manual",
    subject_slug: parsed.data.subjectSlug || null,
  });
  if (!memory) {
    return attachStudentCookie(NextResponse.json({ error: "Failed to save memory" }, { status: 500 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ memory }), newCookieToken);
}

export async function PATCH(req: Request) {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid memory update" }, { status: 400 });

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const memory = await updateMemory(studentId, parsed.data.id, {
    ...(parsed.data.content !== undefined ? { content: parsed.data.content } : {}),
    ...(parsed.data.memoryType !== undefined ? { memory_type: parsed.data.memoryType } : {}),
    ...(parsed.data.confidence !== undefined ? { confidence: parsed.data.confidence } : {}),
    ...(parsed.data.isActive !== undefined ? { is_active: parsed.data.isActive } : {}),
  });
  if (!memory) {
    return attachStudentCookie(NextResponse.json({ error: "Memory not found" }, { status: 404 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ memory }), newCookieToken);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const clearAll = searchParams.get("all") === "1";

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  if (clearAll) {
    const existing = await listMemories(studentId, undefined, 200);
    await Promise.all(existing.map((m) => deleteMemory(studentId, m.id)));
    return attachStudentCookie(NextResponse.json({ ok: true }), newCookieToken);
  }

  if (!id || !z.string().uuid().safeParse(id).success) {
    return attachStudentCookie(NextResponse.json({ error: "Invalid memory ID" }, { status: 400 }), newCookieToken);
  }
  const ok = await deleteMemory(studentId, id);
  return attachStudentCookie(NextResponse.json({ ok }, { status: ok ? 200 : 404 }), newCookieToken);
}
