"use client";
import { useEffect, useState } from "react";
import type { ExamModel, ExamQuestion } from "@/lib/exams";

const OPTION_KEYS = ["A", "B", "C", "D"] as const;
type OptionKey = (typeof OPTION_KEYS)[number];
const AR_LETTERS: Record<OptionKey, string> = { A: "أ", B: "ب", C: "ج", D: "د" };

function getOptionKeys(q: ExamQuestion): OptionKey[] {
  return OPTION_KEYS.filter((letter) => Boolean(q.options[letter]));
}

function formatOptionPrefix(letter: OptionKey, optionCount: number, isRtl: boolean): string {
  if (!isRtl) return `${letter})`;
  if (optionCount === 2) return letter === "A" ? "✓" : "✕";
  return `${AR_LETTERS[letter]})`;
}

type ScoreRow = {
  id: string;
  student_name: string;
  score: number;
  total: number;
  created_at: string;
};

export default function ExamPlayer({
  examSlug,
  models,
  dir = "ltr",
}: {
  examSlug: string;
  models: ExamModel[];
  dir?: "ltr" | "rtl";
}) {
  const isRtl = dir === "rtl";
  const [modelIdx, setModelIdx] = useState(0);
  const [studentName, setStudentName] = useState("");
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, OptionKey>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitWarn, setSubmitWarn] = useState("");
  const [lockedScore, setLockedScore] = useState<number | null>(null);
  const [leaderboard, setLeaderboard] = useState<ScoreRow[]>([]);

  const model = models[modelIdx] || models[0];
  const answeredCount = model.questions.filter((q) => Boolean(answers[q.id])).length;
  const unansweredCount = model.questions.length - answeredCount;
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
    setSubmitWarn("");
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
    const firstMissing = model.questions.find((q) => !answers[q.id]);
    if (firstMissing) {
      setSubmitWarn(
        isRtl
          ? `يرجى الإجابة على جميع الأسئلة أولاً — متبقي ${unansweredCount} سؤال بدون إجابة (أول سؤال غير محلول: س${firstMissing.id}).`
          : `Please answer all questions first — ${unansweredCount} unanswered (first missing: Q${firstMissing.id}).`
      );
      const el = document.getElementById(`exam-q-${firstMissing.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitWarn("");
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
    <div className="flex flex-col gap-5" dir={isRtl ? "rtl" : "ltr"}>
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
              {m.title} ({m.questions.length} {isRtl ? "سؤال" : "Qs"})
            </button>
          ))}
        </div>
        {submitted ? (
          <div className="rounded-lg bg-emerald-500/20 px-4 py-2 text-sm font-extrabold text-emerald-300">
            {isRtl ? "الدرجة النهائية:" : "Final Score:"} {score} / {model.questions.length}
          </div>
        ) : started ? (
          <div className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200">
            {isRtl
              ? `تم حل ${answeredCount} من ${model.questions.length} سؤال`
              : `Answered ${answeredCount} / ${model.questions.length}`}
          </div>
        ) : null}
      </div>

      {/* Name Gate before starting */}
      {!started ? (
        <form onSubmit={startExam} className="glass mx-auto flex w-full max-w-md flex-col gap-4 p-6 text-center">
          <h2 className="text-lg font-bold">
            {isRtl ? `أدخل اسمك لبدء ${model.title}` : `Enter Your Name to Start ${model.title}`}
          </h2>
          <p className="text-xs opacity-70">
            {isRtl
              ? "يمكنك إرسال إجابات كل نموذج مرة واحدة فقط، وسيتم حفظ درجتك."
              : "You can only submit each model once. Your score will appear on the leaderboard."}
          </p>
          <input
            type="text"
            required
            minLength={2}
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder={isRtl ? "اسمك بالكامل (مثال: أحمد محمد)" : "Your Full Name (e.g. Ahmed Mohamed)"}
            className="rounded-lg border border-white/15 bg-black/60 p-3 text-sm outline-none focus:border-[#1E6EFF]"
          />
          <button type="submit" className="rounded-xl bg-[#1E6EFF] py-3 text-sm font-bold text-white transition hover:opacity-90">
            {isRtl ? `ابدأ ${model.title}` : `Start ${model.title}`}
          </button>
        </form>
      ) : (
        <>
          {/* Questions */}
          <div className="flex flex-col gap-4">
            {model.questions.map((q) => {
              const picked = answers[q.id];
              const optKeys = getOptionKeys(q);
              const isUserCorrect = picked === q.answer;
              const isUnanswered = !picked;
              const cardBorder = submitted
                ? isUserCorrect
                  ? "border-emerald-500/40"
                  : isUnanswered
                    ? "border-amber-500/60"
                    : "border-red-500/40"
                : submitWarn && isUnanswered
                  ? "border-amber-500/60"
                  : "";
              const correctLabel = isRtl
                ? `${optKeys.length === 2 ? "" : `${AR_LETTERS[q.answer]}) `}${q.options[q.answer] || ""}`
                : q.answer;
              return (
                <div key={q.id} id={`exam-q-${q.id}`} className={`glass p-5 ${cardBorder}`}>
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2 font-semibold text-white">
                    <div>
                      <span className={`${isRtl ? "ml-2" : "mr-2"} text-[#1E6EFF]`}>
                        {isRtl ? `س${q.id}.` : `Q${q.id}.`}
                      </span>
                      {q.question}
                    </div>
                    {submitted && (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isUserCorrect
                            ? "bg-emerald-500/20 text-emerald-300"
                            : isUnanswered
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {isUserCorrect
                          ? isRtl ? "✓ إجابة صحيحة" : "✓ Correct"
                          : isUnanswered
                            ? isRtl ? "⚠ لم تجب عليه (0)" : "⚠ Unanswered (0)"
                            : isRtl ? "✕ إجابة خاطئة" : "✕ Incorrect"}
                      </span>
                    )}
                  </div>
                  {q.code && (
                    <pre dir="ltr" className="mb-3 overflow-x-auto rounded-lg border border-white/10 bg-black/70 p-3 font-mono text-xs text-emerald-300">
                      <code>{q.code}</code>
                    </pre>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {optKeys.map((letter) => {
                      const isPicked = picked === letter;
                      const isCorrect = q.answer === letter;
                      let cls = "border-white/10 bg-black/40 hover:bg-white/10";
                      if (submitted) {
                        if (isCorrect && isPicked) cls = "border-emerald-400 bg-emerald-500/20 text-emerald-200";
                        else if (isCorrect && !picked) cls = "border-amber-400/60 bg-amber-500/10 text-amber-200";
                        else if (isCorrect) cls = "border-emerald-400/60 bg-emerald-500/15 text-emerald-200";
                        else if (isPicked && !isCorrect) cls = "border-red-400 bg-red-500/20 text-red-200";
                      } else if (isPicked) {
                        cls = "border-[#1E6EFF] bg-[#1E6EFF]/20 text-white";
                      }
                      return (
                        <button
                          key={letter}
                          type="button"
                          disabled={submitted}
                          onClick={() => {
                            setAnswers({ ...answers, [q.id]: letter });
                            if (submitWarn) setSubmitWarn("");
                          }}
                          className={`flex items-start gap-2 rounded-lg border p-3 text-sm transition ${
                            isRtl ? "text-right" : "text-left"
                          } ${cls}`}
                        >
                          <span className="font-bold">{formatOptionPrefix(letter, optKeys.length, isRtl)}</span>
                          <span>{q.options[letter]}</span>
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <div className="mt-3 rounded-lg border border-white/10 bg-black/50 p-3 text-xs text-white/85">
                      <span className="font-bold text-emerald-300">
                        {isRtl ? `الإجابة الصحيحة: ${correctLabel}` : `Correct Answer: ${correctLabel}`}
                      </span>
                      {q.explanation ? ` — ${q.explanation}` : ""}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted && (
            <div className="flex flex-col items-center gap-3">
              {submitWarn && (
                <div className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200">
                  ⚠️ {submitWarn}
                </div>
              )}
              <button
                type="button"
                onClick={submitExam}
                className="rounded-xl bg-[#1E6EFF] px-8 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-90"
              >
                {isRtl ? `تسليم إجابات ${model.title}` : `Submit ${model.title}`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
