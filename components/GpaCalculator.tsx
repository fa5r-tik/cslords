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

const GRADE_PILLS = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F", "I", "W"];

function getGpaColor(gpa: number) {
  if (gpa >= 3.5) return "#10b981";
  if (gpa >= 3.0) return "#1E6EFF";
  if (gpa >= 2.5) return "#06b6d4";
  if (gpa >= 2.0) return "#eab308";
  if (gpa >= 1.0) return "#f97316";
  return "#FF2828";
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
      if (Array.isArray(d.courses)) {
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

  const hasData = prevCgpa !== "" || prevAttemptedHours !== "" || prevPassedHours !== "" || courses.length > 0;
  const termGpa = termHours > 0 ? termPoints / termHours : 0;
  const combinedHours = prevAttNum + nonRetakeTermHours;
  const cgpa = combinedHours > 0 ? (prevGpaNum * prevAttNum + termPoints) / combinedHours : 0;
  const totalPassed = prevPassNum + newPassedHours;

  let standing = "Enter Data";
  if (hasData) {
    if (cgpa >= 3.5) standing = "Excellent";
    else if (cgpa >= 3.0) standing = "Very Good";
    else if (cgpa >= 2.5) standing = "Good";
    else if (cgpa >= 2.0) standing = "Acceptable";
    else if (cgpa >= 1.0) standing = "Weak (Warning)";
    else standing = "Very Weak (Warning)";
  }

  let level = "Year 1";
  if (totalPassed >= 99) level = "Year 4";
  else if (totalPassed >= 63) level = "Year 3";
  else if (totalPassed >= 28) level = "Year 2";

  const maxLoad = cgpa >= 3.0 ? 21 : cgpa >= 2.0 ? 18 : cgpa >= 1.0 ? 15 : 12;
  const cgpaColor = hasData ? getGpaColor(cgpa) : "#64748b";
  const termColor = termHours > 0 ? getGpaColor(termGpa) : "#64748b";

  const mainRadius = 64;
  const mainCirc = 2 * Math.PI * mainRadius;
  const mainOffset = mainCirc - (Math.min(Math.max(cgpa / 4.0, 0), 1) * mainCirc);

  const subRadius = 32;
  const subCirc = 2 * Math.PI * subRadius;
  const subOffset = subCirc - (Math.min(Math.max(termGpa / 4.0, 0), 1) * subCirc);

  return (
    <div className="relative pb-20" dir="ltr">
      <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
        {/* LEFT: Sticky HUD Panel */}
        <aside className="sticky top-4 z-20 rounded-2xl border border-[#1E6EFF]/30 bg-[#05060F]/90 p-5 shadow-[0_0_30px_rgba(30,110,255,0.12)] backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#1E6EFF]">GPA Command HUD</span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{ color: cgpaColor, backgroundColor: `${cgpaColor}20`, border: `1px solid ${cgpaColor}50` }}
            >
              {standing}
            </span>
          </div>

          <div className="flex items-center justify-around gap-4 py-2 lg:flex-col">
            {/* Primary Cumulative GPA Ring */}
            <div className="relative flex items-center justify-center">
              <svg width="156" height="156" className="-rotate-90">
                <circle cx="78" cy="78" r={mainRadius} stroke="rgba(255,255,255,0.08)" strokeWidth="10" fill="none" />
                <circle
                  cx="78"
                  cy="78"
                  r={mainRadius}
                  stroke={cgpaColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={mainCirc}
                  strokeDashoffset={hasData ? mainOffset : mainCirc}
                  style={{ transition: "stroke-dashoffset 0.5s ease, stroke 0.3s ease", filter: `drop-shadow(0 0 8px ${cgpaColor}80)` }}
                />
              </svg>
              <div className="absolute text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wider opacity-60">Cumulative</div>
                <div className="text-3xl font-black tracking-tight" style={{ color: cgpaColor }}>
                  {hasData ? cgpa.toFixed(2) : "—"}
                </div>
                <div className="text-[10px] opacity-50">/ 4.00</div>
              </div>
            </div>

            {/* Secondary Semester GPA Ring */}
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 lg:w-full lg:justify-between">
              <div className="relative flex items-center justify-center">
                <svg width="76" height="76" className="-rotate-90">
                  <circle cx="38" cy="38" r={subRadius} stroke="rgba(255,255,255,0.08)" strokeWidth="6" fill="none" />
                  <circle
                    cx="38"
                    cy="38"
                    r={subRadius}
                    stroke={termColor}
                    strokeWidth="6"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={subCirc}
                    strokeDashoffset={termHours > 0 ? subOffset : subCirc}
                    style={{ transition: "stroke-dashoffset 0.4s ease" }}
                  />
                </svg>
                <span className="absolute text-sm font-extrabold" style={{ color: termColor }}>
                  {termHours > 0 ? termGpa.toFixed(2) : "—"}
                </span>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase opacity-60">Semester GPA</div>
                <div className="text-xs font-bold text-white/90">{termHours} Credits</div>
              </div>
            </div>
          </div>

          {/* Compact Stat Chips */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-white/10 bg-black/50 p-2">
              <div className="text-[10px] uppercase opacity-55">Passed</div>
              <div className="text-sm font-extrabold">{hasData ? totalPassed : "—"}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/50 p-2">
              <div className="text-[10px] uppercase opacity-55">Level</div>
              <div className="text-sm font-extrabold">{hasData ? level : "—"}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/50 p-2">
              <div className="text-[10px] uppercase opacity-55">Next Cap</div>
              <div className="text-sm font-extrabold">{hasData ? maxLoad : "—"}</div>
            </div>
          </div>
        </aside>

        {/* RIGHT: Profile Strip & Courses */}
        <div className="flex flex-col gap-5">
          {/* Compact Horizontal Profile Strip */}
          <div className="rounded-2xl border border-white/10 bg-[#05060F]/80 p-4 backdrop-blur-md">
            <div className="mb-3 text-xs font-bold uppercase tracking-wider text-white/70">Previous Academic Profile</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-65">Previous CGPA</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="4"
                  value={prevCgpa}
                  onChange={(e) => setPrevCgpa(e.target.value)}
                  placeholder="e.g. 2.75"
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-65">Completed Term</span>
                <select
                  value={prevAttemptedHours}
                  onChange={(e) => setPrevAttemptedHours(e.target.value)}
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                >
                  <option value="">-- Select Term --</option>
                  <option value="0">Year 1 - Starting S1 (0h)</option>
                  <option value="17">Completed S1 (17h)</option>
                  <option value="34">Completed Year 1 / S2 (34h)</option>
                  <option value="51">Completed S3 (51h)</option>
                  <option value="69">Completed Year 2 / S4 (69h)</option>
                  <option value="87">Completed S5 (87h)</option>
                  <option value="105">Completed Year 3 / S6 (105h)</option>
                  <option value="123">Completed S7 (123h)</option>
                  <option value="138">Completed Year 4 / S8 (138h)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-65">Passed Hours</span>
                <input
                  type="number"
                  min="0"
                  max="138"
                  value={prevPassedHours}
                  onChange={(e) => setPrevPassedHours(e.target.value)}
                  placeholder="e.g. 34"
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                />
              </label>
            </div>
          </div>

          {/* Current Semester Courses */}
          <div className="rounded-2xl border border-white/10 bg-[#05060F]/80 p-4 backdrop-blur-md">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white/70">Current Semester Courses ({courses.length})</span>
              <div className="flex items-center gap-2">
                {savedToast && <span className="text-xs font-bold text-emerald-400">✓ Saved!</span>}
                <button
                  type="button"
                  onClick={() => {
                    setSavedToast(true);
                    setTimeout(() => setSavedToast(false), 1800);
                  }}
                  className="rounded-lg bg-[#1E6EFF] px-3 py-1 text-xs font-bold text-white transition hover:opacity-90"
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
                  className="rounded-lg bg-[#FF2828]/20 px-3 py-1 text-xs font-bold text-[#FF2828] transition hover:bg-[#FF2828]/30"
                >
                  Reset
                </button>
              </div>
            </div>

            {!courses.length && (
              <p className="py-8 text-center text-sm opacity-60">No courses added yet. Click &quot;+ Add Course&quot; below to start.</p>
            )}

            <div className="flex flex-col gap-3">
              {courses.map((c) => (
                <div key={c.id} className="rounded-xl border border-white/10 bg-black/50 p-3 transition hover:border-[#1E6EFF]/40">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={c.title}
                      onChange={(e) => setCourses(courses.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)))}
                      placeholder="Course Name (Optional)"
                      className="min-w-[160px] flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-sm outline-none focus:border-[#1E6EFF]"
                    />
                    {/* Credit Hours Stepper */}
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 px-2 py-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, hours: Math.max(1, x.hours - 1) } : x)))}
                        className="px-1.5 font-bold opacity-70 hover:opacity-100"
                      >
                        −
                      </button>
                      <span className="min-w-[46px] text-center font-semibold">{c.hours} Cr</span>
                      <button
                        type="button"
                        onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, hours: Math.min(3, x.hours + 1) } : x)))}
                        className="px-1.5 font-bold opacity-70 hover:opacity-100"
                      >
                        +
                      </button>
                    </div>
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
                      className="rounded px-2 py-1 text-xs text-[#FF2828] hover:bg-[#FF2828]/15"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Tappable Grade Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {GRADE_PILLS.map((g) => {
                      const active = c.grade === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, grade: g } : x)))}
                          className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                            active
                              ? "bg-[#1E6EFF] text-white shadow-[0_0_12px_rgba(30,110,255,0.6)]"
                              : "bg-white/5 text-white/70 hover:bg-white/15"
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCourses([...courses, { id: crypto.randomUUID(), title: "", hours: 3, grade: "A+", isRetake: false }])}
              className="mt-4 w-full rounded-xl border border-dashed border-[#1E6EFF]/50 bg-[#1E6EFF]/10 py-3 text-sm font-bold text-[#1E6EFF] transition hover:bg-[#1E6EFF]/20"
            >
              + Add Course
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
