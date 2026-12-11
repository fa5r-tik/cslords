"use client";
import Link from "next/link";
import { useState } from "react";

export type Card = { slug: string; title: string; image?: string; count: number; fileNames: string[] };
export default function SubjectGrid({ cards, placeholder, label, none }: { cards: Card[]; placeholder: string; label: string; none: string }) {
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const shown = cards.filter((c) => !s || c.title.toLowerCase().includes(s) || c.fileNames.some((n) => n.toLowerCase().includes(s)));
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="glass mb-6 w-full px-4 py-3 outline-none focus:border-neon" />
      {!shown.length && <p className="py-10 text-center opacity-70">{none}</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {shown.map((c) => (
          <Link key={c.slug} href={`/s/${c.slug}`} className="glass overflow-hidden">
            {c.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.image} alt="" loading="lazy" className="h-28 w-full object-cover" />
            ) : (
              <div className="flex h-28 items-center justify-center text-3xl font-bold"
                style={{ background: `linear-gradient(135deg, hsl(${(c.title.length * 37) % 360 > 200 ? 220 : 230} 90% 25%), #1f4fff 60%, #ff1a1a 140%)` }}>
                {c.title.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
              </div>
            )}
            <div className="p-3">
              <div className="font-semibold">{c.title}</div>
              <div className="text-xs opacity-70">{c.count} {label}</div>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
