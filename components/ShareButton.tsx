"use client";
import { useState, type MouseEvent } from "react";
import type { Lang } from "@/lib/i18n";

export default function ShareButton({
  path,
  title,
  lang = "ar",
  compact = false,
  className = "",
}: {
  path?: string;
  title?: string;
  lang?: Lang;
  compact?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleShare(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window === "undefined") return;
    const fullUrl = path
      ? path.startsWith("http")
        ? path
        : `${window.location.origin}${path}`
      : window.location.href;
    const shareTitle = title || document.title || "CS Lords";

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: shareTitle, url: fullUrl });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(lang === "ar" ? "انسخ الرابط للمشاركة:" : "Copy link to share:", fullUrl);
    }
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      title={lang === "ar" ? "مشاركة الرابط" : "Share link"}
      aria-label={lang === "ar" ? "مشاركة الرابط" : "Share link"}
      className={
        className ||
        (compact
          ? `inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              copied
                ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10 hover:text-white"
            }`
          : `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              copied
                ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10 hover:text-white"
            }`)
      }
    >
      <span>{copied ? "✓" : "📤"}</span>
      {compact ? (
        <span className="hidden sm:inline">{copied ? (lang === "ar" ? "تم النسخ" : "Copied") : (lang === "ar" ? "مشاركة" : "Share")}</span>
      ) : (
        <span>{copied ? (lang === "ar" ? "تم نسخ الرابط" : "Link Copied") : (lang === "ar" ? "مشاركة" : "Share")}</span>
      )}
    </button>
  );
}
