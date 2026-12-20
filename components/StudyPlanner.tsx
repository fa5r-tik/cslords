"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type PlannerTask = {
  id: string;
  title: string;
  subject: string;
  subjectSlug?: string;
  type?: string;
  priority?: "low" | "medium" | "high";
  dueDate: string;
  durationMin?: number;
  done: boolean;
};

type SubjectOption = { slug: string; name: string };

const TASK_TYPES = ["Lecture", "Assignment", "Revision", "Quiz", "Midterm", "Final Exam", "Personal Study"];

export default function StudyPlanner({ lang, subjects }: { lang: "ar" | "en"; subjects: SubjectOption[] }) {
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [view, setView] = useState<"all" | "today" | "upcoming" | "completed">("all");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState("Lecture");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [dueDate, setDueDate] = useState("");
  const [durationMin, setDurationMin] = useState("45");

  useEffect(() => {
    let localTasks: PlannerTask[] = [];
    try {
      const raw = JSON.parse(localStorage.getItem("cslords_planner") || "[]");
      if (Array.isArray(raw)) {
        localTasks = raw;
        setTasks(raw);
      }
    } catch {
      // ignore
    }

    (async () => {
      try {
        const res = await fetch("/api/planner", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        let dbTasks = Array.isArray(data.tasks) ? data.tasks : [];

        // One-time seamless migration of localStorage tasks if DB has none yet or lacks local ones
        if (localTasks.length > 0 && !localStorage.getItem("cslords_planner_synced")) {
          const impRes = await fetch("/api/planner", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "import", tasks: localTasks }),
          });
          if (impRes.ok) {
            const impData = await impRes.json();
            if (Array.isArray(impData.tasks)) dbTasks = impData.tasks;
            localStorage.setItem("cslords_planner_synced", "1");
          }
        }

        const mapped: PlannerTask[] = dbTasks.map((t: any) => ({
          id: t.id,
          title: t.title,
          subject: t.subject_name || "General",
          subjectSlug: t.subject_slug || undefined,
          type: t.task_type || "Lecture",
          priority: t.priority || "medium",
          dueDate: t.due_date || "",
          durationMin: t.duration_min || 45,
          done: t.status === "completed",
        }));
        setTasks(mapped);
        localStorage.setItem("cslords_planner", JSON.stringify(mapped));
      } catch {
        // Offline / fallback to localStorage
      }
    })();
  }, []);

  function save(next: PlannerTask[]) {
    setTasks(next);
    try {
      localStorage.setItem("cslords_planner", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const matchedSub = subjects.find((s) => s.slug === subject || s.name === subject);
    const optimistic: PlannerTask = {
      id: crypto.randomUUID(),
      title: title.trim(),
      subject: matchedSub?.name || subject || (lang === "ar" ? "عام" : "General"),
      subjectSlug: matchedSub?.slug,
      type,
      priority,
      dueDate,
      durationMin: Number(durationMin) || 30,
      done: false,
    };
    const next = [optimistic, ...tasks];
    save(next);
    setTitle("");
    setDueDate("");

    try {
      const r = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: optimistic.title,
          subjectName: optimistic.subject,
          subjectSlug: optimistic.subjectSlug || null,
          taskType: optimistic.type,
          priority: optimistic.priority,
          dueDate: optimistic.dueDate,
          durationMin: optimistic.durationMin,
        }),
      });
      if (r.ok) {
        const d = await r.json();
        if (d.task?.id) {
          save(next.map((t) => (t.id === optimistic.id ? { ...t, id: d.task.id } : t)));
        }
      }
    } catch {
      // keep local optimistic task
    }
  }

  async function toggleTask(task: PlannerTask) {
    const nextDone = !task.done;
    save(tasks.map((t) => (t.id === task.id ? { ...t, done: nextDone } : t)));
    try {
      await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: nextDone ? "completed" : "pending" }),
      });
    } catch {
      // ignore
    }
  }

  async function removeTask(id: string) {
    save(tasks.filter((t) => t.id !== id));
    try {
      await fetch(`/api/planner?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const completedCount = tasks.filter((t) => t.done).length;
  const overdueCount = tasks.filter((t) => !t.done && t.dueDate && t.dueDate < todayStr).length;
  const totalMinutes = tasks.reduce((acc, t) => acc + (t.durationMin || 0), 0);
  const pct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  const shown = tasks.filter((t) => {
    if (view === "completed") return t.done;
    if (view === "today") return !t.done && t.dueDate === todayStr;
    if (view === "upcoming") return !t.done && (!t.dueDate || t.dueDate >= todayStr);
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="glass-panel p-6">
        <h1 className="text-2xl font-bold text-white">{lang === "ar" ? "مخطط المذاكرة" : "Study Planner"}</h1>
        <p className="mt-1 text-xs text-zinc-400">
          {lang === "ar" ? "نظّم مهامك الدراسية ومواعيد الامتحانات محلياً على جهازك." : "Organize your lectures, assignments, and exam prep locally on this device."}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
            <div className="text-[11px] text-zinc-400">{lang === "ar" ? "المكتمل" : "Completed"}</div>
            <div className="text-xl font-bold text-emerald-400">{completedCount} / {tasks.length} ({pct}%)</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
            <div className="text-[11px] text-zinc-400">{lang === "ar" ? "قيد التنفيذ" : "Pending"}</div>
            <div className="text-xl font-bold text-white">{tasks.length - completedCount}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
            <div className="text-[11px] text-zinc-400">{lang === "ar" ? "متأخرة" : "Overdue"}</div>
            <div className="text-xl font-bold text-red-400">{overdueCount}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#05070B]/70 p-3">
            <div className="text-[11px] text-zinc-400">{lang === "ar" ? "ساعات المذاكرة" : "Planned Hours"}</div>
            <div className="text-xl font-bold text-[#3985FF]">{(totalMinutes / 60).toFixed(1)}h</div>
          </div>
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={addTask} className="glass-panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-6">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={lang === "ar" ? "عنوان المهمة..." : "Task title..."}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF] lg:col-span-2"
        />
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        >
          <option value="">{lang === "ar" ? "المادة (اختياري)" : "Subject (optional)"}</option>
          {subjects.map((s) => (
            <option key={s.slug} value={s.slug}>{s.name}</option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        >
          {TASK_TYPES.map((tp) => (
            <option key={tp} value={tp}>{tp}</option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        >
          <option value="low">Low Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="high">High Priority</option>
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="flex-1 rounded-xl border border-white/10 bg-[#05070B]/80 px-2.5 py-2.5 text-xs text-white outline-none focus:border-[#1E6EFF]"
          />
          <input
            type="number"
            min="5"
            max="600"
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            title="Duration (minutes)"
            className="w-16 rounded-xl border border-white/10 bg-[#05070B]/80 px-2 py-2.5 text-xs text-white outline-none focus:border-[#1E6EFF]"
          />
        </div>
        <button type="submit" className="rounded-xl bg-[#1E6EFF] py-2.5 text-sm font-semibold text-white hover:bg-[#3985FF] sm:col-span-2 lg:col-span-6">
          + {lang === "ar" ? "إضافة مهمة" : "Add Study Task"}
        </button>
      </form>

      {/* View Filter Tabs */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ["all", lang === "ar" ? "الكل" : "All Tasks"],
            ["today", lang === "ar" ? "اليوم" : "Today"],
            ["upcoming", lang === "ar" ? "القادمة" : "Upcoming"],
            ["completed", lang === "ar" ? "المكتملة" : "Completed"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
              view === v ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tasks List */}
      <div className="flex flex-col gap-2">
        {!shown.length ? (
          <p className="glass-panel py-10 text-center text-sm text-zinc-400">
            {lang === "ar" ? "لا توجد مهام في هذا القسم." : "No tasks in this view."}
          </p>
        ) : (
          shown.map((task) => {
            const isOverdue = !task.done && task.dueDate && task.dueDate < todayStr;
            return (
              <div key={task.id} className="glass-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => toggleTask(task)}
                  />
                  <div className="min-w-0">
                    <div className={`truncate text-sm font-semibold ${task.done ? "line-through opacity-50" : "text-white"}`}>
                      {task.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                      {task.subjectSlug ? (
                        <Link href={`/s/${task.subjectSlug}`} className="text-[#3985FF] hover:underline">
                          {task.subject}
                        </Link>
                      ) : (
                        <span>{task.subject}</span>
                      )}
                      {task.type && <span>• {task.type}</span>}
                      {task.priority && <span className="uppercase">• {task.priority}</span>}
                      {task.durationMin && <span>• {task.durationMin}m</span>}
                      {task.dueDate && (
                        <span className={isOverdue ? "font-bold text-red-400" : ""}>
                          • {task.dueDate} {isOverdue ? "(Overdue)" : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => removeTask(task.id)}
                  aria-label="Delete task"
                  className="rounded px-2.5 py-1 text-xs text-red-400 hover:bg-red-500/20"
                >
                  ✕
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
