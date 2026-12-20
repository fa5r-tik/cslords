import { NextResponse } from "next/server";
import { z } from "zod";
import { getLang } from "@/lib/lang";
import {
  addMessage,
  buildStudentOverview,
  createConversation,
  getConversation,
  listMessages,
  updateConversation,
} from "@/lib/assistant-store";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";
import { runAssistantTurn, summarizeConversationIfNeeded } from "@/lib/ai/gemini";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(4000),
  category: z.string().trim().min(1).max(60).optional(),
  activeLectureFileId: z.string().uuid().optional(),
  teachingMode: z.string().trim().max(40).optional(),
  stream: z.boolean().optional(),
});

// Simple per-student sliding window rate limit (18 reqs / 60s)
const rateBucket = new Map<string, number[]>();
function checkRateLimit(studentId: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (rateBucket.get(studentId) || []).filter((ts) => ts > windowStart);
  if (recent.length >= 18) return false;
  recent.push(now);
  rateBucket.set(studentId, recent);
  return true;
}

const TOOL_LABELS: Record<string, { ar: string; en: string }> = {
  searchAcademicContent: { ar: "بيدوّر في محتوى المنصة...", en: "Searching CS Lords materials..." },
  searchSubjectMaterials: { ar: "بيفتح ملفات المادة...", en: "Loading subject materials..." },
  getStudentProfile: { ar: "بيراجع ملفك الدراسي...", en: "Checking your study profile..." },
  getStudentProgress: { ar: "بيحسب تقدمك الحالي...", en: "Checking your learning progress..." },
  updateLearningProgress: { ar: "بيسجل تقدمك الجديد...", en: "Saving your learning progress..." },
  getStudyPlan: { ar: "بيفحص جدول المذاكرة...", en: "Reviewing your study planner..." },
  createStudyTask: { ar: "بيضيف المهمة للمخطط...", en: "Adding task to your planner..." },
  updateStudyTask: { ar: "بيعدّل المهمة...", en: "Updating study task..." },
  completeStudyTask: { ar: "بيعلّم المهمة كمكتملة...", en: "Completing study task..." },
  deleteStudyTask: { ar: "بيتحقق من حذف المهمة...", en: "Checking task deletion..." },
  saveStudyMemory: { ar: "بيحفظ المعلومة في ذاكرة المذاكرة...", en: "Saving study memory..." },
  getStudyMemories: { ar: "بيسترجع ذكرياتك الدراسية...", en: "Retrieving saved study memories..." },
  getUpcomingDeadlines: { ar: "بيراجع المواعيد القادمة...", en: "Checking upcoming deadlines..." },
  generateStudySchedule: { ar: "بيجهز جدول المذاكرة...", en: "Preparing study schedule..." },
  findLectureFile: { ar: "بيدوّر على ملف المحاضرة...", en: "Locating lecture file..." },
  loadAndInspectLecture: { ar: "بيقرأ ويحلل المحاضرة...", en: "Extracting lecture document..." },
  getLectureChunks: { ar: "بيستخرج الصفحات ذات الصلة...", en: "Retrieving relevant lecture pages..." },
  inspectLectureVisualPage: { ar: "بيفحص الرسم/الصفحة بصريًا...", en: "Inspecting lecture diagram visually..." },
  updateLectureProgress: { ar: "بيحدّث تقدمك في المحاضرة...", en: "Updating lecture progress..." },
};

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid message payload" }, { status: 400 });
  }

  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  if (!checkRateLimit(studentId)) {
    return attachStudentCookie(
      NextResponse.json({ error: "Too many messages. Please wait a few seconds." }, { status: 429 }),
      newCookieToken
    );
  }

  const langHint = getLang();
  let conv = parsed.data.conversationId
    ? await getConversation(studentId, parsed.data.conversationId)
    : null;

  if (parsed.data.conversationId && !conv) {
    return attachStudentCookie(
      NextResponse.json({ error: "Conversation not found" }, { status: 404 }),
      newCookieToken
    );
  }

  if (!conv) {
    const cleanTitle = parsed.data.message.replace(/\s+/g, " ").slice(0, 48);
    conv = await createConversation(studentId, cleanTitle || "New Conversation", parsed.data.category || "General Study");
    if (!conv) {
      return attachStudentCookie(
        NextResponse.json({ error: "Could not initialize conversation in database." }, { status: 500 }),
        newCookieToken
      );
    }
  }

  const history = await listMessages(studentId, conv.id, 30);
  const savedUserMsg = await addMessage(studentId, conv.id, "user", parsed.data.message);
  if (!savedUserMsg) {
    return attachStudentCookie(
      NextResponse.json({ error: "Could not persist user message." }, { status: 500 }),
      newCookieToken
    );
  }

  const useStream = parsed.data.stream !== false;
  if (!useStream) {
    const result = await runAssistantTurn({
      studentId,
      userMessage: parsed.data.message,
      history,
      conversationSummary: conv.summary || "",
      langHint,
      activeLectureFileId: parsed.data.activeLectureFileId,
      teachingMode: parsed.data.teachingMode,
    });
    const savedAssistantMsg = await addMessage(studentId, conv.id, "assistant", result.reply, {
      tools: result.toolRecords,
      degraded: !!result.degraded,
      errorCode: result.errorCode || null,
    });
    if (history.length >= 14) {
      const nextSummary = await summarizeConversationIfNeeded([...history, savedUserMsg]);
      if (nextSummary) await updateConversation(studentId, conv.id, { summary: nextSummary });
    }
    const overview = await buildStudentOverview(studentId);
    return attachStudentCookie(
      NextResponse.json({
        conversation: conv,
        userMessage: savedUserMsg,
        assistantMessage: savedAssistantMsg,
        tools: result.toolRecords,
        degraded: !!result.degraded,
        overview,
      }),
      newCookieToken
    );
  }

  const encoder = new TextEncoder();
  const convId = conv.id;
  const convTitle = conv.title;
  const convCategory = conv.category;
  const convSummary = conv.summary || "";

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        sendEvent("meta", {
          conversation: { id: convId, title: convTitle, category: convCategory },
          userMessage: savedUserMsg,
        });

        const result = await runAssistantTurn({
          studentId,
          userMessage: parsed.data.message,
          history,
          conversationSummary: convSummary,
          langHint,
          activeLectureFileId: parsed.data.activeLectureFileId,
          teachingMode: parsed.data.teachingMode,
          onStatus: (toolName) => {
            const label = TOOL_LABELS[toolName] || { ar: "جاري التنفيذ...", en: "Processing..." };
            sendEvent("status", { tool: toolName, text: langHint === "ar" ? label.ar : label.en });
          },
        });

        // Stream response in readable chunks for responsive UX
        const words = result.reply.split(/(\s+)/);
        const chunkSize = 8;
        for (let i = 0; i < words.length; i += chunkSize) {
          const piece = words.slice(i, i + chunkSize).join("");
          sendEvent("chunk", { text: piece });
          await new Promise((r) => setTimeout(r, 12));
        }

        const savedAssistantMsg = await addMessage(studentId, convId, "assistant", result.reply, {
          tools: result.toolRecords,
          degraded: !!result.degraded,
          errorCode: result.errorCode || null,
        });

        if (history.length >= 14) {
          const nextSummary = await summarizeConversationIfNeeded([...history, savedUserMsg]);
          if (nextSummary) await updateConversation(studentId, convId, { summary: nextSummary });
        }

        const overview = await buildStudentOverview(studentId);
        sendEvent("done", {
          assistantMessage: savedAssistantMsg,
          tools: result.toolRecords,
          degraded: !!result.degraded,
          overview,
        });
      } catch (err) {
        sendEvent("error", { message: err instanceof Error ? err.message : "Assistant error" });
      } finally {
        controller.close();
      }
    },
  });

  const res = new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
  return attachStudentCookie(res, newCookieToken);
}
