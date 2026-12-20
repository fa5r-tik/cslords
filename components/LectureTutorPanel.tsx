"use client";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { LectureOutlineItem } from "@/lib/lectures/chunker";
import type { LectureProgressStatus } from "@/lib/lectures/store";

export type CatalogLectureItem = {
  fileId: string;
  title: string;
  url: string;
  platformHref: string;
  subjectSlug: string;
  subjectName: string;
  subjectNameAr?: string;
  folderSlug: string;
  folderName: string;
  yearSlug: string;
  yearName: string;
  processingStatus: "pending" | "processing" | "ready" | "inaccessible" | "failed";
  totalUnits: number;
  format: string | null;
  ocrUsed: boolean;
  outline: LectureOutlineItem[];
  errorMessage: string;
  progress: {
    status: LectureProgressStatus;
    current_unit_number: number;
    reviewed_units: number[];
    quiz_score: number | null;
    quiz_total: number | null;
  };
};

type QuizQuestion = {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef: string;
};

type Flashcard = {
  id: number;
  front: string;
  back: string;
  sourceRef: string;
};

const PROGRESS_BADGES: Record<LectureProgressStatus, { ar: string; en: string; cls: string }> = {
  not_started: { ar: "لم تبدأ", en: "Not Started", cls: "border-white/15 bg-white/5 text-zinc-300" },
  in_progress: { ar: "قيد الدراسة", en: "In Progress", cls: "border-[#1E6EFF]/40 bg-[#1E6EFF]/15 text-[#3985FF]" },
  explanation_completed: { ar: "تم الشرح", en: "Explained", cls: "border-amber-500/40 bg-amber-500/15 text-amber-300" },
  revision_completed: { ar: "تمت المراجعة", en: "Revised", cls: "border-indigo-400/40 bg-indigo-500/15 text-indigo-300" },
  mastered: { ar: "تم الإتقان ✓", en: "Mastered ✓", cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300" },
};

export default function LectureTutorPanel({
  lang,
  activeLecture,
  teachingMode,
  onTeachingModeChange,
  onSelectLecture,
  onAskInChat,
}: {
  lang: Lang;
  activeLecture: CatalogLectureItem | null;
  teachingMode: string;
  onTeachingModeChange: (m: string) => void;
  onSelectLecture: (item: CatalogLectureItem | null) => void;
  onAskInChat: (prompt: string, lecture: CatalogLectureItem) => void;
}) {
  const isAr = lang === "ar";
  const [lectures, setLectures] = useState<CatalogLectureItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [query, setQuery] = useState("");

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState("");
  const [pageInput, setPageInput] = useState("1");

  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const [cardsLoading, setCardsLoading] = useState(false);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    loadCatalog();
  }, []);

  useEffect(() => {
    if (activeLecture) {
      setPageInput(String(activeLecture.progress.current_unit_number || 1));
    }
  }, [activeLecture?.fileId]);

  async function loadCatalog() {
    setLoadingList(true);
    try {
      const r = await fetch("/api/assistant/lectures", { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        const list = (d.lectures || []) as CatalogLectureItem[];
        setLectures(list);
        if (activeLecture) {
          const updated = list.find((x) => x.fileId === activeLecture.fileId);
          if (updated) onSelectLecture(updated);
        }
      }
    } finally {
      setLoadingList(false);
    }
  }

  async function processLecture(item: CatalogLectureItem, forceRefresh = false) {
    setProcessingId(item.fileId);
    setStatusError("");
    setQuizQuestions([]);
    setFlashcards([]);
    onSelectLecture(item);
    try {
      const r = await fetch("/api/assistant/lectures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process", fileId: item.fileId, forceRefresh }),
      });
      const d = await r.json();
      if (!d.ok) {
        setStatusError(d.message || (isAr ? "تعذر الوصول إلى ملف المحاضرة." : "Could not process lecture file."));
        await loadCatalog();
        return;
      }
      const updatedItem: CatalogLectureItem = {
        ...item,
        processingStatus: "ready",
        totalUnits: d.document.total_pages,
        format: d.document.file_format,
        ocrUsed: d.document.ocr_used,
        outline: d.document.outline || [],
        errorMessage: "",
        progress: d.progress || item.progress,
      };
      onSelectLecture(updatedItem);
      setLectures((prev) => prev.map((x) => (x.fileId === item.fileId ? updatedItem : x)));
    } catch {
      setStatusError(isAr ? "حدث خطأ أثناء تحميل ومعالجة المحاضرة." : "Failed to load and process lecture.");
    } finally {
      setProcessingId(null);
    }
  }

  async function markUnitReviewed(unitNum: number) {
    if (!activeLecture) return;
    const nextUnit = Math.min(activeLecture.totalUnits || unitNum + 1, unitNum + 1);
    const r = await fetch("/api/assistant/lectures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "progress",
        fileId: activeLecture.fileId,
        status: "in_progress",
        currentUnitNumber: nextUnit,
        addReviewedUnits: [unitNum],
        lastMode: teachingMode,
      }),
    });
    if (r.ok) {
      const d = await r.json();
      if (d.progress) {
        onSelectLecture({ ...activeLecture, progress: d.progress });
      }
    }
  }

  async function startQuiz(count = 5) {
    if (!activeLecture) return;
    setQuizLoading(true);
    setQuizSubmitted(false);
    setQuizAnswers({});
    setFlashcards([]);
    setStatusError("");
    try {
      const r = await fetch("/api/assistant/lectures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quiz", fileId: activeLecture.fileId, count }),
      });
      const d = await r.json();
      if (!d.ok || !Array.isArray(d.data?.questions)) {
        setStatusError(d.message || (isAr ? "تعذر إنشاء الاختبار من المحاضرة." : "Failed to generate quiz."));
        return;
      }
      setQuizQuestions(d.data.questions);
    } finally {
      setQuizLoading(false);
    }
  }

  async function submitQuiz() {
    if (!activeLecture || !quizQuestions.length) return;
    setQuizSubmitted(true);
    const score = quizQuestions.reduce((acc, q, i) => (quizAnswers[i] === q.correctIndex ? acc + 1 : acc), 0);
    const total = quizQuestions.length;
    const nextStatus: LectureProgressStatus = score / total >= 0.8 ? "mastered" : "revision_completed";

    const r = await fetch("/api/assistant/lectures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "progress",
        fileId: activeLecture.fileId,
        status: nextStatus,
        quizScore: score,
        quizTotal: total,
      }),
    });
    if (r.ok) {
      const d = await r.json();
      if (d.progress) onSelectLecture({ ...activeLecture, progress: d.progress });
    }
  }

  async function loadFlashcards() {
    if (!activeLecture) return;
    setCardsLoading(true);
    setQuizQuestions([]);
    setFlippedMap({});
    setStatusError("");
    try {
      const r = await fetch("/api/assistant/lectures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "flashcards", fileId: activeLecture.fileId, count: 6 }),
      });
      const d = await r.json();
      if (!d.ok || !Array.isArray(d.data?.cards)) {
        setStatusError(d.message || (isAr ? "تعذر إنشاء البطاقات." : "Failed to generate flashcards."));
        return;
      }
      setFlashcards(d.data.cards);
    } finally {
      setCardsLoading(false);
    }
  }

  const subjectOptions = Array.from(
    new Map(lectures.map((l) => [l.subjectSlug, isAr && l.subjectNameAr ? l.subjectNameAr : l.subjectName])).entries()
  );

  const filtered = lectures.filter((l) => {
    if (subjectFilter && l.subjectSlug !== subjectFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        l.subjectName.toLowerCase().includes(q) ||
        (l.subjectNameAr || "").toLowerCase().includes(q) ||
        l.folderName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">
            🎓 {isAr ? "معلّم المحاضرات الذكي (Lecture Tutor)" : "AI Lecture Tutor & Document Understanding"}
          </h2>
          <p className="text-xs text-zinc-400">
            {isAr
              ? "اختر محاضرة من المنصة لاستخراج محتواها الحقيقي وشرحها صفحة بصفحة أو عمل اختبارات منها."
              : "Select any CS Lords file to extract its actual content, study page-by-page, and generate grounded quizzes."}
          </p>
        </div>
        <select
          value={teachingMode}
          onChange={(e) => onTeachingModeChange(e.target.value)}
          aria-label="Teaching Mode"
          className="rounded-xl border border-white/10 bg-[#05070B]/90 px-3 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#1E6EFF]"
        >
          <option value="simple">{isAr ? "💡 شرح مبسط (مصري)" : "💡 Simple Explanation"}</option>
          <option value="academic">{isAr ? "📘 شرح أكاديمي" : "📘 Academic Definition"}</option>
          <option value="full">{isAr ? "📖 شرح المحاضرة بالتسلسل" : "📖 Step-by-Step Lecture"}</option>
          <option value="summary">{isAr ? "📝 تلخيص منظم" : "📝 Structured Summary"}</option>
          <option value="difficult_concepts">{isAr ? "🧩 المفاهيم الصعبة" : "🧩 Difficult Concepts"}</option>
        </select>
      </div>

      {/* Filters */}
      <div className="mb-4 grid gap-2 sm:grid-cols-[200px_1fr]">
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3 py-2 text-xs text-white outline-none focus:border-[#1E6EFF]"
        >
          <option value="">{isAr ? "كل المواد" : "All Subjects"}</option>
          {subjectOptions.map(([slug, label]) => (
            <option key={slug} value={slug}>
              {label}
            </option>
          ))}
        </select>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? "ابحث عن محاضرة أو ملف..." : "Filter lectures or labs..."}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
      </div>

      {/* Active Lecture Workspace */}
      {activeLecture && (
        <div className="mb-5 rounded-2xl border border-[#1E6EFF]/40 bg-[#090D14]/90 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded bg-[#1E6EFF]/20 px-2 py-0.5 font-semibold text-[#3985FF]">
                  {isAr && activeLecture.subjectNameAr ? activeLecture.subjectNameAr : activeLecture.subjectName}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-zinc-300">{activeLecture.yearName}</span>
                <span className="rounded bg-white/10 px-2 py-0.5 uppercase text-zinc-300">
                  {activeLecture.format || "PDF/DOC"}
                </span>
                {activeLecture.ocrUsed && (
                  <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-300">
                    OCR
                  </span>
                )}
                <span className={`rounded border px-2 py-0.5 ${PROGRESS_BADGES[activeLecture.progress.status].cls}`}>
                  {isAr ? PROGRESS_BADGES[activeLecture.progress.status].ar : PROGRESS_BADGES[activeLecture.progress.status].en}
                </span>
              </div>

              <h3 className="mt-2 text-base font-bold text-white" dir="ltr">
                {activeLecture.title}
              </h3>

              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <span>
                  {isAr ? "الحالة:" : "Status:"}{" "}
                  <strong className={activeLecture.processingStatus === "ready" ? "text-emerald-400" : "text-amber-300"}>
                    {processingId === activeLecture.fileId ? (isAr ? "جاري التحليل..." : "Processing...") : activeLecture.processingStatus}
                  </strong>
                </span>
                {activeLecture.totalUnits > 0 && (
                  <span>
                    {activeLecture.totalUnits} {isAr ? "صفحة/شريحة" : "pages/slides"}
                  </span>
                )}
                <span>
                  {isAr ? "آخر جزء:" : "Current:"} #{activeLecture.progress.current_unit_number}
                </span>
                <a
                  href={activeLecture.platformHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#3985FF] hover:underline"
                >
                  {isAr ? "فتح الملف الأصلي ↗" : "Original File ↗"}
                </a>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={processingId === activeLecture.fileId}
                onClick={() => processLecture(activeLecture, true)}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                ↻ {isAr ? "تحديث" : "Re-process"}
              </button>
              <button
                type="button"
                onClick={() => markUnitReviewed(activeLecture.progress.current_unit_number || 1)}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                ✓ {isAr ? "تمت مراجعة الجزء الحالي" : "Mark Section Reviewed"}
              </button>
            </div>
          </div>

          {statusError && (
            <div className="mt-3 rounded-xl border border-[#FF2828]/40 bg-[#FF2828]/10 px-3 py-2 text-xs text-red-200">
              {statusError}
            </div>
          )}

          {/* Suggested Lecture Prompts & Actions */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onAskInChat(
                  isAr
                    ? `اشرحلي محاضرة "${activeLecture.title}" خطوة بخطوة بأسلوب ${teachingMode}.`
                    : `Explain the lecture "${activeLecture.title}" step by step.`,
                  activeLecture
                )
              }
              className="rounded-lg bg-[#1E6EFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3985FF]"
            >
              {isAr ? "اشرح المحاضرة دي" : "Explain this lecture"}
            </button>
            <button
              type="button"
              onClick={() =>
                onAskInChat(
                  isAr ? `لخصلي محاضرة "${activeLecture.title}" مع ذكر أرقام الصفحات.` : `Summarize "${activeLecture.title}" with page references.`,
                  activeLecture
                )
              }
              className="glass-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#1E6EFF]/60"
            >
              {isAr ? "لخّص المحاضرة" : "Summarize"}
            </button>
            <button
              type="button"
              onClick={() =>
                onAskInChat(
                  isAr
                    ? `كمل شرح "${activeLecture.title}" من الصفحة/الشريحة رقم ${activeLecture.progress.current_unit_number || 1}.`
                    : `Continue explaining "${activeLecture.title}" from page/slide ${activeLecture.progress.current_unit_number || 1}.`,
                  activeLecture
                )
              }
              className="glass-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#1E6EFF]/60"
            >
              {isAr ? "كمل من آخر جزء" : "Continue where I stopped"}
            </button>
            <button
              type="button"
              onClick={() =>
                onAskInChat(
                  isAr
                    ? `إيه أهم موضوعات الامتحان في محاضرة "${activeLecture.title}"؟`
                    : `What are the most important exam topics in "${activeLecture.title}"?`,
                  activeLecture
                )
              }
              className="glass-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#1E6EFF]/60"
            >
              {isAr ? "أهم نقاط الامتحان" : "Important Exam Topics"}
            </button>
            <button
              type="button"
              onClick={() =>
                onAskInChat(
                  isAr
                    ? `اعملي 20 سؤال MCQ بالإجابات والشرح من محاضرة "${activeLecture.title}".`
                    : `Give me 20 MCQs with answers and explanations from "${activeLecture.title}".`,
                  activeLecture
                )
              }
              className="glass-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#1E6EFF]/60"
            >
              {isAr ? "20 سؤال MCQ" : "20 MCQs"}
            </button>
            <button
              type="button"
              disabled={quizLoading}
              onClick={() => startQuiz(5)}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              {quizLoading ? "..." : isAr ? "📝 اختبار تفاعلي" : "📝 Interactive Quiz"}
            </button>
            <button
              type="button"
              disabled={cardsLoading}
              onClick={loadFlashcards}
              className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
            >
              {cardsLoading ? "..." : isAr ? "🗂️ Flashcards" : "🗂️ Flashcards"}
            </button>
          </div>

          {/* Specific Page/Slide Explain */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = Math.max(1, Number(pageInput) || 1);
              onAskInChat(
                isAr
                  ? `اشرحلي صفحة/سلايد رقم ${num} بالتفصيل من محاضرة "${activeLecture.title}" ولو فيها رسمة اشرحها.`
                  : `Explain page/slide ${num} in detail from "${activeLecture.title}", including any diagrams.`,
                activeLecture
              );
            }}
            className="mt-3 flex flex-wrap items-center gap-2 text-xs"
          >
            <span className="text-zinc-400">{isAr ? "اشرح صفحة/سلايد معين:" : "Explain specific page/slide:"}</span>
            <input
              type="number"
              min="1"
              max={activeLecture.totalUnits || 500}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-20 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-white outline-none focus:border-[#1E6EFF]"
            />
            <button type="submit" className="rounded-lg bg-white/10 px-3 py-1 font-semibold text-white hover:bg-white/20">
              {isAr ? "اشرح الصفحة" : "Explain Page"}
            </button>
          </form>

          {/* Lecture Outline */}
          {activeLecture.outline?.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {isAr ? "محتويات المحاضرة (Outline)" : "Lecture Outline"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeLecture.outline.map((sec) => (
                  <button
                    key={sec.index}
                    type="button"
                    onClick={() =>
                      onAskInChat(
                        isAr
                          ? `اشرحلي الجزء الخاص بـ "${sec.title}" (${sec.unitLabel}) من محاضرة "${activeLecture.title}".`
                          : `Explain "${sec.title}" (${sec.unitLabel}) from "${activeLecture.title}".`,
                        activeLecture
                      )
                    }
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-start text-[11px] text-zinc-200 hover:border-[#1E6EFF]/60"
                  >
                    <span className="text-[#3985FF]">{sec.unitLabel}:</span> {sec.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Quiz Area */}
          {quizQuestions.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">{isAr ? "اختبار سريع على المحاضرة" : "Lecture Comprehension Quiz"}</h4>
                {quizSubmitted && (
                  <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                    {quizQuestions.filter((q, i) => quizAnswers[i] === q.correctIndex).length} / {quizQuestions.length}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-3">
                {quizQuestions.map((q, qi) => (
                  <div key={qi} className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs">
                    <div className="mb-2 font-semibold text-white">
                      {qi + 1}. {q.question}{" "}
                      <span className="text-[10px] text-[#3985FF]">({q.sourceRef})</span>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, oi) => {
                        const selected = quizAnswers[qi] === oi;
                        const correct = quizSubmitted && oi === q.correctIndex;
                        const wrong = quizSubmitted && selected && oi !== q.correctIndex;
                        return (
                          <button
                            key={oi}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() => setQuizAnswers((p) => ({ ...p, [qi]: oi }))}
                            className={`rounded-lg border px-3 py-2 text-start transition ${
                              correct
                                ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                                : wrong
                                  ? "border-[#FF2828] bg-[#FF2828]/20 text-red-200"
                                  : selected
                                    ? "border-[#1E6EFF] bg-[#1E6EFF]/20 text-white"
                                    : "border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <p className="mt-2 text-[11px] text-zinc-300">
                        <strong className="text-[#3985FF]">{isAr ? "التفسير:" : "Explanation:"}</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {!quizSubmitted && (
                <button
                  type="button"
                  onClick={submitQuiz}
                  className="mt-3 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {isAr ? "تصحيح وحفظ النتيجة" : "Submit & Verify Mastery"}
                </button>
              )}
            </div>
          )}

          {/* Flashcards Area */}
          {flashcards.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <h4 className="mb-3 text-sm font-bold text-white">
                {isAr ? "بطاقات المراجعة (اضغط لقلب البطاقة)" : "Study Flashcards (Click to Flip)"}
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {flashcards.map((c, idx) => {
                  const flipped = !!flippedMap[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFlippedMap((p) => ({ ...p, [idx]: !p[idx] }))}
                      className="glass-card flex min-h-[110px] flex-col justify-between p-3.5 text-start transition hover:border-[#1E6EFF]/60"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#3985FF]">
                        <span>{flipped ? (isAr ? "الإجابة" : "Answer") : isAr ? "السؤال" : "Question"}</span>
                        <span>{c.sourceRef}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-white">{flipped ? c.back : c.front}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lecture Files List */}
      {loadingList ? (
        <p className="py-10 text-center text-sm text-zinc-400">{isAr ? "جاري تحميل قائمة المحاضرات..." : "Loading lectures..."}</p>
      ) : !filtered.length ? (
        <p className="py-10 text-center text-sm text-zinc-400">{isAr ? "لا توجد محاضرات مطابقة." : "No matching lectures."}</p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {filtered.slice(0, 60).map((item) => {
            const isSelected = activeLecture?.fileId === item.fileId;
            const pBadge = PROGRESS_BADGES[item.progress.status];
            return (
              <div
                key={item.fileId}
                className={`glass-card flex flex-col justify-between gap-2 p-3.5 ${
                  isSelected ? "border-[#1E6EFF] bg-[#1E6EFF]/10" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className="text-[#3985FF]">
                      {isAr && item.subjectNameAr ? item.subjectNameAr : item.subjectName} • {item.folderName}
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 ${pBadge.cls}`}>{isAr ? pBadge.ar : pBadge.en}</span>
                  </div>
                  <div className="mt-1 truncate text-sm font-semibold text-white" dir="ltr">
                    {item.title}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={processingId === item.fileId}
                    onClick={() => processLecture(item)}
                    className="rounded-lg bg-[#1E6EFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3985FF] disabled:opacity-50"
                  >
                    {processingId === item.fileId
                      ? isAr
                        ? "جاري الفتح..."
                        : "Loading..."
                      : item.processingStatus === "ready"
                        ? isAr
                          ? "دراسة المحاضرة"
                          : "Study Lecture"
                        : isAr
                          ? "تحليل ودراسة"
                          : "Process & Study"}
                  </button>
                  <a
                    href={item.platformHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-zinc-400 hover:text-white"
                  >
                    {isAr ? "الرابط الأصلي ↗" : "Open ↗"}
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
