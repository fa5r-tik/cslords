"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type SavedFile = {
  id: string;
  name: string;
  type: string;
  viewedAt?: string;
};

type StudyTask = {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  done: boolean;
};

type YearSummary = {
  slug: string;
  label: string;
  subjectCount: number;
};

export default function StudentDashboard({ lang, years = [] }: { lang: "ar" | "en"; years?: YearSummary[] }) {
  const [favorites, setFavorites] = useState<SavedFile[]>([]);
  const [recent, setRecent] = useState<SavedFile[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskDue, setTaskDue] = useState("");

  useEffect(() => {
    try {
      const f = JSON.parse(localStorage.getItem("cslords_favorites") || "[]");
      if (Array.isArray(f)) setFavorites(f);
      const r = JSON.parse(localStorage.getItem("cslords_recent") || "[]");
      if (Array.isArray(r)) setRecent(r);
      const t = JSON.parse(localStorage.getItem("cslords_planner") || "[]");
      if (Array.isArray(t)) setTasks(t);
    } catch {
      // ignore storage errors
    }
  }, []);

  function saveTasks(next: StudyTask[]) {
    setTasks(next);
    try {
      localStorage.setItem("cslords_planner", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function removeFavorite(id: string) {
    const next = favorites.filter((f) => f.id !== id);
    setFavorites(next);
    try {
      localStorage.setItem("cslords_favorites", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function clearRecent() {
    setRecent([]);
    try {
      localStorage.removeItem("cslords_recent");
    } catch {
      // ignore
    }
  }

  function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const next: StudyTask[] = [
      {
        id: crypto.randomUUID(),
        title: taskTitle.trim(),
        subject: taskSubject.trim() || (lang === "ar" ? "عام" : "General"),
        dueDate: taskDue,
        done: false,
      },
      ...tasks,
    ];
    saveTasks(next);
    setTaskTitle("");
    setTaskSubject("");
    setTaskDue("");
  }

  const completedCount = tasks.filter((t) => t.done).length;
  const progressPct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {lang === "ar" ? "لوحة الطالب" : "Student Dashboard"}
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            {lang === "ar"
              ? "يتم حفظ المفضلة، السجل، ومهام المذاكرة محلياً على جهازك."
              : "Favorites, recent files, and study tasks are saved locally on this device."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link href="/#years" className="rounded-lg bg-[#1E6EFF] px-3.5 py-2 font-semibold text-white hover:bg-[#3985FF]">
            {lang === "ar" ? "تصفح المواد" : "Browse Materials"}
          </Link>
          <Link href="/gpa" className="glass-card glass-hover px-3.5 py-2 font-semibold text-white">
            🧮 {lang === "ar" ? "حاسبة GPA" : "GPA Calculator"}
          </Link>
          <Link href="/exams" className="glass-card glass-hover px-3.5 py-2 font-semibold text-white">
            📝 {lang === "ar" ? "بنك الأسئلة" : "Exams"}
          </Link>
        </div>
      </div>

      {/* Academic Overview */}
      {years.length > 0 && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {years.map((y) => (
            <Link key={y.slug} href={`/y/${y.slug}`} className="glass-card glass-hover flex items-center justify-between p-4">
              <div>
                <div className="text-sm font-bold text-white">{y.label}</div>
                <div className="text-xs text-zinc-400">
                  {y.subjectCount} {lang === "ar" ? "مادة" : "subjects"}
                </div>
              </div>
              <span className="text-xl">🎓</span>
            </Link>
          ))}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Favorites */}
        <section className="glass-panel p-5">
          <h2 className="mb-3 text-base font-bold text-white">
            ★ {lang === "ar" ? "الملفات المفضلة" : "Favorite Materials"} ({favorites.length})
          </h2>
          {!favorites.length ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              {lang === "ar"
                ? "لا توجد ملفات مفضلة بعد. اضغط على ★ بجانب أي ملف لحفظه هنا."
                : "No favorite materials yet. Click ★ next to any file to save it here."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {favorites.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070B]/60 px-3.5 py-2.5 text-sm">
                  <a href={`/api/go/${f.id}`} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium text-white hover:text-[#3985FF]" dir="ltr">
                    {f.name}
                  </a>
                  <button
                    type="button"
                    onClick={() => removeFavorite(f.id)}
                    aria-label="Remove favorite"
                    className="shrink-0 text-xs text-zinc-400 hover:text-red-400"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recently Viewed */}
        <section className="glass-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              🕒 {lang === "ar" ? "تم فتحها مؤخراً" : "Recently Viewed"} ({recent.length})
            </h2>
            {recent.length > 0 && (
              <button type="button" onClick={clearRecent} className="text-xs text-zinc-400 hover:text-white">
                {lang === "ar" ? "مسح السجل" : "Clear"}
              </button>
            )}
          </div>
          {!recent.length ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              {lang === "ar" ? "لم تفتح أي ملفات مؤخراً." : "No recently viewed files yet."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recent.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070B]/60 px-3.5 py-2.5 text-sm">
                  <a href={`/api/go/${f.id}`} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium text-white hover:text-[#3985FF]" dir="ltr">
                    {f.name}
                  </a>
                  {f.viewedAt && (
                    <span className="shrink-0 text-[10px] text-zinc-500">
                      {new Date(f.viewedAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Study Planner */}
      <section className="glass-panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">
            📋 {lang === "ar" ? "مخطط المذاكرة" : "Study Planner"}
          </h2>
          <span className="text-xs text-zinc-400">
            {completedCount}/{tasks.length} {lang === "ar" ? "مكتمل" : "completed"} ({progressPct}%)
          </span>
        </div>

        <form onSubmit={addTask} className="mb-4 grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder={lang === "ar" ? "مهمة جديدة (مثلاً: مراجعة Lecture 3)" : "New study task (e.g. Review Lecture 3)"}
            className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
          <input
            type="text"
            value={taskSubject}
            onChange={(e) => setTaskSubject(e.target.value)}
            placeholder={lang === "ar" ? "المادة (اختياري)" : "Subject (optional)"}
            className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
          <input
            type="date"
            value={taskDue}
            onChange={(e) => setTaskDue(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
          <button type="submit" className="rounded-xl bg-[#1E6EFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3985FF]">
            {lang === "ar" ? "إضافة" : "Add"}
          </button>
        </form>

        {!tasks.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">
            {lang === "ar" ? "لا توجد مهام بعد." : "No study tasks yet."}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {tasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#05070B]/60 px-3.5 py-2.5 text-sm">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={task.done}
                    onChange={() => saveTasks(tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)))}
                  />
                  <span className={`truncate ${task.done ? "line-through opacity-50" : "text-white"}`}>
                    {task.title}
                  </span>
                  <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">
                    {task.subject}
                  </span>
                  {task.dueDate && <span className="shrink-0 text-[11px] text-zinc-400">{task.dueDate}</span>}
                </label>
                <button
                  type="button"
                  onClick={() => saveTasks(tasks.filter((t) => t.id !== task.id))}
                  aria-label="Delete task"
                  className="shrink-0 text-xs text-red-400 hover:text-red-300"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
