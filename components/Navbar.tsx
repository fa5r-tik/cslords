"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import GlobalSearch from "./GlobalSearch";
import LangToggle from "./LangToggle";
import Logo from "./Logo";
import ShareButton from "./ShareButton";
import type { Lang } from "@/lib/i18n";

const NAV_LINKS = [
  { href: "/", en: "Home", ar: "الرئيسية" },
  { href: "/dashboard", en: "Dashboard", ar: "لوحتي" },
  { href: "/planner", en: "Planner", ar: "المخطط" },
  { href: "/announcements", en: "News", ar: "الإعلانات" },
  { href: "/requests", en: "Requests", ar: "الطلبات" },
  { href: "/gpa", en: "GPA", ar: "GPA" },
  { href: "/exams", en: "Exams", ar: "الامتحانات" },
  { href: "/staff", en: "Staff", ar: "الدكاترة" },
  { href: "/team", en: "Team", ar: "الإدارة" },
];

export default function Navbar({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" || pathname.startsWith("/y/") || pathname.startsWith("/s/") : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#05070B]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-base font-bold tracking-tight text-white">
          <Logo className="h-9 w-9 shrink-0" />
          <span>Cs Lords</span>
        </Link>

        {/* Desktop Navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#1E6EFF]/15 text-[#3985FF]"
                    : "text-zinc-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {lang === "ar" ? item.ar : item.en}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <GlobalSearch lang={lang} />
          <ShareButton lang={lang} compact />
          <LangToggle lang={lang} />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:bg-white/10 lg:hidden"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {open && (
        <nav
          aria-label="Mobile navigation"
          className="max-h-[75vh] overflow-y-auto border-t border-white/10 bg-[#090D14]/95 px-4 py-3 backdrop-blur-xl lg:hidden"
        >
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-xl px-3 py-2.5 text-center text-sm font-semibold transition ${
                    active ? "bg-[#1E6EFF]/20 text-[#3985FF]" : "bg-white/[0.03] text-zinc-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {lang === "ar" ? item.ar : item.en}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
