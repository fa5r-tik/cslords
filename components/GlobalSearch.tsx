"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

type SearchResult = {
  kind: "year" | "subject" | "category" | "file" | "exam";
  title: string;
  subtitle: string;
  href: string;
  external?: boolean;
};

const KIND_ICON: Record<SearchResult["kind"], string> = {
  year: "🎓",
  subject: "📘",
  category: "📁",
  file: "📄",
  exam: "📝",
};

export default function GlobalSearch({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | "subject" | "category" | "file" | "exam">("all");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&kind=${kind}`);
        if (r.ok) {
          const d = await r.json();
          setResults(d.results || []);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(id);
  }, [q, kind]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={lang === "ar" ? "بحث شامل" : "Global Search"}
        className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-white/10 hover:text-white"
      >
        <span>🔍</span>
        <span className="hidden sm:inline">{lang === "ar" ? "بحث..." : "Search..."}</span>
        <kbd className="hidden rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-zinc-400 md:inline">Ctrl+K</kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-20 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#090D14] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <span>🔍</span>
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={lang === "ar" ? "ابحث عن مادة، كاتيجوري، أو ملف..." : "Search subjects, categories, or files..."}
                className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                Esc
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              {(
                [
                  ["all", lang === "ar" ? "الكل" : "All"],
                  ["subject", lang === "ar" ? "المواد" : "Subjects"],
                  ["category", lang === "ar" ? "الكاتيجوريز" : "Categories"],
                  ["file", lang === "ar" ? "الملفات" : "Files"],
                  ["exam", lang === "ar" ? "الامتحانات" : "Exams"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    kind === k ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 max-h-80 overflow-y-auto">
              {loading && <p className="py-6 text-center text-xs text-zinc-400">{lang === "ar" ? "جاري البحث..." : "Searching..."}</p>}
              {!loading && q.trim().length >= 2 && !results.length && (
                <p className="py-6 text-center text-xs text-zinc-400">{lang === "ar" ? "لا توجد نتائج" : "No results found"}</p>
              )}
              {!loading && q.trim().length < 2 && (
                <p className="py-6 text-center text-xs text-zinc-500">
                  {lang === "ar" ? "اكتب حرفين على الأقل للبحث" : "Type at least 2 characters to search"}
                </p>
              )}
              <ul className="flex flex-col gap-1">
                {results.map((r, i) =>
                  r.external ? (
                    <li key={i}>
                      <a
                        href={r.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-white/10"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span>{KIND_ICON[r.kind]}</span>
                          <span className="truncate font-medium text-white">{r.title}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-zinc-400">{r.subtitle}</span>
                      </a>
                    </li>
                  ) : (
                    <li key={i}>
                      <Link
                        href={r.href}
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-white/10"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span>{KIND_ICON[r.kind]}</span>
                          <span className="truncate font-medium text-white">{r.title}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-zinc-400">{r.subtitle}</span>
                      </Link>
                    </li>
                  )
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
