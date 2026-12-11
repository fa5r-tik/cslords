"use client";
import { useRouter } from "next/navigation";
export default function LangToggle({ lang }: { lang: "ar" | "en" }) {
  const r = useRouter();
  return (
    <button className="glass px-3 py-1 text-sm" onClick={() => { document.cookie = `lang=${lang === "ar" ? "en" : "ar"};path=/;max-age=31536000;samesite=lax`; r.refresh(); }}>
      {lang === "ar" ? "EN" : "ع"}
    </button>
  );
}
