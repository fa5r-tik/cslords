"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import GlobalSearch from "./GlobalSearch";
import LangToggle from "./LangToggle";
import Logo from "./Logo";
import type { Lang } from "@/lib/i18n";

const NAV_LINKS = [
  { href: "/", en: "Home", ar: "الرئيسية" },
  { href: "/dashboard", en: "Dashboard", ar: "لوحتي" },
  { href: "/assistant", en: "Assistant", ar: "المساعد" },
  { href: "/planner", en: "Planner", ar: "المخطط" },
  { href: "/announcements", en: "News", ar: "الإعلانات" },
  { href: "/requests", en: "Requests", ar: "الطلبات" },
  { href: "/gpa", en: "GPA", ar: "GPA" },
  { href: "/exams", en: "Exams", ar: "الامتحانات" },
  { href: "/staff", en: "Staff", ar: "الدكاترة" },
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
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white">
          <Logo className="h-9 w-9 shrink-0" />
          <span>Cs Lords</span>
        </Link>

        {/* Desktop Navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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

        <div className="flex items-center gap-2">
          <GlobalSearch lang={lang} />
          <LangToggle lang={lang} />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white transition hover:bg-white/10 md:hidden"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#090D14]/95 px-4 py-3 backdrop-blur-xl md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                    active ? "bg-[#1E6EFF]/20 text-[#3985FF]" : "text-zinc-300 hover:bg-white/5 hover:text-white"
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
