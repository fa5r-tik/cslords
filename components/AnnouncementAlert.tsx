"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";

type Ann = { id: string; title: string; priority: string };

export default function AnnouncementAlert({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState<Ann[]>([]);

  useEffect(() => {
    if (pathname?.startsWith("/admin")) return;

    const check = () => {
      if (document.visibilityState !== "visible") return;
      if (pathname === "/announcements") {
        fetch("/api/announcements", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { announcements: [] }))
          .then((d) => {
            const ids = (d.announcements || []).map((a: Ann) => a.id);
            if (ids.length) localStorage.setItem("cslords_read_announcements", JSON.stringify(ids));
            setUnread([]);
          })
          .catch(() => {});
        return;
      }

      fetch(`/api/announcements?t=${Date.now()}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { announcements: [] }))
        .then((d) => {
          const all = (d.announcements || []) as Ann[];
          const readRaw = JSON.parse(localStorage.getItem("cslords_read_announcements") || "[]");
          const readSet = new Set<string>(Array.isArray(readRaw) ? readRaw : []);
          setUnread(all.filter((a) => !readSet.has(a.id)));
        })
        .catch(() => {});
    };

    check();
    const id = setInterval(check, 10_000);
    return () => clearInterval(id);
  }, [pathname]);

  if (pathname?.startsWith("/admin") || !unread.length) return null;

  const latest = unread[0];
  return (
    <div className="border-b border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-4 py-2 text-center text-xs font-semibold text-white backdrop-blur-md">
      <Link
        href="/announcements"
        onClick={() => {
          try {
            const readRaw = JSON.parse(localStorage.getItem("cslords_read_announcements") || "[]");
            const readSet = new Set<string>(Array.isArray(readRaw) ? readRaw : []);
            unread.forEach((a) => readSet.add(a.id));
            localStorage.setItem("cslords_read_announcements", JSON.stringify(Array.from(readSet)));
            setUnread([]);
          } catch {
            // ignore
          }
        }}
        className="inline-flex flex-wrap items-center justify-center gap-2 hover:underline"
      >
        <span>🔔</span>
        <span>
          {lang === "ar"
            ? `إعلان جديد (${unread.length}): ${latest.title} — اضغط للفتح`
            : `New Announcement (${unread.length}): ${latest.title} — Click to open`}
        </span>
      </Link>
    </div>
  );
}
