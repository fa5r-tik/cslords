import { getContent } from "@/lib/content";

export type AiConversation = {
  id: string;
  student_id: string;
  title: string;
  category: string;
  summary: string;
  created_at: string;
  updated_at: string;
};

export type AiMessage = {
  id: string;
  conversation_id: string;
  student_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  metadata: Record<string, unknown>;
  feedback?: "helpful" | "not_helpful" | null;
  created_at: string;
};

export type MemoryType = "goal" | "progress" | "difficulty" | "preference" | "commitment";
export type MemoryConfidence = "confirmed" | "inferred" | "temporary";

export type StudentAiMemory = {
  id: string;
  student_id: string;
  memory_type: MemoryType;
  content: string;
  confidence: MemoryConfidence;
  source: string;
  subject_slug?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type StudyTaskStatus = "pending" | "in_progress" | "completed" | "postponed";
export type StudyTaskPriority = "low" | "medium" | "high";

export type StudyTask = {
  id: string;
  student_id: string;
  subject_slug?: string | null;
  subject_name: string;
  title: string;
  description: string;
  task_type: string;
  priority: StudyTaskPriority;
  status: StudyTaskStatus;
  due_date?: string | null;
  scheduled_at?: string | null;
  duration_min: number;
  postpone_count: number;
  created_at: string;
  updated_at: string;
};

export type StudentLearningProgress = {
  id: string;
  student_id: string;
  subject_slug: string;
  completed_items: string[];
  notes: string;
  last_studied_at: string;
  updated_at: string;
};

function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

async function sbReq<T>(path: string, init?: RequestInit & { prefer?: string }): Promise<{ ok: boolean; data: T | null; status: number }> {
  const c = cfg();
  if (!c) return { ok: false, data: null, status: 500 };
  const headers: Record<string, string> = {
    apikey: c.key,
    Authorization: `Bearer ${c.key}`,
    "Content-Type": "application/json",
    ...(init?.prefer ? { Prefer: init.prefer } : {}),
  };
  const r = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    cache: "no-store",
  });
  if (!r.ok) return { ok: false, data: null, status: r.status };
  if (r.status === 204 || init?.method === "DELETE") return { ok: true, data: null, status: r.status };
  const text = await r.text();
  if (!text) return { ok: true, data: null, status: r.status };
  return { ok: true, data: JSON.parse(text) as T, status: r.status };
}

// --- Conversations ---

export async function listConversations(studentId: string, limit = 30, offset = 0): Promise<AiConversation[]> {
  const res = await sbReq<AiConversation[]>(
    `ai_conversations?student_id=eq.${encodeURIComponent(studentId)}&order=updated_at.desc&limit=${limit}&offset=${offset}`
  );
  return res.data || [];
}

export async function getConversation(studentId: string, conversationId: string): Promise<AiConversation | null> {
  const res = await sbReq<AiConversation[]>(
    `ai_conversations?id=eq.${encodeURIComponent(conversationId)}&student_id=eq.${encodeURIComponent(studentId)}&limit=1`
  );
  return res.data?.[0] || null;
}

export async function createConversation(
  studentId: string,
  title = "New Conversation",
  category = "General Study"
): Promise<AiConversation | null> {
  const res = await sbReq<AiConversation[]>("ai_conversations", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({ student_id: studentId, title: title.slice(0, 120), category }),
  });
  return res.data?.[0] || null;
}

export async function updateConversation(
  studentId: string,
  conversationId: string,
  patch: Partial<Pick<AiConversation, "title" | "category" | "summary">>
): Promise<AiConversation | null> {
  const res = await sbReq<AiConversation[]>(
    `ai_conversations?id=eq.${encodeURIComponent(conversationId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    }
  );
  return res.data?.[0] || null;
}

export async function deleteConversation(studentId: string, conversationId: string): Promise<boolean> {
  const res = await sbReq<unknown>(
    `ai_conversations?id=eq.${encodeURIComponent(conversationId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    { method: "DELETE" }
  );
  return res.ok;
}

// --- Messages ---

export async function listMessages(studentId: string, conversationId: string, limit = 50): Promise<AiMessage[]> {
  const res = await sbReq<AiMessage[]>(
    `ai_messages?conversation_id=eq.${encodeURIComponent(conversationId)}&student_id=eq.${encodeURIComponent(studentId)}&order=created_at.desc&limit=${limit}`
  );
  return (res.data || []).reverse();
}

export async function addMessage(
  studentId: string,
  conversationId: string,
  role: "user" | "assistant" | "system",
  content: string,
  metadata: Record<string, unknown> = {}
): Promise<AiMessage | null> {
  const res = await sbReq<AiMessage[]>("ai_messages", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      conversation_id: conversationId,
      student_id: studentId,
      role,
      content,
      metadata,
    }),
  });
  await updateConversation(studentId, conversationId, {});
  return res.data?.[0] || null;
}

