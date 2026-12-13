"use client";
import { useState } from "react";
import type { StaffEmail } from "@/lib/years";

export default function StaffList({ staff, lang }: { staff: StaffEmail[]; lang: "ar" | "en" }) {
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const filtered = staff.filter((x) => !s || x.name.toLowerCase().includes(s) || x.email.toLowerCase().includes(s));
  const doctors = filtered.filter((x) => x.role === "doctor");
  const tas = filtered.filter((x) => x.role === "ta");

  const renderGroup = (title: string, items: StaffEmail[]) =>
    items.length > 0 && (
      <div className="mb-8">
        <h2 className="mb-4 text-lg font-bold text-sky-300">{title}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <a
              key={item.id}
              href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(item.email)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="glass flex flex-col gap-1 p-4 transition hover:scale-[1.01] hover:border-sky-400/50"
              dir="ltr"
            >
              <div className="font-semibold text-white">{item.name}</div>
              <div className="truncate text-xs text-sky-300">{item.email}</div>
              <div className="mt-1 text-[11px] opacity-60">
                {lang === "ar" ? "اضغط لفتح شات Microsoft Teams ↗" : "Click to chat on Microsoft Teams ↗"}
              </div>
            </a>
          ))}
        </div>
      </div>
    );

  return (
    <>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={lang === "ar" ? "ابحث عن دكتور أو معيد أو إيميل..." : "Search doctor, TA, or email..."}
        className="glass mb-6 w-full px-4 py-3 outline-none focus:border-neon"
      />
      {!filtered.length && <p className="py-10 text-center opacity-70">{lang === "ar" ? "لا توجد نتائج" : "No results"}</p>}
      {renderGroup(lang === "ar" ? "إيميلات الدكاترة (Doctors)" : "Doctors Emails", doctors)}
      {renderGroup(lang === "ar" ? "إيميلات المعيدين (TAs)" : "Teaching Assistants (TA) Emails", tas)}
    </>
  );
}
