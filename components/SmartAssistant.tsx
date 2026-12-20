"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { AiConversation, AiMessage, MemoryConfidence, MemoryType, StudentAiMemory, StudyTask } from "@/lib/assistant-store";
import MarkdownRenderer from "./MarkdownRenderer";
import LectureTutorPanel, { type CatalogLectureItem } from "./LectureTutorPanel";

type OverviewData = {
  goals: StudentAiMemory[];
  difficulties: StudentAiMemory[];
  preferences: StudentAiMemory[];
  commitments: StudentAiMemory[];
  confirmedProgressMemories: StudentAiMemory[];
  taskStats: { total: number; completed: number; pending: number; overdue: number };
  upcomingDeadlines: StudyTask[];
  overloadedDays: { date: string; count: number; minutes: number }[];
  subjectProgress: {
    subjectSlug: string;
    subjectName: string;
    subjectNameAr: string | null;
    completedItems: string[];
    completedCount: number;
    totalPlatformFiles: number | null;
    progressPct: number | null;
    lastStudiedAt: string;
  }[];
  recommendations: { ar: string; en: string; kind: "warning" | "info" | "success" }[];
  activeSubjectsCount: number;
};

type PanelTab = "chat" | "lectures" | "memories" | "planner" | "progress";

const CATEGORIES = ["General Study", "Data Structures", "Mathematics", "Exam Preparation", "Study Planning"];

const SUGGESTED_PROMPTS = [
  { ar: "ساعدني أنظم مذاكرتي.", en: "Help me organize my study plan." },
  { ar: "مش فاهم Data Structures.", en: "I don't understand Data Structures." },
  { ar: "اعملي خطة للامتحان.", en: "Create an exam revision plan for me." },
  { ar: "وريني أنا وصلت لفين.", en: "Show me my current study progress." },
  { ar: "دورلي على محاضرة الـ Linked List.", en: "Find the Linked List lecture for me." },
];

const MEMORY_LABELS: Record<MemoryType, { ar: string; en: string; badge: string }> = {
  goal: { ar: "أهداف دراسية", en: "Academic Goals", badge: "🎯" },
  progress: { ar: "تقدم مؤكد", en: "Progress", badge: "✅" },
  difficulty: { ar: "صعوبات", en: "Difficulties", badge: "🧩" },
  preference: { ar: "تفضيلات المذاكرة", en: "Study Preferences", badge: "⚙️" },
  commitment: { ar: "التزامات ومواعيد", en: "Commitments", badge: "📅" },
};

