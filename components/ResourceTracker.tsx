"use client";
import { useEffect, useState } from "react";

type Props = {
  id: string;
  kind: "subject" | "folder";
  title: string;
  href: string;
};

export default function ResourceTracker({ id, kind, title, href }: Props) {
  const [isFav, setIsFav] = useState(false);

  useEffect(() => {
    try {
      // Record in recently viewed
      const rawR = JSON.parse(localStorage.getItem("cslords_recent") || "[]");
      const rList = Array.isArray(rawR) ? rawR : [];
      const nextR = [
        { id, name: title, type: kind, href, viewedAt: new Date().toISOString() },
        ...rList.filter((x: { id: string }) => x.id !== id),
      ].slice(0, 15);
      localStorage.setItem("cslords_recent", JSON.stringify(nextR));

      // Check favorite state
      const rawF = JSON.parse(localStorage.getItem("cslords_favorites") || "[]");
      if (Array.isArray(rawF)) {
        setIsFav(rawF.some((x: { id: string }) => x.id === id));
      }
    } catch {
      // ignore
    }
  }, [id, kind, title, href]);

  function toggleFav() {
    try {
      const rawF = JSON.parse(localStorage.getItem("cslords_favorites") || "[]");
      const list = Array.isArray(rawF) ? rawF : [];
      const exists = list.some((x: { id: string }) => x.id === id);
      const next = exists
        ? list.filter((x: { id: string }) => x.id !== id)
        : [{ id, name: title, type: kind, href }, ...list];
      localStorage.setItem("cslords_favorites", JSON.stringify(next));
      setIsFav(!exists);
    } catch {
      // ignore
    }
  }

  return (
    <button
      type="button"
      onClick={toggleFav}
      aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
      className={`ms-auto shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
        isFav
          ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
          : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {isFav ? "★ Saved" : "☆ Save"}
    </button>
  );
}
