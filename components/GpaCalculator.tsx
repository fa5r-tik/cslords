"use client";
import { useEffect, useState } from "react";

type Course = {
  id: string;
  title: string;
  hours: number;
  grade: string;
  isRetake: boolean;
};

const GRADE_POINTS: Record<string, number> = {
  "A+": 4.0, A: 3.7, "A-": 3.4,
  "B+": 3.2, B: 3.0, "B-": 2.8,
  "C+": 2.6, C: 2.4, "C-": 2.2,
  "D+": 2.0, D: 1.5, "D-": 1.0,
  F: 0.0,
};

const GRADE_OPTIONS = [
  ["A+", "A+ (≥96%)"],
  ["A", "A (92–95%)"],
  ["A-", "A- (88–91%)"],
  ["B+", "B+ (84–87%)"],
  ["B", "B (80–83%)"],
  ["B-", "B- (76–79%)"],
  ["C+", "C+ (72–75%)"],
  ["C", "C (68–71%)"],
  ["C-", "C- (64–67%)"],
  ["D+", "D+ (60–63%)"],
  ["D", "D (55–59%)"],
  ["D-", "D- (50–54%)"],
  ["F", "F (<50%)"],
  ["I", "Incomplete (I)"],
  ["W", "Withdrawn (W)"],
];

function getGpaColor(gpa: number) {
  if (gpa >= 3.5) return "#10b981";
  if (gpa >= 3.0) return "#3b82f6";
  if (gpa >= 2.5) return "#06b6d4";
  if (gpa >= 2.0) return "#eab308";
  if (gpa >= 1.0) return "#f97316";
  return "#ef4444";
}

