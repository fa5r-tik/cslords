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

const GRADE_PILLS = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F", "P", "I", "W"];

const TERMS = [
  { id: "S0", label: "Start", plan: 0, year: 0 },
  { id: "S1", label: "S1", plan: 17, year: 1 },
  { id: "S2", label: "S2", plan: 34, year: 1 },
  { id: "S3", label: "S3", plan: 51, year: 2 },
  { id: "S4", label: "S4", plan: 69, year: 2 },
  { id: "S5", label: "S5", plan: 87, year: 3 },
  { id: "S6", label: "S6", plan: 105, year: 3 },
  { id: "S7", label: "S7", plan: 123, year: 4 },
  { id: "S8", label: "S8", plan: 138, year: 4 },
];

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
  const [selectedTerm, setSelectedTerm] = useState<string>("");
  const [gpaHours, setGpaHours] = useState("");
  const [earnedHours, setEarnedHours] = useState("");
  const [userEditedHours, setUserEditedHours] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("acu_gpa_data");
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.prevCgpa !== undefined) setPrevCgpa(d.prevCgpa);
      if (d.selectedTerm !== undefined) setSelectedTerm(d.selectedTerm);
      if (d.gpaHours !== undefined) setGpaHours(String(d.gpaHours));
      if (d.earnedHours !== undefined) setEarnedHours(String(d.earnedHours));
      if (d.userEditedHours !== undefined) setUserEditedHours(Boolean(d.userEditedHours));
      if (Array.isArray(d.courses)) {
        setCourses(d.courses.map((c: Course, i: number) => ({ ...c, id: c.id || String(i + 1), hours: Number(c.hours) || 3 })));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "acu_gpa_data",
        JSON.stringify({ prevCgpa, selectedTerm, gpaHours, earnedHours, userEditedHours, courses })
      );
    } catch {
      // ignore
    }
  }, [prevCgpa, selectedTerm, gpaHours, earnedHours, userEditedHours, courses]);

  function selectTerm(termId: string, planHours: number) {
    setSelectedTerm(termId);
    if (!userEditedHours) {
      setGpaHours(String(planHours));
      setEarnedHours(String(planHours));
    }
  }

  let termPoints = 0;
  let termGpaHours = 0;
  let nonRetakeTermGpaHours = 0;
  let newPassedHours = 0;

  for (const c of courses) {
    if (c.grade === "I" || c.grade === "W") continue;
    if (c.grade === "P") {
      newPassedHours += c.hours;
      continue;
    }
    let pts = GRADE_POINTS[c.grade] ?? 0;
    if (c.isRetake && pts > 3.0) pts = 3.0;
    termPoints += pts * c.hours;
    termGpaHours += c.hours;
    if (!c.isRetake) nonRetakeTermGpaHours += c.hours;
    if (pts > 0) newPassedHours += c.hours;
  }

  const prevGpaNum = parseFloat(prevCgpa) || 0;
  const gpaHoursNum = parseFloat(gpaHours) || 0;
  const earnedHoursNum = parseFloat(earnedHours) || 0;

  // Validation
  const cgpaInvalid = prevCgpa !== "" && (prevGpaNum < 0 || prevGpaNum > 4);
  const hoursNegative = (gpaHours !== "" && gpaHoursNum < 0) || (earnedHours !== "" && earnedHoursNum < 0);
  const earnedExceedsGpa = gpaHours !== "" && earnedHours !== "" && earnedHoursNum > gpaHoursNum;

  const hasData = prevCgpa !== "" || gpaHours !== "" || earnedHours !== "" || courses.length > 0;
  const termGpa = termGpaHours > 0 ? termPoints / termGpaHours : 0;
  const combinedGpaHours = gpaHoursNum + nonRetakeTermGpaHours;
  const cgpa = combinedGpaHours > 0 ? (prevGpaNum * gpaHoursNum + termPoints) / combinedGpaHours : 0;
  const totalPassed = earnedHoursNum + newPassedHours;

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
  const maxLoadReason =
    cgpa >= 3.0 ? "CGPA ≥ 3.0" : cgpa >= 2.0 ? "CGPA ≥ 2.0" : cgpa >= 1.0 ? "CGPA ≥ 1.0" : "CGPA < 1.0";

  const cgpaColor = hasData ? getGpaColor(cgpa) : "#64748b";
  const termColor = termGpaHours > 0 ? getGpaColor(termGpa) : "#64748b";

  const mainRadius = 64;
  const mainCirc = 2 * Math.PI * mainRadius;
  const mainOffset = mainCirc - Math.min(Math.max(cgpa / 4.0, 0), 1) * mainCirc;

  const subRadius = 32;
  const subCirc = 2 * Math.PI * subRadius;
  const subOffset = subCirc - Math.min(Math.max(termGpa / 4.0, 0), 1) * subCirc;

  return (
    <div className="relative pb-10" dir="ltr">
      <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
        {/* LEFT: Sticky HUD Panel (sticky on desktop only so mobile scrolling stays unobstructed) */}
        <aside className="z-20 rounded-2xl border border-[#1E6EFF]/30 bg-[#05060F]/90 p-5 shadow-[0_0_30px_rgba(30,110,255,0.12)] backdrop-blur-xl lg:sticky lg:top-4">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#1E6EFF]">GPA Command HUD</span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{ color: cgpaColor, backgroundColor: `${cgpaColor}20`, border: `1px solid ${cgpaColor}50` }}
            >
              {standing}
            </span>
          </div>

          <div className="flex flex-col items-center justify-around gap-4 py-2 sm:flex-row lg:flex-col">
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
                    strokeDashoffset={termGpaHours > 0 ? subOffset : subCirc}
                    style={{ transition: "stroke-dashoffset 0.4s ease" }}
                  />
                </svg>
                <span className="absolute text-sm font-extrabold" style={{ color: termColor }}>
                  {termGpaHours > 0 ? termGpa.toFixed(2) : "—"}
                </span>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase opacity-60">Semester GPA</div>
                <div className="text-xs font-bold text-white/90">{termGpaHours} GPA Credits</div>
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-white/10 bg-black/50 p-2">
              <div className="text-[10px] uppercase opacity-55">Passed</div>
              <div className="text-sm font-extrabold">{hasData ? totalPassed : "—"}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/50 p-2">
              <div className="text-[10px] uppercase opacity-55">Level</div>
              <div className="text-sm font-extrabold">{hasData ? level : "—"}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/50 p-2" title={`Max ${maxLoad} credits — ${maxLoadReason}`}>
              <div className="text-[10px] uppercase opacity-55">Next Cap</div>
              <div className="text-sm font-extrabold">{hasData ? maxLoad : "—"}</div>
              {hasData && <div className="text-[9px] opacity-55">{maxLoadReason}</div>}
            </div>
          </div>
        </aside>

        {/* RIGHT: Profile Strip & Courses */}
        <div className="flex flex-col gap-5">
          {/* Previous Academic Profile */}
          <div className="rounded-2xl border border-white/10 bg-[#05060F]/80 p-4 backdrop-blur-md">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white/70">Previous Academic Profile</span>
              {hasData && (
                <span className="text-[11px] text-sky-300">
                  Baseline: {prevGpaNum.toFixed(2)} CGPA · {gpaHoursNum} GPA h · {earnedHoursNum} earned h
                </span>
              )}
            </div>

            {/* Visual Term Stepper */}
            <div className="mb-4" role="radiogroup" aria-label="Completed Term">
              <div className="mb-2 text-[11px] opacity-65">Completed Term (optional plan suggestion)</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedTerm === "S0"}
                  onClick={() => selectTerm("S0", 0)}
                  className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    selectedTerm === "S0"
                      ? "bg-[#1E6EFF] text-white shadow-[0_0_12px_rgba(30,110,255,0.6)]"
                      : "border border-white/10 bg-black/50 text-white/75 hover:bg-white/10"
                  }`}
                >
                  {selectedTerm === "S0" ? "✓ " : ""}Start
                </button>
                {[1, 2, 3, 4].map((yr) => (
                  <div key={yr} className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 p-1">
                    <span className="px-1.5 text-[10px] font-bold uppercase text-white/55">Y{yr}</span>
                    {TERMS.filter((t) => t.year === yr).map((t) => {
                      const active = selectedTerm === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => selectTerm(t.id, t.plan)}
                          className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-bold transition ${
                            active
                              ? "bg-[#1E6EFF] text-white shadow-[0_0_12px_rgba(30,110,255,0.6)]"
                              : "bg-white/5 text-white/75 hover:bg-white/15"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-75">Previous CGPA (0–4)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="4"
                  value={prevCgpa}
                  onChange={(e) => setPrevCgpa(e.target.value)}
                  placeholder="e.g. 2.10"
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-75" title="Registered hours that counted in your previous CGPA (excluding P/W)">
                  GPA Hours (الساعات المسجلة)
                </span>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={gpaHours}
                  onChange={(e) => {
                    setUserEditedHours(true);
                    setGpaHours(e.target.value);
                  }}
                  placeholder="e.g. 14"
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-75" title="Hours actually passed">
                  Earned Hours (الساعات المكتسبة)
                </span>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={earnedHours}
                  onChange={(e) => {
                    setUserEditedHours(true);
                    setEarnedHours(e.target.value);
                  }}
                  placeholder="e.g. 11"
                  className="rounded-lg border border-white/10 bg-black/60 p-2.5 text-sm outline-none focus:border-[#1E6EFF]"
                />
              </label>
            </div>

            <p className="mt-2 text-[11px] opacity-55">
              Plan value — edit it if you failed or withdrew from a course (e.g. Registered 14h / Earned 11h → enter 14 and 11).
            </p>

            {(cgpaInvalid || hoursNegative || earnedExceedsGpa) && (
              <div className="mt-2 rounded-lg border border-[#FF2828]/40 bg-[#FF2828]/15 px-3 py-2 text-xs text-red-200">
                {cgpaInvalid && <div>• Previous CGPA must be between 0.00 and 4.00.</div>}
                {hoursNegative && <div>• Hours cannot be negative.</div>}
                {earnedExceedsGpa && <div>• Earned Hours cannot exceed GPA Hours.</div>}
              </div>
            )}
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
                  className="rounded-lg bg-[#1E6EFF] px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="rounded-lg bg-[#FF2828]/20 px-3 py-1.5 text-xs font-bold text-[#FF2828] transition hover:bg-[#FF2828]/30"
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
                      onBlur={(e) =>
                        setCourses(courses.map((x) => (x.id === c.id ? { ...x, title: e.target.value.toUpperCase() } : x)))
                      }
                      placeholder="Course Code (e.g. CS103)"
                      className="min-w-[140px] flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-sm outline-none focus:border-[#1E6EFF]"
                    />
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 px-2 py-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, hours: Math.max(1, x.hours - 1) } : x)))}
                        className="px-2 font-bold opacity-70 hover:opacity-100"
                        aria-label="Decrease credits"
                      >
                        −
                      </button>
                      <span className="min-w-[44px] text-center font-semibold">{c.hours} Cr</span>
                      <button
                        type="button"
                        onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, hours: Math.min(3, x.hours + 1) } : x)))}
                        className="px-2 font-bold opacity-70 hover:opacity-100"
                        aria-label="Increase credits"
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
                      aria-label="Remove course"
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-sm text-[#FF2828] hover:bg-[#FF2828]/15"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {GRADE_PILLS.map((g) => {
                      const active = c.grade === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setCourses(courses.map((x) => (x.id === c.id ? { ...x, grade: g } : x)))}
                          className={`min-h-[32px] min-w-[34px] rounded-md px-2.5 py-1 text-xs font-bold transition ${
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

      {/* In-page Reset Confirmation Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-[#05060F] p-5 text-center shadow-2xl">
            <h3 className="text-base font-bold">Reset GPA Calculator?</h3>
            <p className="mt-1 text-xs opacity-70">This will clear your saved GPA profile and all current courses.</p>
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" onClick={() => setConfirmReset(false)} className="rounded-lg bg-white/10 px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem("acu_gpa_data");
                  setPrevCgpa("");
                  setSelectedTerm("");
                  setGpaHours("");
                  setEarnedHours("");
                  setUserEditedHours(false);
                  setCourses([]);
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-[#FF2828] px-4 py-2 text-xs font-bold text-white"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
