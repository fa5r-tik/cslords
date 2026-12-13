"use client";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

export default function DisclaimerBanner({ lang: _lang }: { lang: Lang }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <div dir="rtl" className="border-b border-amber-400/30 bg-amber-500/15 px-4 py-3 text-center text-sm font-semibold text-amber-200 backdrop-blur-md">
      ⚠️ تنويه: هذا الموقع غير رسمي وغير تابع لأي منظومة أو جهة تعليمية، وإنما هو معمول للمساعدة في إيجاد المحتوى العلمي فقط.
    </div>
  );
}
