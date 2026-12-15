"use client";
import { useEffect, useState } from "react";
import type { ExamModel } from "@/lib/exams";

type ScoreRow = {
  id: string;
  student_name: string;
  score: number;
  total: number;
  created_at: string;
};

export default function ExamPlayer({ examSlug, models }: { examSlug: string; models: ExamModel[] }) {
  const [modelIdx, setModelIdx] = useState(0);
  const [studentName, setStudentName] = useState("");
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, "A" | "B" | "C" | "D">>({});
  const [submitted, setSubmitted] = useState(false);
  const [lockedScore, setLockedScore] = useState<number | null>(null);
  const [leaderboard, setLeaderboard] = useState<ScoreRow[]>([]);

  const model = models[modelIdx] || models[0];
  const score = lockedScore !== null ? lockedScore : model.questions.reduce((acc, q) => acc + (answers[q.id] === q.answer ? 1 : 0), 0);

  async function loadLeaderboard(mId: string) {
    try {
      const r = await fetch(`/api/exams/score?exam=${encodeURIComponent(examSlug)}&model=${encodeURIComponent(mId)}`, { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        setLeaderboard(d.scores || []);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const savedName = localStorage.getItem("cslords_student_name") || "";
    if (savedName) setStudentName(savedName);
  }, []);

  useEffect(() => {
    void loadLeaderboard(model.id);
    try {
      const doneRaw = localStorage.getItem(`exam_done_${examSlug}_${model.id}`);
      if (doneRaw) {
        const d = JSON.parse(doneRaw);
        setAnswers(d.answers || {});
        setLockedScore(typeof d.score === "number" ? d.score : null);
        setSubmitted(true);
        setStarted(true);
        return;
      }
    } catch {
      // ignore
    }
    setAnswers({});
    setLockedScore(null);
    setSubmitted(false);
    setStarted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examSlug, model.id]);

  function startExam(e: React.FormEvent) {
    e.preventDefault();
    if (studentName.trim().length < 2) return;
    localStorage.setItem("cslords_student_name", studentName.trim());
    setStarted(true);
  }

  async function submitExam() {
    const finalScore = model.questions.reduce((acc, q) => acc + (answers[q.id] === q.answer ? 1 : 0), 0);
    setLockedScore(finalScore);
    setSubmitted(true);
    try {
      localStorage.setItem(
        `exam_done_${examSlug}_${model.id}`,
        JSON.stringify({ score: finalScore, answers, studentName: studentName.trim() })
      );
    } catch {
      // ignore
    }
    await fetch("/api/exams/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        examSlug,
        modelId: model.id,
        studentName: studentName.trim() || "Student",
        score: finalScore,
        total: model.questions.length,
      }),
    }).catch(() => {});
    await loadLeaderboard(model.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex flex-col gap-5" dir="ltr">
      {/* Model Selector */}
      <div className="glass flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          {models.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModelIdx(i)}
              className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                modelIdx === i ? "bg-[#1E6EFF] text-white shadow-[0_0_12px_rgba(30,110,255,0.5)]" : "bg-white/10 opacity-75 hover:opacity-100"
              }`}
            >
              {m.title} ({m.questions.length} Qs)
            </button>
          ))}
        </div>
        {submitted && (
          <div className="rounded-lg bg-emerald-500/20 px-4 py-2 text-sm font-extrabold text-emerald-300">
            Final Score: {score} / {model.questions.length}
          </div>
        )}
      </div>

      {/* Leaderboard for this Model */}
      <div className="glass p-5">
        <h3 className="mb-3 text-base font-bold">🏆 {model.title} Leaderboard</h3>
        {!leaderboard.length ? (
          <p className="text-xs opacity-60">No submissions yet. Be the first!</p>
        ) : (
          <div className="flex flex-col gap-1.5 text-xs">
            {leaderboard.map((row, idx) => (
              <div key={row.id} className="flex items-center justify-between rounded-lg bg-black/40 px-3 py-2">
                <span className="font-semibold">
                  <span className="mr-2 text-amber-300">#{idx + 1}</span>
                  {row.student_name}
                </span>
                <span className="font-bold text-emerald-300">
                  {row.score} / {row.total}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Name Gate before starting */}
      {!started ? (
        <form onSubmit={startExam} className="glass mx-auto flex w-full max-w-md flex-col gap-4 p-6 text-center">
          <h2 className="text-lg font-bold">Enter Your Name to Start {model.title}</h2>
          <p className="text-xs opacity-70">You can only submit each model once. Your score will appear on the leaderboard.</p>
          <input
            type="text"
            required
            minLength={2}
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="Your Full Name (e.g. Ahmed Mohamed)"
            className="rounded-lg border border-white/15 bg-black/60 p-3 text-sm outline-none focus:border-[#1E6EFF]"
          />
          <button type="submit" className="rounded-xl bg-[#1E6EFF] py-3 text-sm font-bold text-white transition hover:opacity-90">
            Start {model.title}
          </button>
        </form>
      ) : (
        <>
          {/* Questions */}
          <div className="flex flex-col gap-4">
            {model.questions.map((q) => {
              const picked = answers[q.id];
              return (
                <div key={q.id} className="glass p-5">
                  <div className="mb-3 font-semibold text-white">
                    <span className="mr-2 text-[#1E6EFF]">Q{q.id}.</span>
                    {q.question}
                  </div>
                  {q.code && (
                    <pre className="mb-3 overflow-x-auto rounded-lg border border-white/10 bg-black/70 p-3 font-mono text-xs text-emerald-300">
                      <code>{q.code}</code>
                    </pre>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["A", "B", "C", "D"] as const).map((letter) => {
                      const isPicked = picked === letter;
                      const isCorrect = q.answer === letter;
                      let cls = "border-white/10 bg-black/40 hover:bg-white/10";
                      if (submitted) {
                        if (isCorrect) cls = "border-emerald-400 bg-emerald-500/20 text-emerald-200";
                        else if (isPicked && !isCorrect) cls = "border-red-400 bg-red-500/20 text-red-200";
                      } else if (isPicked) {
                        cls = "border-[#1E6EFF] bg-[#1E6EFF]/20 text-white";
                      }
                      return (
                        <button
                          key={letter}
                          type="button"
                          disabled={submitted}
                          onClick={() => setAnswers({ ...answers, [q.id]: letter })}
                          className={`flex items-start gap-2 rounded-lg border p-3 text-left text-sm transition ${cls}`}
                        >
                          <span className="font-bold">{letter})</span>
                          <span>{q.options[letter]}</span>
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <div className="mt-3 rounded-lg border border-white/10 bg-black/50 p-3 text-xs text-white/85">
                      <span className="font-bold text-emerald-300">Correct Answer: {q.answer}</span> — {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={submitExam}
                className="rounded-xl bg-[#1E6EFF] px-8 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-90"
              >
                Submit {model.title}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
