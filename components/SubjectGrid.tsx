"use client";
import Link from "next/link";
import { useState } from "react";
import ShareButton from "./ShareButton";

export type Card = { slug: string; title: string; image?: string; count: number; fileNames: string[] };

export default function SubjectGrid({ cards, placeholder, label, none }: { cards: Card[]; placeholder: string; label: string; none: string }) {
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const shown = cards.filter((c) => !s || c.title.toLowerCase().includes(s) || c.fileNames.some((n) => n.toLowerCase().includes(s)));

  return (
    <>
      <div className="relative mb-6">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="glass-panel w-full py-3 pe-10 ps-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#1E6EFF] focus:outline-none"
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

      {!shown.length && <p className="py-12 text-center text-sm text-zinc-400">{none}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => {
          const initials = c.title
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase();
          return (
            <div
              key={c.slug}
              className="glass-card glass-hover group flex flex-col overflow-hidden"
            >
              <Link href={`/s/${c.slug}`} className="block">
                <div className="relative h-32 w-full overflow-hidden border-b border-white/10 bg-[#090D14]">
                  {c.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.image}
                      alt={c.title}
                      loading="lazy"
                      className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#090D14] via-[#0E1420] to-[#1E6EFF]/20">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#1E6EFF]/30 bg-[#1E6EFF]/10 text-base font-bold text-[#3985FF]">
                        {initials}
                      </div>
                    </div>
                  )}
                </div>
              </Link>
              <div className="flex items-center justify-between gap-2 p-4">
                <Link href={`/s/${c.slug}`} className="min-w-0 flex-1 truncate text-sm font-bold text-white hover:underline">
                  {c.title}
                </Link>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                  {c.count} {label}
                </span>
                <ShareButton path={`/s/${c.slug}`} title={c.title} compact />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