export default function GpaCalculator() {
  const [prevCgpa, setPrevCgpa] = useState("");
  const [prevAttemptedHours, setPrevAttemptedHours] = useState("");
  const [prevPassedHours, setPrevPassedHours] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("acu_gpa_data");
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.prevCgpa !== undefined) setPrevCgpa(d.prevCgpa);
      if (d.prevAttemptedHours !== undefined) setPrevAttemptedHours(String(d.prevAttemptedHours));
      if (d.prevPassedHours !== undefined) setPrevPassedHours(d.prevPassedHours);
      if (Array.isArray(d.courses) && d.courses.length) {
        setCourses(d.courses.map((c: Course, i: number) => ({ ...c, id: c.id || String(i + 1), hours: Number(c.hours) || 3 })));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("acu_gpa_data", JSON.stringify({ prevCgpa, prevAttemptedHours, prevPassedHours, courses }));
    } catch {
      // ignore
    }
  }, [prevCgpa, prevAttemptedHours, prevPassedHours, courses]);

  let termPoints = 0;
  let termHours = 0;
  let nonRetakeTermHours = 0;
  let newPassedHours = 0;

  for (const c of courses) {
    if (c.grade === "I" || c.grade === "W") continue;
    let pts = GRADE_POINTS[c.grade] ?? 0;
    if (c.isRetake && pts > 3.0) pts = 3.0;
    termPoints += pts * c.hours;
    termHours += c.hours;
    if (!c.isRetake) nonRetakeTermHours += c.hours;
    if (pts > 0) newPassedHours += c.hours;
  }

  const prevGpaNum = parseFloat(prevCgpa) || 0;
  const prevAttNum = parseFloat(prevAttemptedHours) || 0;
  const prevPassNum = parseFloat(prevPassedHours) || 0;

  const termGpa = termHours > 0 ? termPoints / termHours : 0;
  const combinedHours = prevAttNum + nonRetakeTermHours;
  const cgpa = combinedHours > 0 ? (prevGpaNum * prevAttNum + termPoints) / combinedHours : 0;
  const totalPassed = prevPassNum + newPassedHours;

  let standing = "Very Weak (Warning)";
  if (cgpa >= 3.5) standing = "Excellent";
  else if (cgpa >= 3.0) standing = "Very Good";
  else if (cgpa >= 2.5) standing = "Good";
  else if (cgpa >= 2.0) standing = "Acceptable";
  else if (cgpa >= 1.0) standing = "Weak (Warning)";

  let level = "Year 1";
  if (totalPassed >= 99) level = "Year 4";
  else if (totalPassed >= 63) level = "Year 3";
  else if (totalPassed >= 28) level = "Year 2";

  const maxLoad = cgpa >= 3.0 ? 21 : cgpa >= 2.0 ? 18 : cgpa >= 1.0 ? 15 : 12;
  const pct = Math.min(Math.max((cgpa / 4.0) * 100, 0), 100);
  const cgpaColor = getGpaColor(cgpa);

  return (
    <div className="flex flex-col gap-5" dir="ltr">
      {/* Previous Academic Record */}
      <div className="glass p-5">
        <h2 className="mb-4 border-b border-white/10 pb-2 text-base font-bold">Previous Academic Record</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="opacity-70">Cumulative GPA (CGPA)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="4"
              value={prevCgpa}
              onChange={(e) => setPrevCgpa(e.target.value)}
              placeholder="e.g. 2.37"
              className="rounded-lg bg-black/60 p-2.5 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="opacity-70">Completed Term Baseline</span>
            <select
              value={prevAttemptedHours}
              onChange={(e) => setPrevAttemptedHours(e.target.value)}
              className="rounded-lg bg-black/60 p-2.5 text-sm"
            >
              <option value="">-- Select Completed Term --</option>
              <option value="0">Year 1 - Starting S1 (0 Hours)</option>
              <option value="17">Completed Semester 1 (17 Hours)</option>
              <option value="34">Completed Year 1 / S2 (34 Hours)</option>
              <option value="51">Completed Semester 3 (51 Hours)</option>
              <option value="69">Completed Year 2 / S4 (69 Hours)</option>
              <option value="87">Completed Semester 5 (87 Hours)</option>
              <option value="105">Completed Year 3 / S6 (105 Hours)</option>
              <option value="123">Completed Semester 7 (123 Hours)</option>
              <option value="138">Completed Year 4 / S8 (138 Hours)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="opacity-70">Passed Credit Hours</span>
            <input
              type="number"
              min="0"
              max="138"
              value={prevPassedHours}
              onChange={(e) => setPrevPassedHours(e.target.value)}
              placeholder="e.g. 28"
              className="rounded-lg bg-black/60 p-2.5 text-sm"
            />
          </label>
        </div>
      </div>

      {/* Current Semester Courses */}
      <div className="glass p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
          <h2 className="text-base font-bold">Current Semester Courses</h2>
          <div className="flex items-center gap-2 text-xs">
            {savedToast && <span className="font-semibold text-emerald-400">✓ Saved!</span>}
            <button
              type="button"
              onClick={() => {
                setSavedToast(true);
                setTimeout(() => setSavedToast(false), 1800);
              }}
              className="rounded-lg bg-sky-500/20 px-3 py-1.5 font-semibold text-sky-300 hover:bg-sky-500/30"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("acu_gpa_data");
                setPrevCgpa("");
                setPrevAttemptedHours("");
                setPrevPassedHours("");
                setCourses([]);
              }}
              className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {courses.map((c) => (
            <div key={c.id} className="grid grid-cols-2 items-center gap-2 rounded-lg bg-black/40 p-2.5 sm:grid-cols-[2fr_1fr_1.4fr_auto_auto]">
              <input
                type="text"
                value={c.title}
                onChange={(e) => setCourses(courses.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)))}
                placeholder="Course Title (Optional)"
                className="col-span-2 rounded-lg bg-black/60 p-2 text-sm sm:col-span-1"
              />
              <select
                value={c.hours}
                onChange={(e) => setCourses(courses.map((x) => (x.id === c.id ? { ...x, hours: Number(e.target.value) } : x)))}
                className="rounded-lg bg-black/60 p-2 text-sm"
              >
                <option value={3}>3 Credits</option>
                <option value={2}>2 Credits</option>
                <option value={1}>1 Credit</option>
              </select>
              <select
                value={c.grade}
                onChange={(e) => setCourses(courses.map((x) => (x.id === c.id ? { ...x, grade: e.target.value } : x)))}
                className="rounded-lg bg-black/60 p-2 text-sm"
              >
                {GRADE_OPTIONS.map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs opacity-80">
                <input
                  type="checkbox"
                  checked={c.isRetake}
                  onChange={(e) => setCourses(courses.map((x) => (x.id === c.id ? { ...x, isRetake: e.target.checked } : x)))}
                />
                Retake
              </label>
              <button
                type="button"
                onClick={() => setCourses(courses.filter((x) => x.id !== c.id))}
                className="rounded px-2 py-1 text-xs text-red-400 hover:bg-red-500/20"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCourses([...courses, { id: crypto.randomUUID(), title: "", hours: 3, grade: "A+", isRetake: false }])}
          className="mt-3 w-full rounded-lg border border-dashed border-white/20 py-2.5 text-sm opacity-80 transition hover:border-sky-400 hover:opacity-100"
        >
          + Add Course
        </button>
      </div>

      {/* Performance Overview */}
      <div className="glass p-5">
        <h2 className="mb-4 border-b border-white/10 pb-2 text-base font-bold">Academic Performance Overview</h2>
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-black/60 p-4 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-60">Semester GPA</div>
            <div className="mt-1.5 text-3xl font-black" style={{ color: getGpaColor(termGpa) }}>{termGpa.toFixed(2)}</div>
            <div className="mt-1 text-xs opacity-70">{termHours} Credits</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-black/60 p-4 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-60">Cumulative GPA</div>
            <div className="mt-1.5 text-3xl font-black" style={{ color: cgpaColor }}>{cgpa.toFixed(2)}</div>
            <div className="mt-1 text-xs font-semibold" style={{ color: cgpaColor }}>{standing}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-black/60 p-4 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-60">Total Passed</div>
            <div className="mt-1.5 text-3xl font-black">{totalPassed}</div>
            <div className="mt-1 text-xs opacity-70">{level}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-black/60 p-4 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-60">Next Term Cap</div>
            <div className="mt-1.5 text-3xl font-black">{maxLoad}</div>
            <div className="mt-1 text-xs opacity-70">Max Credits</div>
          </div>
        </div>

        {/* Spectrum Bar */}
        <div className="rounded-xl bg-black/40 p-4">
          <div className="mb-6 flex justify-between text-xs opacity-75">
            <span>Academic Performance Spectrum</span>
            <span className="font-bold">{cgpa.toFixed(2)} / 4.00</span>
          </div>
          <div className="relative h-2.5 rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-emerald-500">
            <div
              className="absolute -top-1.5 h-5 w-5 -translate-x-1/2 rounded-full border-2 border-black bg-white shadow-lg transition-all duration-300"
              style={{ left: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[10px] opacity-55">
            <span>0.0 (F)</span>
            <span>1.0 (D-)</span>
            <span>2.0 (D+)</span>
            <span>2.5 (Good)</span>
            <span>3.0 (V.Good)</span>
            <span>3.5 (Excel)</span>
            <span>4.0</span>
          </div>
        </div>
      </div>
    </div>
  );
}