const CONFIDENCE_LABELS: Record<MemoryConfidence, { ar: string; en: string; cls: string }> = {
  confirmed: { ar: "مؤكد", en: "Confirmed", cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300" },
  inferred: { ar: "مستنتج", en: "Inferred", cls: "border-[#1E6EFF]/40 bg-[#1E6EFF]/15 text-[#3985FF]" },
  temporary: { ar: "مؤقت", en: "Temporary", cls: "border-amber-500/40 bg-amber-500/15 text-amber-300" },
};

export default function SmartAssistant({ lang, subjects }: { lang: Lang; subjects: { slug: string; name: string }[] }) {
  const isAr = lang === "ar";
  const [tab, setTab] = useState<PanelTab>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [category, setCategory] = useState<string>("General Study");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [statusText, setStatusText] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [lastFailedPrompt, setLastFailedPrompt] = useState("");

  const [memories, setMemories] = useState<StudentAiMemory[]>([]);
  const [memType, setMemType] = useState<MemoryType>("goal");
  const [memContent, setMemContent] = useState("");
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editingMemText, setEditingMemText] = useState("");

  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskDur, setTaskDur] = useState("45");

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeLecture, setActiveLecture] = useState<CatalogLectureItem | null>(null);
  const [teachingMode, setTeachingMode] = useState<string>("simple");

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamText, statusText]);

  async function loadInitial() {
    try {
      const [cRes, mRes, tRes, dRes] = await Promise.all([
        fetch("/api/assistant/conversations?limit=30", { cache: "no-store" }),
        fetch("/api/assistant/memories", { cache: "no-store" }),
        fetch("/api/planner", { cache: "no-store" }),
        fetch("/api/assistant/dashboard", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cd = await cRes.json();
        setConversations(cd.conversations || []);
      }
      if (mRes.ok) {
        const md = await mRes.json();
        setMemories(md.memories || []);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTasks(td.tasks || []);
      }
      if (dRes.ok) {
        const dd = await dRes.json();
        setOverview(dd.overview || null);
        setAiAvailable(dd.aiAvailable !== false);
      }
    } catch {
      // ignore initial load error
    }
  }

  async function openConversation(id: string) {
    setTab("chat");
    setSidebarOpen(false);
    setActiveConvId(id);
    setErrorBanner("");
    try {
      const r = await fetch(`/api/assistant/conversations?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        setMessages(d.messages || []);
        if (d.conversation?.category) setCategory(d.conversation.category);
      }
    } catch {
      setErrorBanner(isAr ? "تعذر تحميل المحادثة." : "Failed to load conversation.");
    }
  }

  function startNewChat() {
    setTab("chat");
    setSidebarOpen(false);
    setActiveConvId(null);
    setMessages([]);
    setStreamText("");
    setStatusText("");
    setErrorBanner("");
  }

  async function handleRename(id: string) {
    if (!renameVal.trim()) return;
    const r = await fetch("/api/assistant/conversations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, title: renameVal.trim() }),
    });
    if (r.ok) {
      const d = await r.json();
      setConversations((prev) => prev.map((c) => (c.id === id ? d.conversation : c)));
    }
    setRenamingId(null);
  }

  async function handleDeleteConv(id: string) {
    const r = await fetch(`/api/assistant/conversations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) startNewChat();
    }
  }

  async function handleClearChat() {
    if (!activeConvId) return;
    const r = await fetch(`/api/assistant/conversations?id=${encodeURIComponent(activeConvId)}&clearOnly=1`, {
      method: "DELETE",
    });
    if (r.ok) setMessages([]);
  }

  async function sendMessage(textOverride?: string, lectureOverride?: CatalogLectureItem | null) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    const targetLecture = lectureOverride !== undefined ? lectureOverride : activeLecture;

    setTab("chat");
    setSending(true);
    setErrorBanner("");
    setLastFailedPrompt("");
    setStreamText("");
    setStatusText(isAr ? "جاري التفكير..." : "Thinking...");
    if (!textOverride) setInput("");

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: AiMessage = {
      id: tempId,
      conversation_id: activeConvId || "",
      student_id: "",
      role: "user",
      content: text,
      metadata: {},
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(activeConvId ? { conversationId: activeConvId } : {}),
          message: text,
          category,
          ...(targetLecture ? { activeLectureFileId: targetLecture.fileId } : {}),
          teachingMode,
          stream: true,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const d = await res.json();
        if (d.conversation?.id) setActiveConvId(d.conversation.id);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempId),
          d.userMessage,
          d.assistantMessage,
        ]);
        if (d.overview) setOverview(d.overview);
        refreshSideLists();
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Empty stream");

      const decoder = new TextDecoder();
      let buffer = "";
      let activeEvent = "";
      let accumulated = "";
      let resolvedConvId = activeConvId;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (line.startsWith("event:")) {
            activeEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const payload = JSON.parse(line.slice(5).trim());
            if (activeEvent === "meta") {
              if (payload.conversation?.id) {
                resolvedConvId = payload.conversation.id;
                setActiveConvId(payload.conversation.id);
              }
              if (payload.userMessage) {
                setMessages((prev) => prev.map((m) => (m.id === tempId ? payload.userMessage : m)));
              }
            } else if (activeEvent === "status") {
              setStatusText(payload.text || "");
            } else if (activeEvent === "chunk") {
              setStatusText("");
              accumulated += payload.text || "";
              setStreamText(accumulated);
            } else if (activeEvent === "done") {
              setStreamText("");
              setStatusText("");
              if (payload.assistantMessage) {
                setMessages((prev) => [...prev, payload.assistantMessage]);
              }
              if (payload.overview) setOverview(payload.overview);
              if (resolvedConvId) refreshSideLists();
            } else if (activeEvent === "error") {
              throw new Error(payload.message || "Streaming error");
            }
          }
        }
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : isAr
            ? "حصلت مشكلة في الإرسال. تقدر تجرب تاني."
            : "Failed to send message. You can retry below."
      );
      setLastFailedPrompt(text);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setSending(false);
      setStatusText("");
      setStreamText("");
    }
  }

  async function refreshSideLists() {
    try {
      const [cRes, mRes, tRes] = await Promise.all([
        fetch("/api/assistant/conversations?limit=30", { cache: "no-store" }),
        fetch("/api/assistant/memories", { cache: "no-store" }),
        fetch("/api/planner", { cache: "no-store" }),
      ]);
      if (cRes.ok) setConversations((await cRes.json()).conversations || []);
      if (mRes.ok) setMemories((await mRes.json()).memories || []);
      if (tRes.ok) setTasks((await tRes.json()).tasks || []);
    } catch {
      // ignore
    }
  }

  async function handleFeedback(messageId: string, feedback: "helpful" | "not_helpful") {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback } : m)));
    await fetch("/api/assistant/conversations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, feedback }),
    }).catch(() => {});
  }

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  }

  // --- Memory Controls ---
  async function addManualMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!memContent.trim()) return;
    const r = await fetch("/api/assistant/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memoryType: memType, content: memContent.trim(), confidence: "confirmed" }),
    });
    if (r.ok) {
      setMemContent("");
      refreshSideLists();
      const dRes = await fetch("/api/assistant/dashboard", { cache: "no-store" });
      if (dRes.ok) setOverview((await dRes.json()).overview || null);
    }
  }

  async function saveMemoryEdit(id: string) {
    if (!editingMemText.trim()) return;
    const r = await fetch("/api/assistant/memories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, content: editingMemText.trim(), confidence: "confirmed" }),
    });
    if (r.ok) {
      const d = await r.json();
      setMemories((prev) => prev.map((m) => (m.id === id ? d.memory : m)));
      setEditingMemId(null);
    }
  }

  async function removeMemory(id: string) {
    const r = await fetch(`/api/assistant/memories?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) setMemories((prev) => prev.filter((m) => m.id !== id));
  }

  // --- Planner Controls ---
  async function addPlannerTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const sub = subjects.find((s) => s.slug === taskSubject);
    const r = await fetch("/api/planner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: taskTitle.trim(),
        subjectSlug: sub?.slug || null,
        subjectName: sub?.name || "General",
        dueDate: taskDue,
        durationMin: Number(taskDur) || 45,
      }),
    });
    if (r.ok) {
      setTaskTitle("");
      setTaskDue("");
      refreshSideLists();
    }
  }

  async function togglePlannerTask(t: StudyTask) {
    const nextStatus = t.status === "completed" ? "pending" : "completed";
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, status: nextStatus } : x)));
    await fetch("/api/planner", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, status: nextStatus }),
    });
  }

  async function deletePlannerTask(id: string) {
    setTasks((prev) => prev.filter((x) => x.id !== id));
    await fetch(`/api/planner?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  return (
    <div className="mb-20 flex flex-col gap-4 sm:mb-6">
      {/* Top Mobile / Header Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle assistant sidebar"
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white hover:bg-white/10 lg:hidden"
          >
            ☰
          </button>
          <div>
            <h1 className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
              <span>🤖</span>
              <span>{isAr ? "المساعد الدراسي الذكي" : "Smart Study Assistant"}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  aiAvailable ? "bg-emerald-500/15 text-emerald-300" : "bg-[#FF2828]/15 text-[#FF2828]"
                }`}
              >
                {aiAvailable ? (isAr ? "متصل" : "Ready") : isAr ? "وضع الاحتياط" : "Offline"}
              </span>
            </h1>
            <p className="text-[11px] text-zinc-400">
              {isAr ? "شريكك الذكي للمذاكرة، المخطط الدراسي، والبحث في CS Lords" : "Your personal CS Lords study partner, planner, and academic search"}
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ["chat", isAr ? "المحادثة" : "Chat", "💬"],
              ["lectures", isAr ? "المحاضرات" : "Lectures", "🎓"],
              ["memories", isAr ? "الذاكرة" : "Memories", "🧠"],
              ["planner", isAr ? "المخطط" : "Planner", "📅"],
              ["progress", isAr ? "تقدمي" : "Progress", "📊"],
            ] as const
          ).map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                if (key === "progress") loadInitial();
              }}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                tab === key ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid gap-4 lg:grid-cols-[260px_1fr] xl:grid-cols-[260px_1fr_270px]">
        {/* Sidebar (Desktop always visible, Mobile drawer) */}
        <aside
          className={`${
            sidebarOpen ? "flex" : "hidden"
          } glass-panel flex-col gap-3 p-4 lg:flex lg:h-[72vh] lg:overflow-y-auto`}
        >
          <button
            type="button"
            onClick={startNewChat}
            className="w-full rounded-xl bg-[#1E6EFF] py-2.5 text-xs font-bold text-white transition hover:bg-[#3985FF]"
          >
            + {isAr ? "محادثة جديدة" : "New Chat"}
          </button>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
              {isAr ? "تصنيف المحادثة" : "Category"}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#05070B]/80 px-2.5 py-2 text-xs text-white focus:border-[#1E6EFF] focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {isAr ? "المحادثات السابقة" : "Recent Chats"} ({conversations.length})
            </div>
            {!conversations.length ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                {isAr ? "لا توجد محادثات محفوظة بعد." : "No saved chats yet."}
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {conversations.map((c) => (
                  <li
                    key={c.id}
                    className={`group rounded-xl border px-2.5 py-2 text-xs transition ${
                      activeConvId === c.id
                        ? "border-[#1E6EFF]/60 bg-[#1E6EFF]/15 text-white"
                        : "border-white/5 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
                    }`}
                  >
                    {renamingId === c.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleRename(c.id);
                        }}
                        className="flex gap-1"
                      >
                        <input
                          value={renameVal}
                          onChange={(e) => setRenameVal(e.target.value)}
                          autoFocus
                          className="min-w-0 flex-1 rounded bg-black/50 px-1.5 py-1 text-xs text-white outline-none"
                        />
                        <button type="submit" className="text-emerald-400">
                          ✓
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => openConversation(c.id)}
                          className="min-w-0 flex-1 truncate text-start font-medium"
                        >
                          {c.title}
                        </button>
                        <div className="flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(c.id);
                              setRenameVal(c.title);
                            }}
                            title="Rename"
                            className="hover:text-white"
                          >
                            ✏️
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteConv(c.id)}
                            title="Delete"
                            className="text-[#FF2828] hover:text-red-300"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="mt-0.5 text-[10px] text-zinc-500">{c.category}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Center Panel */}
        <section className="glass-panel flex min-h-[65vh] flex-col overflow-hidden lg:h-[72vh]">
          {tab === "chat" && (
            <>
              {/* Chat Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold text-zinc-300">
                    {activeConvId
                      ? conversations.find((c) => c.id === activeConvId)?.title || (isAr ? "المحادثة الحالية" : "Current Chat")
                      : isAr
                        ? "محادثة جديدة"
                        : "New Conversation"}
                  </span>
                  {activeLecture && (
                    <button
                      type="button"
                      onClick={() => setTab("lectures")}
                      className="max-w-[200px] truncate rounded-full border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#3985FF] hover:bg-[#1E6EFF]/25"
                    >
                      🎓 {activeLecture.title}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {activeLecture && (
                    <button
                      type="button"
                      onClick={() => setActiveLecture(null)}
                      className="text-[11px] text-zinc-400 hover:text-white"
                    >
                      {isAr ? "إلغاء تحديد المحاضرة" : "Detach Lecture"}
                    </button>
                  )}
                  {activeConvId && messages.length > 0 && (
                    <button type="button" onClick={handleClearChat} className="text-zinc-400 hover:text-[#FF2828]">
                      {isAr ? "مسح الرسائل" : "Clear Chat"}
                    </button>
                  )}
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4">
                {!messages.length && !streamText ? (
                  <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center">
                    <div className="mb-3 text-4xl">👋</div>
                    <h2 className="text-lg font-bold text-white">
                      {isAr ? "أهلاً بيك في Smart Study Assistant" : "Welcome to Smart Study Assistant"}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                      {isAr
                        ? "أنا موجود أساعدك تفهم، تنظم مذاكرتك، وتتابع تقدمك خطوة بخطوة. مش لازم تكون عارف تبدأ منين، احكيلي بس إيه اللي شاغل بالك."
                        : "I'm here to help you understand subjects, organize your study plan, find CS Lords lectures, and track your progress."}
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-2">
                      {SUGGESTED_PROMPTS.map((p) => {
                        const label = isAr ? p.ar : p.en;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => sendMessage(label)}
                            className="glass-card glass-hover px-3.5 py-2 text-xs font-medium text-zinc-200"
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {messages.map((m) => {
                      const isUser = m.role === "user";
                      return (
                        <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                          <div
                            className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[82%] ${
                              isUser
                                ? "bg-[#1E6EFF] text-white"
                                : "border border-white/10 bg-[#090D14]/90 text-zinc-100"
                            }`}
                          >
                            {isUser ? (
                              <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</p>
                            ) : (
                              <MarkdownRenderer content={m.content} />
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-zinc-500">
                            <span>
                              {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            {!isUser && !m.id.startsWith("temp-") && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => copyMessage(m.id, m.content)}
                                  className="hover:text-zinc-200"
                                >
                                  {copiedId === m.id ? (isAr ? "✓ تم النسخ" : "✓ Copied") : isAr ? "نسخ" : "Copy"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(m.id, "helpful")}
                                  aria-label="Helpful"
                                  className={m.feedback === "helpful" ? "text-emerald-400" : "hover:text-emerald-300"}
                                >
                                  👍
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(m.id, "not_helpful")}
                                  aria-label="Not helpful"
                                  className={m.feedback === "not_helpful" ? "text-[#FF2828]" : "hover:text-red-300"}
                                >
                                  👎
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {(statusText || streamText) && (
                      <div className="flex flex-col items-start">
                        <div className="max-w-[92%] rounded-2xl border border-[#1E6EFF]/30 bg-[#090D14]/90 px-4 py-3 text-zinc-100 sm:max-w-[82%]">
                          {statusText && (
                            <div className="mb-1 flex items-center gap-2 text-xs text-[#3985FF]">
                              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#1E6EFF]" />
                              <span>{statusText}</span>
                            </div>
                          )}
                          {streamText && <MarkdownRenderer content={streamText} />}
                        </div>
                      </div>
                    )}
                    <div ref={bottomRef} />
                  </div>
                )}
              </div>

              {/* Error + Retry Bar */}
              {errorBanner && (
                <div className="flex items-center justify-between border-t border-[#FF2828]/30 bg-[#FF2828]/10 px-4 py-2 text-xs text-red-200">
                  <span>{errorBanner}</span>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      onClick={() => sendMessage(lastFailedPrompt)}
                      className="rounded-lg bg-[#FF2828] px-3 py-1 font-semibold text-white hover:bg-red-500"
                    >
                      {isAr ? "إعادة المحاولة" : "Retry"}
                    </button>
                  )}
                </div>
              )}

              {/* Input Box */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-end gap-2 border-t border-white/10 bg-[#05070B]/80 p-3"
              >
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={isAr ? "اسأل عن مادة، اشرحلي فكرة، أو نظم مذاكرتك..." : "Ask about a subject, concept, or study plan..."}
                  className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#1E6EFF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="h-[42px] shrink-0 rounded-xl bg-[#1E6EFF] px-4 text-sm font-bold text-white transition hover:bg-[#3985FF] disabled:opacity-50"
                >
                  {sending ? "..." : isAr ? "إرسال" : "Send"}
                </button>
              </form>
            </>
          )}

          {/* Lecture Tutor Tab */}
          {tab === "lectures" && (
            <LectureTutorPanel
              lang={lang}
              activeLecture={activeLecture}
              teachingMode={teachingMode}
              onTeachingModeChange={setTeachingMode}
              onSelectLecture={setActiveLecture}
              onAskInChat={(promptText, lec) => {
                setActiveLecture(lec);
                setTab("chat");
                sendMessage(promptText, lec);
              }}
            />
          )}

          {/* Memories Tab */}
          {tab === "memories" && (
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white">{isAr ? "ذاكرة المذاكرة الذكية" : "Saved Study Memories"}</h2>
                  <p className="text-xs text-zinc-400">
                    {isAr ? "خاصة بك فقط — يمكنك مراجعة وتعديل أو حذف أي معلومة." : "Private to your session — review, edit, or delete anytime."}
                  </p>
                </div>
              </div>

              <form onSubmit={addManualMemory} className="mb-5 grid gap-2 sm:grid-cols-[160px_1fr_auto]">
                <select
                  value={memType}
                  onChange={(e) => setMemType(e.target.value as MemoryType)}
                  className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2 text-xs text-white outline-none focus:border-[#1E6EFF]"
                >
                  {(Object.keys(MEMORY_LABELS) as MemoryType[]).map((k) => (
                    <option key={k} value={k}>
                      {MEMORY_LABELS[k].badge} {isAr ? MEMORY_LABELS[k].ar : MEMORY_LABELS[k].en}
                    </option>
                  ))}
                </select>
                <input
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder={isAr ? "أضف هدف، تقدم، أو تفضيل مذاكرة..." : "Add a study goal, progress, or preference..."}
                  className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
                />
                <button type="submit" className="rounded-xl bg-[#1E6EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#3985FF]">
                  + {isAr ? "حفظ" : "Save"}
                </button>
              </form>

              {!memories.length ? (
                <p className="py-10 text-center text-sm text-zinc-400">
                  {isAr ? "لا توجد ذكريات محفوظة بعد. احكي للمساعد عن تقدمك أو أهدافك." : "No saved memories yet. Share your goals or progress in chat."}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {memories.map((m) => {
                    const mInfo = MEMORY_LABELS[m.memory_type];
                    const cInfo = CONFIDENCE_LABELS[m.confidence];
                    return (
                      <div key={m.id} className="glass-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        {editingMemId === m.id ? (
                          <div className="flex flex-1 gap-2">
                            <input
                              value={editingMemText}
                              onChange={(e) => setEditingMemText(e.target.value)}
                              className="flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-sm text-white outline-none"
                            />
                            <button type="button" onClick={() => saveMemoryEdit(m.id)} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
                              {isAr ? "حفظ" : "Save"}
                            </button>
                            <button type="button" onClick={() => setEditingMemId(null)} className="text-xs text-zinc-400">
                              ✕
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="rounded bg-white/10 px-2 py-0.5 text-zinc-200">
                                  {mInfo.badge} {isAr ? mInfo.ar : mInfo.en}
                                </span>
                                <span className={`rounded border px-2 py-0.5 ${cInfo.cls}`}>
                                  {isAr ? cInfo.ar : cInfo.en}
                                </span>
                              </div>
                              <p className="mt-1.5 text-sm text-white">{m.content}</p>
                            </div>
                            <div className="flex gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMemId(m.id);
                                  setEditingMemText(m.content);
                                }}
                                className="text-zinc-400 hover:text-white"
                              >
                                ✏️
                              </button>
                              <button type="button" onClick={() => removeMemory(m.id)} className="text-[#FF2828] hover:text-red-300">
                                ✕
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Planner Tab */}
          {tab === "planner" && (
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">{isAr ? "المخطط الدراسي" : "Study Planner"}</h2>
                <Link href="/planner" className="text-xs text-[#3985FF] hover:underline">
                  {isAr ? "فتح الصفحة الكاملة ↗" : "Full Planner ↗"}
                </Link>
              </div>

              <form onSubmit={addPlannerTask} className="mb-4 grid gap-2 sm:grid-cols-4">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  required
                  placeholder={isAr ? "مهمة جديدة..." : "New study task..."}
                  className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF] sm:col-span-2"
                />
                <select
                  value={taskSubject}
                  onChange={(e) => setTaskSubject(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#05070B]/80 px-2.5 py-2 text-xs text-white outline-none"
                >
                  <option value="">{isAr ? "المادة" : "Subject"}</option>
                  {subjects.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#05070B]/80 px-2 py-2 text-xs text-white outline-none"
                  />
                  <input
                    type="number"
                    min="5"
                    max="600"
                    value={taskDur}
                    onChange={(e) => setTaskDur(e.target.value)}
                    className="w-14 rounded-xl border border-white/10 bg-[#05070B]/80 px-2 py-2 text-xs text-white outline-none"
                  />
                </div>
                <button type="submit" className="rounded-xl bg-[#1E6EFF] py-2 text-xs font-bold text-white hover:bg-[#3985FF] sm:col-span-4">
                  + {isAr ? "إضافة للمخطط" : "Add to Planner"}
                </button>
              </form>

              {!tasks.length ? (
                <p className="py-10 text-center text-sm text-zinc-400">
                  {isAr ? "لا توجد مهام بعد. اطلب من المساعد تنظيم جدولك!" : "No tasks yet. Ask the assistant to schedule your study sessions!"}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {tasks.map((t) => (
                    <div key={t.id} className="glass-card flex items-center justify-between gap-3 px-4 py-2.5">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" checked={t.status === "completed"} onChange={() => togglePlannerTask(t)} />
                        <div className="min-w-0">
                          <div className={`truncate text-sm font-semibold ${t.status === "completed" ? "line-through opacity-50" : "text-white"}`}>
                            {t.title}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {t.subject_name} • {t.duration_min}m {t.due_date ? `• ${t.due_date}` : ""}
                          </div>
                        </div>
                      </label>
                      <button type="button" onClick={() => deletePlannerTask(t.id)} className="text-xs text-[#FF2828] hover:text-red-300">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Academic Progress Tab */}
          {tab === "progress" && (
            <div className="flex-1 overflow-y-auto p-5">
              <h2 className="mb-4 text-base font-bold text-white">{isAr ? "لوحة التقدم الأكاديمي" : "Academic Progress Overview"}</h2>
              {!overview ? (
                <p className="py-10 text-center text-sm text-zinc-400">{isAr ? "جاري التحميل..." : "Loading..."}</p>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
                      <div className="text-[11px] text-zinc-400">{isAr ? "المكتمل" : "Completed"}</div>
                      <div className="text-xl font-bold text-emerald-400">{overview.taskStats.completed}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
                      <div className="text-[11px] text-zinc-400">{isAr ? "المتبقي" : "Pending"}</div>
                      <div className="text-xl font-bold text-white">{overview.taskStats.pending}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
                      <div className="text-[11px] text-zinc-400">{isAr ? "متأخر" : "Overdue"}</div>
                      <div className="text-xl font-bold text-[#FF2828]">{overview.taskStats.overdue}</div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
                      <div className="text-[11px] text-zinc-400">{isAr ? "مواد نشطة" : "Active Subjects"}</div>
                      <div className="text-xl font-bold text-[#3985FF]">{overview.activeSubjectsCount}</div>
                    </div>
                  </div>

                  {/* Subject Progress */}
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                      {isAr ? "التقدم حسب المادة (المؤكد فقط)" : "Subject Progress (Confirmed Only)"}
                    </h3>
                    {!overview.subjectProgress.length ? (
                      <p className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs text-zinc-400">
                        {isAr
                          ? "لا يوجد تقدم مسجل في المواد بعد. أخبر المساعد عندما تنهي محاضرة لتسجيلها."
                          : "No confirmed subject progress yet. Tell the assistant when you finish a lecture to track it here."}
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {overview.subjectProgress.map((sp) => (
                          <div key={sp.subjectSlug} className="glass-card p-3.5">
                            <div className="flex items-center justify-between text-sm font-semibold text-white">
                              <Link href={`/s/${sp.subjectSlug}`} className="hover:text-[#3985FF]">
                                {isAr && sp.subjectNameAr ? sp.subjectNameAr : sp.subjectName}
                              </Link>
                              <span className="text-xs text-emerald-400">
                                {sp.completedCount} {isAr ? "مكتمل" : "completed"}
                                {sp.progressPct !== null ? ` (${sp.progressPct}%)` : ""}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {sp.completedItems.map((item) => (
                                <span key={item} className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                                  ✓ {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recommendations */}
                  {overview.recommendations.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                        {isAr ? "توصيات ذكية" : "Smart Recommendations"}
                      </h3>
                      <div className="flex flex-col gap-2">
                        {overview.recommendations.map((rec, i) => (
                          <div
                            key={i}
                            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                              rec.kind === "warning"
                                ? "border-[#FF2828]/40 bg-[#FF2828]/10 text-red-200"
                                : rec.kind === "success"
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                                  : "border-[#1E6EFF]/40 bg-[#1E6EFF]/10 text-blue-100"
                            }`}
                          >
                            {isAr ? rec.ar : rec.en}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Context Panel (XL Desktop) */}
        <aside className="glass-panel hidden flex-col gap-4 p-4 xl:flex xl:h-[72vh] xl:overflow-y-auto">
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              🎯 {isAr ? "أهدافك الحالية" : "Current Goals"}
            </h3>
            {!overview?.goals.length ? (
              <p className="text-xs text-zinc-500">{isAr ? "لا توجد أهداف مسجلة بعد." : "No goals saved yet."}</p>
            ) : (
              <ul className="flex flex-col gap-1.5 text-xs text-zinc-200">
                {overview.goals.slice(0, 4).map((g) => (
                  <li key={g.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    {g.content}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              📅 {isAr ? "المهام القادمة" : "Upcoming Tasks"}
            </h3>
            {!tasks.filter((t) => t.status !== "completed").length ? (
              <p className="text-xs text-zinc-500">{isAr ? "لا توجد مهام معلقة." : "No pending tasks."}</p>
            ) : (
              <ul className="flex flex-col gap-1.5 text-xs">
                {tasks
                  .filter((t) => t.status !== "completed")
                  .slice(0, 5)
                  .map((t) => (
                    <li key={t.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
                      <div className="truncate font-semibold text-white">{t.title}</div>
                      <div className="text-[10px] text-zinc-400">
                        {t.subject_name} {t.due_date ? `• ${t.due_date}` : ""}
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              📚 {isAr ? "المواد المتاحة" : "Available Subjects"}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {subjects.slice(0, 8).map((s) => (
                <Link
                  key={s.slug}
                  href={`/s/${s.slug}`}
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-zinc-300 hover:border-[#1E6EFF]/60 hover:text-white"
                >
                  {s.name}
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
