"use client";
import { useEffect, useState } from "react";
import type { FileItem } from "@/lib/years";
import ShareButton from "./ShareButton";

const ICON: Record<string, string> = { pdf: "📕", docx: "📘", pptx: "📙", zip: "🗜️", video: "🎬", other: "📄" };

export default function FileList({ files, lang }: { files: FileItem[]; lang: "ar" | "en" }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"default" | "name" | "date">("default");
  const [favIds, setFavIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const f = JSON.parse(localStorage.getItem("cslords_favorites") || "[]");
      if (Array.isArray(f)) setFavIds(f.map((x: { id: string }) => x.id));
    } catch {
      // ignore
    }
  }, []);

  function toggleFavorite(file: FileItem) {
    try {
      const raw = JSON.parse(localStorage.getItem("cslords_favorites") || "[]");
      const list = Array.isArray(raw) ? raw : [];
      const exists = list.some((x: { id: string }) => x.id === file.id);
      const next = exists
        ? list.filter((x: { id: string }) => x.id !== file.id)
        : [{ id: file.id, name: file.name, type: file.type }, ...list];
      localStorage.setItem("cslords_favorites", JSON.stringify(next));
      setFavIds(next.map((x: { id: string }) => x.id));
    } catch {
      // ignore
    }
  }

  function recordRecent(file: FileItem) {
    try {
      const raw = JSON.parse(localStorage.getItem("cslords_recent") || "[]");
      const list = Array.isArray(raw) ? raw : [];
      const next = [
        { id: file.id, name: file.name, type: file.type, viewedAt: new Date().toISOString() },
        ...list.filter((x: { id: string }) => x.id !== file.id),
      ].slice(0, 15);
      localStorage.setItem("cslords_recent", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const s = q.trim().toLowerCase();
  const filtered = files.filter((f) => !s || f.name.toLowerCase().includes(s) || (f.description || "").toLowerCase().includes(s));

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "date") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return 0;
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Compact Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={lang === "ar" ? "ابحث في الملفات..." : "Search files..."}
            aria-label={lang === "ar" ? "ابحث في الملفات" : "Search files"}
            className="glass-panel w-full py-2.5 pe-10 ps-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#1E6EFF] focus:outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Clear search"
              className="absolute inset-y-0 end-3 flex items-center text-xs text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as "default" | "name" | "date")}
          aria-label="Sort files"
          className="glass-panel w-full px-3 py-2.5 text-xs font-semibold text-zinc-200 focus:border-[#1E6EFF] focus:outline-none sm:w-auto"
        >
          <option value="default" className="bg-[#090D14]">{lang === "ar" ? "الترتيب الافتراضي" : "Default Order"}</option>
          <option value="name" className="bg-[#090D14]">{lang === "ar" ? "الاسم (A-Z)" : "Name (A-Z)"}</option>
          <option value="date" className="bg-[#090D14]">{lang === "ar" ? "الأحدث أولاً" : "Newest First"}</option>
        </select>
      </div>

      {!sorted.length ? (
        <p className="py-12 text-center text-sm text-zinc-400">{lang === "ar" ? "لا توجد ملفات مطابقة" : "No matching files"}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((file) => {
            const isFav = favIds.includes(file.id);
            return (
              <div
                key={file.id}
                className="glass-card glass-hover flex items-center justify-between gap-2.5 px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5"
              >
                <a
                  href={`/api/go/${file.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => recordRecent(file)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 text-xl">
                    {ICON[file.type] || ICON.other}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white" dir="ltr">
                      {file.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                      <span className="uppercase">{file.type}</span>
                      {file.createdAt && (
                        <>
                          <span>•</span>
                          <span>{new Date(file.createdAt).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}</span>
                        </>
                      )}
                      {file.description && (
                        <>
                          <span>•</span>
                          <span className="truncate">{file.description}</span>
                        </>
                      )}
                    </div>
                  </div>
                </a>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(file)}
                    aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      isFav ? "border-amber-400/50 bg-amber-500/15 text-amber-300" : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                    }`}
                  >
                    {isFav ? "★" : "☆"}
                  </button>
                  <ShareButton path={`/api/go/${file.id}?mode=view`} title={file.name} lang={lang} compact />
                  <a
                    href={`/api/go/${file.id}?mode=view`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordRecent(file)}
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
                  >
                    👁️ <span className="hidden sm:inline">{lang === "ar" ? "مشاهدة" : "View"}</span>
                  </a>
                  <a
                    href={`/api/go/${file.id}?mode=download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordRecent(file)}
                    className="rounded-lg bg-[#1E6EFF] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#3985FF]"
                  >
                    ⬇️ <span className="hidden sm:inline">{lang === "ar" ? "تحميل" : "Download"}</span>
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
