import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearConversationMessages,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  listMessages,
  setMessageFeedback,
  updateConversation,
} from "@/lib/assistant-store";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
});

const patchSchema = z.union([
  z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(120).optional(),
    category: z.string().trim().min(1).max(60).optional(),
  }),
  z.object({
    messageId: z.string().uuid(),
    feedback: z.enum(["helpful", "not_helpful"]).nullable(),
  }),
]);

export async function GET(req: Request) {
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (id) {
    if (!z.string().uuid().safeParse(id).success) {
      return attachStudentCookie(NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 }), newCookieToken);
    }
    const conv = await getConversation(studentId, id);
    if (!conv) {
      return attachStudentCookie(NextResponse.json({ error: "Conversation not found" }, { status: 404 }), newCookieToken);
    }
    const messages = await listMessages(studentId, id, 60);
    return attachStudentCookie(NextResponse.json({ conversation: conv, messages }), newCookieToken);
  }

  const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 25, 1), 50);
  const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);
  const conversations = await listConversations(studentId, limit, offset);
  return attachStudentCookie(NextResponse.json({ conversations }), newCookieToken);
}

export async function POST(req: Request) {
  const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const conversation = await createConversation(
    studentId,
    parsed.data.title || "New Conversation",
    parsed.data.category || "General Study"
  );
  if (!conversation) {
    return attachStudentCookie(NextResponse.json({ error: "Failed to create conversation" }, { status: 500 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ conversation }), newCookieToken);
}

export async function PATCH(req: Request) {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();

  if ("messageId" in parsed.data) {
    const ok = await setMessageFeedback(studentId, parsed.data.messageId, parsed.data.feedback);
    return attachStudentCookie(NextResponse.json({ ok }, { status: ok ? 200 : 404 }), newCookieToken);
  }

  const updated = await updateConversation(studentId, parsed.data.id, {
    ...(parsed.data.title ? { title: parsed.data.title } : {}),
    ...(parsed.data.category ? { category: parsed.data.category } : {}),
  });
  if (!updated) {
    return attachStudentCookie(NextResponse.json({ error: "Conversation not found" }, { status: 404 }), newCookieToken);
  }
  return attachStudentCookie(NextResponse.json({ conversation: updated }), newCookieToken);
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const clearOnly = searchParams.get("clearOnly") === "1";

  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const ok = clearOnly
    ? await clearConversationMessages(studentId, id)
    : await deleteConversation(studentId, id);

  return attachStudentCookie(NextResponse.json({ ok }, { status: ok ? 200 : 404 }), newCookieToken);
}