export async function setMessageFeedback(
  studentId: string,
  messageId: string,
  feedback: "helpful" | "not_helpful" | null
): Promise<boolean> {
  const res = await sbReq<AiMessage[]>(
    `ai_messages?id=eq.${encodeURIComponent(messageId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    {
      method: "PATCH",
      prefer: "return=minimal",
      body: JSON.stringify({ feedback }),
    }
  );
  return res.ok;
}

export async function clearConversationMessages(studentId: string, conversationId: string): Promise<boolean> {
  const conv = await getConversation(studentId, conversationId);
  if (!conv) return false;
  const res = await sbReq<unknown>(
    `ai_messages?conversation_id=eq.${encodeURIComponent(conversationId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    { method: "DELETE" }
  );
  if (res.ok) await updateConversation(studentId, conversationId, { summary: "" });
  return res.ok;
}

// --- Memories ---

export async function listMemories(studentId: string, type?: MemoryType, limit = 60): Promise<StudentAiMemory[]> {
  const filter = type ? `&memory_type=eq.${encodeURIComponent(type)}` : "";
  const res = await sbReq<StudentAiMemory[]>(
    `student_ai_memories?student_id=eq.${encodeURIComponent(studentId)}&is_active=eq.true${filter}&order=updated_at.desc&limit=${limit}`
  );
  return res.data || [];
}

export async function saveMemory(
  studentId: string,
  input: {
    memory_type: MemoryType;
    content: string;
    confidence?: MemoryConfidence;
    source?: string;
    subject_slug?: string | null;
  }
): Promise<StudentAiMemory | null> {
  const existing = await listMemories(studentId, input.memory_type, 50);
  const normNew = input.content.trim().toLowerCase();
  const duplicate = existing.find((m) => m.content.trim().toLowerCase() === normNew);
  if (duplicate) return duplicate;

  const res = await sbReq<StudentAiMemory[]>("student_ai_memories", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      student_id: studentId,
      memory_type: input.memory_type,
      content: input.content.trim().slice(0, 600),
      confidence: input.confidence || "confirmed",
      source: input.source || "chat",
      subject_slug: input.subject_slug || null,
    }),
  });
  return res.data?.[0] || null;
}

export async function updateMemory(
  studentId: string,
  memoryId: string,
  patch: Partial<Pick<StudentAiMemory, "content" | "memory_type" | "confidence" | "subject_slug" | "is_active">>
): Promise<StudentAiMemory | null> {
  const res = await sbReq<StudentAiMemory[]>(
    `student_ai_memories?id=eq.${encodeURIComponent(memoryId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    }
  );
  return res.data?.[0] || null;
}

export async function deleteMemory(studentId: string, memoryId: string): Promise<boolean> {
  const res = await sbReq<unknown>(
    `student_ai_memories?id=eq.${encodeURIComponent(memoryId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    { method: "DELETE" }
  );
  return res.ok;
}

// --- Study Tasks ---

export async function listStudyTasks(studentId: string, limit = 200): Promise<StudyTask[]> {
  const res = await sbReq<StudyTask[]>(
    `study_tasks?student_id=eq.${encodeURIComponent(studentId)}&order=due_date.asc.nullslast,created_at.desc&limit=${limit}`
  );
  return res.data || [];
}

export async function createStudyTask(
  studentId: string,
  input: {
    title: string;
    subject_slug?: string | null;
    subject_name?: string;
    description?: string;
    task_type?: string;
    priority?: StudyTaskPriority;
    due_date?: string | null;
    scheduled_at?: string | null;
    duration_min?: number;
  }
): Promise<StudyTask | null> {
  const res = await sbReq<StudyTask[]>("study_tasks", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      student_id: studentId,
      title: input.title.trim().slice(0, 200),
      subject_slug: input.subject_slug || null,
      subject_name: (input.subject_name || "General").slice(0, 120),
      description: (input.description || "").slice(0, 1000),
      task_type: input.task_type || "Lecture",
      priority: input.priority || "medium",
      status: "pending",
      due_date: input.due_date || null,
      scheduled_at: input.scheduled_at || null,
      duration_min: Math.min(Math.max(Number(input.duration_min) || 45, 5), 600),
    }),
  });
  return res.data?.[0] || null;
}

