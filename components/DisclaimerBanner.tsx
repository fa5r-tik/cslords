"use client";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

export default function DisclaimerBanner({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <div className="border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200 backdrop-blur-md">
      {lang === "ar"
        ? "⚠️ تنويه: هذا الموقع غير رسمي وغير تابع لأي منظومة أو جهة تعليمية، وإنما هو معمول للمساعدة في إيجاد المحتوى العلمي فقط."
        : "⚠️ Notice: This website is unofficial and not affiliated with any educational institution; it is created solely to help students find study materials."}
    </div>
  );
}
