import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createStudyTask,
  createStudyTasksBatch,
  deleteStudyTask,
  listStudyTasks,
  updateStudyTask,
} from "@/lib/assistant-store";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subjectName: z.string().max(120).optional(),
  subjectSlug: z.string().max(120).optional().nullable(),
  taskType: z.string().max(60).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
  durationMin: z.coerce.number().int().min(5).max(600).optional(),
  description: z.string().max(1000).optional(),
});

const importSchema = z.object({
  action: z.literal("import"),
  tasks: z.array(
    z.object({
      title: z.string().trim().min(1).max(200),
      subject: z.string().max(120).optional(),
      subjectSlug: z.string().max(120).optional(),
      type: z.string().max(60).optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
      dueDate: z.string().optional(),
      durationMin: z.coerce.number().int().min(5).max(600).optional(),
      done: z.boolean().optional(),
    })
  ).max(100),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  status: z.enum(["pending", "in_progress", "completed", "postponed"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional().nullable(),
  durationMin: z.coerce.number().int().min(5).max(600).optional(),
});

export async function GET() {
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const tasks = await listStudyTasks(studentId);
  return attachStudentCookie(NextResponse.json({ tasks }), newCookieToken);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();

  const imp = importSchema.safeParse(body);
  if (imp.success) {
    const existing = await listStudyTasks(studentId);
    const existingTitles = new Set(existing.map((t) => `${t.title.toLowerCase()}|${t.due_date || ""}`));
    const fresh = imp.data.tasks.filter(
      (t) => !existingTitles.has(`${t.title.trim().toLowerCase()}|${t.dueDate || ""}`)
    );
    const created = await createStudyTasksBatch(
      studentId,
      fresh.map((t) => ({
        title: t.title,
        subject_name: t.subject || "General",
        subject_slug: t.subjectSlug || null,
        task_type: t.type || "Lecture",
        priority: t.priority || "medium",
        due_date: /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate || "") ? t.dueDate : null,
        duration_min: t.durationMin || 45,
      }))
    );
    // Mark completed ones if imported as done
    for (let i = 0; i < created.length; i++) {
      if (fresh[i]?.done) {
        await updateStudyTask(studentId, created[i].id, { status: "completed" });
      }
    }
    const all = await listStudyTasks(studentId);
    return attachStudentCookie(NextResponse.json({ tasks: all, imported: created.length }), newCookieToken);
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return attachStudentCookie(NextResponse.json({ error: "Invalid task input" }, { status: 400 }), newCookieToken);
  }

  const task = await createStudyTask(studentId, {
    title: parsed.data.title,
    subject_name: parsed.data.subjectName || "General",
    subject_slug: parsed.data.subjectSlug || null,
    task_type: parsed.data.taskType || "Lecture",
    priority: parsed.data.priority || "medium",
    due_date: parsed.data.dueDate || null,
    duration_min: parsed.data.durationMin || 45,
    description: parsed.data.description || "",
  });

  if (!task) {
    return attachStudentCookie(NextResponse.json({ error: "Failed to save study task" }, { status: 500 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ task }), newCookieToken);
}

export async function PATCH(req: Request) {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid update" }, { status: 400 });

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const task = await updateStudyTask(studentId, parsed.data.id, {
    ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
    ...(parsed.data.priority !== undefined ? { priority: parsed.data.priority } : {}),
    ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    ...(parsed.data.dueDate !== undefined ? { due_date: parsed.data.dueDate || null } : {}),
    ...(parsed.data.durationMin !== undefined ? { duration_min: parsed.data.durationMin } : {}),
  });

  if (!task) {
    return attachStudentCookie(NextResponse.json({ error: "Task not found" }, { status: 404 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ task }), newCookieToken);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
  }
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const ok = await deleteStudyTask(studentId, id);
  return attachStudentCookie(NextResponse.json({ ok }, { status: ok ? 200 : 404 }), newCookieToken);
}