export async function createStudyTasksBatch(
  studentId: string,
  items: Parameters<typeof createStudyTask>[1][]
): Promise<StudyTask[]> {
  if (!items.length) return [];
  const rows = items.slice(0, 20).map((input) => ({
    student_id: studentId,
    title: input.title.trim().slice(0, 200),
    subject_slug: input.subject_slug || null,
    subject_name: (input.subject_name || "General").slice(0, 120),
    description: (input.description || "").slice(0, 1000),
    task_type: input.task_type || "Lecture",
    priority: input.priority || "medium",
    status: "pending",
    due_date: input.due_date || null,
    scheduled_at: input.scheduled_at || null,
    duration_min: Math.min(Math.max(Number(input.duration_min) || 45, 5), 600),
  }));
  const res = await sbReq<StudyTask[]>("study_tasks", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify(rows),
  });
  return res.data || [];
}

export async function updateStudyTask(
  studentId: string,
  taskId: string,
  patch: Partial<
    Pick<
      StudyTask,
      "title" | "subject_slug" | "subject_name" | "description" | "task_type" | "priority" | "status" | "due_date" | "scheduled_at" | "duration_min" | "postpone_count"
    >
  >
): Promise<StudyTask | null> {
  const res = await sbReq<StudyTask[]>(
    `study_tasks?id=eq.${encodeURIComponent(taskId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    }
  );
  return res.data?.[0] || null;
}

export async function deleteStudyTask(studentId: string, taskId: string): Promise<boolean> {
  const res = await sbReq<unknown>(
    `study_tasks?id=eq.${encodeURIComponent(taskId)}&student_id=eq.${encodeURIComponent(studentId)}`,
    { method: "DELETE" }
  );
  return res.ok;
}

// --- Learning Progress ---

export async function listLearningProgress(studentId: string): Promise<StudentLearningProgress[]> {
  const res = await sbReq<StudentLearningProgress[]>(
    `student_learning_progress?student_id=eq.${encodeURIComponent(studentId)}&order=last_studied_at.desc&limit=50`
  );
  return res.data || [];
}

export async function upsertLearningProgress(
  studentId: string,
  subjectSlug: string,
  addItems: string[],
  notes?: string
): Promise<StudentLearningProgress | null> {
  const current = await sbReq<StudentLearningProgress[]>(
    `student_learning_progress?student_id=eq.${encodeURIComponent(studentId)}&subject_slug=eq.${encodeURIComponent(subjectSlug)}&limit=1`
  );
  const existing = current.data?.[0];
  const merged = Array.from(new Set([...(existing?.completed_items || []), ...addItems.map((x) => x.trim()).filter(Boolean)]));

  const res = await sbReq<StudentLearningProgress[]>("student_learning_progress?on_conflict=student_id,subject_slug", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: JSON.stringify([
      {
        student_id: studentId,
        subject_slug: subjectSlug,
        completed_items: merged,
        notes: notes !== undefined ? notes : existing?.notes || "",
        last_studied_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]),
  });
  return res.data?.[0] || null;
}

// --- Student Dashboard & Planner Intelligence ---

export async function buildStudentOverview(studentId: string) {
  const [tasks, memories, progress, content] = await Promise.all([
    listStudyTasks(studentId),
    listMemories(studentId),
    listLearningProgress(studentId),
    getContent(),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const completedTasks = tasks.filter((t) => t.status === "completed");
  const pendingTasks = tasks.filter((t) => t.status !== "completed");
  const overdueTasks = pendingTasks.filter((t) => t.due_date && t.due_date < today);
  const upcomingDeadlines = pendingTasks.filter((t) => t.due_date && t.due_date >= today).slice(0, 8);
  const postponedOften = pendingTasks.filter((t) => t.postpone_count >= 2);

  // Detect overloaded days (> 240 min or >= 4 tasks on same date)
  const loadByDay = new Map<string, { count: number; minutes: number }>();
  for (const t of pendingTasks) {
    if (!t.due_date) continue;
    const prev = loadByDay.get(t.due_date) || { count: 0, minutes: 0 };
    loadByDay.set(t.due_date, { count: prev.count + 1, minutes: prev.minutes + (t.duration_min || 45) });
  }
  const overloadedDays = Array.from(loadByDay.entries())
    .filter(([, v]) => v.count >= 4 || v.minutes > 240)
    .map(([date, v]) => ({ date, ...v }));

  // Build factual subject progress without inventing percentages
  const subjectProgress = progress.map((p) => {
    const sub = content.subjects.find((s) => s.slug === p.subject_slug);
    const totalFiles = sub ? sub.folders.reduce((sum, f) => sum + f.files.length, 0) : null;
    const completedCount = p.completed_items.length;
    return {
      subjectSlug: p.subject_slug,
      subjectName: sub?.name || p.subject_slug,
      subjectNameAr: sub?.nameAr || null,
      completedItems: p.completed_items,
      completedCount,
      totalPlatformFiles: totalFiles,
      progressPct: totalFiles && totalFiles > 0 ? Math.min(100, Math.round((completedCount / totalFiles) * 100)) : null,
      lastStudiedAt: p.last_studied_at,
    };
  });

  // Grounded recommendations only from real stored records
  const recommendations: { ar: string; en: string; kind: "warning" | "info" | "success" }[] = [];
  if (overdueTasks.length > 0) {
    recommendations.push({
      ar: `عندك ${overdueTasks.length} مهمة متأخرة عن موعدها — خلينا نعيد جدولتها بشكل واقعي.`,
      en: `You have ${overdueTasks.length} overdue task(s) — let's reschedule them realistically.`,
      kind: "warning",
    });
  }
  if (overloadedDays.length > 0) {
    recommendations.push({
      ar: `يوم ${overloadedDays[0].date} مضغوط بـ ${overloadedDays[0].count} مهام (${overloadedDays[0].minutes} دقيقة). يفضل توزيع الحمل.`,
      en: `${overloadedDays[0].date} looks overloaded with ${overloadedDays[0].count} tasks (${overloadedDays[0].minutes}m). Consider spreading them out.`,
      kind: "warning",
    });
  }
  if (postponedOften.length > 0) {
    recommendations.push({
      ar: `مهمة "${postponedOften[0].title}" اتأجلت أكتر من مرة — تقدر تقسمها لجلسة 20 دقيقة بسيطة.`,
      en: `"${postponedOften[0].title}" was postponed multiple times — try breaking it into a 20-min starter session.`,
      kind: "info",
    });
  }
  for (const sp of subjectProgress) {
    const daysSince = (Date.now() - new Date(sp.lastStudiedAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSince >= 7) {
      recommendations.push({
        ar: `لم تراجع مادة ${sp.subjectName} منذ أكثر من ${Math.floor(daysSince)} أيام.`,
        en: `You have not revised ${sp.subjectName} in ${Math.floor(daysSince)} days.`,
        kind: "info",
      });
    }
  }
  if (tasks.length > 0 && pendingTasks.length === 0) {
    recommendations.push({
      ar: "أنجزت كل مهام المذاكرة الحالية! عمل رائع.",
      en: "You completed all your planned study tasks! Great job.",
      kind: "success",
    });
  }

  return {
    goals: memories.filter((m) => m.memory_type === "goal"),
    difficulties: memories.filter((m) => m.memory_type === "difficulty"),
    preferences: memories.filter((m) => m.memory_type === "preference"),
    commitments: memories.filter((m) => m.memory_type === "commitment"),
    confirmedProgressMemories: memories.filter((m) => m.memory_type === "progress"),
    taskStats: {
      total: tasks.length,
      completed: completedTasks.length,
      pending: pendingTasks.length,
      overdue: overdueTasks.length,
    },
    upcomingDeadlines,
    overloadedDays,
    subjectProgress,
    recommendations,
    activeSubjectsCount: subjectProgress.length,
  };
}
