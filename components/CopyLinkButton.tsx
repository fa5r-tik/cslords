"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";

/**
 * Client button that copies a full shareable URL for a relative path to the clipboard.
 */
export default function CopyLinkButton({ path, lang }: { path: string; lang: Lang }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(lang === "ar" ? "انسخ الرابط:" : "Copy link:", fullUrl);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 hover:text-white"
    >
      {copied
        ? lang === "ar" ? "✓ تم نسخ الرابط" : "✓ Link Copied"
        : lang === "ar" ? "🔗 نسخ الرابط للمشاركة" : "🔗 Copy Share Link"}
    </button>
  );
}
