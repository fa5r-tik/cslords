import Link from "next/link";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

const GROUPS = [
  {
    nameEn: "First Year WhatsApp Group",
    nameAr: "جروب واتساب سنة أولى",
    url: "https://chat.whatsapp.com/HthdilSRCJH4ovshadsBzk?s=cl&p=a&iam=2",
  },
  {
    nameEn: "Second Year WhatsApp Group",
    nameAr: "جروب واتساب سنة تانية",
    url: "https://chat.whatsapp.com/FsLj4JyaLY73RjysxrKx7n?s=cl&p=a&iam=2",
  },
];

export default function WhatsAppGroupsPage() {
  const lang = getLang();
  return (
    <div className="py-6">
      <nav className="mb-6 text-sm opacity-80">
        <Link href="/">{t(lang).home}</Link> / {lang === "ar" ? "جروبات واتساب Cs Lords" : "Cs Lords WhatsApp Groups"}
      </nav>
      <h1 className="mb-6 text-center text-2xl font-bold">
        {lang === "ar" ? "اختر سنتك الدراسية للانضمام للجروب" : "Choose Your Academic Year to Join"}
      </h1>
      <div className="grid gap-6 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <a
            key={g.url}
            href={g.url}
            target="_blank"
            rel="noopener noreferrer"
            className="glass flex flex-col items-center justify-center p-10 text-center transition hover:scale-[1.02]"
          >
            <div className="text-5xl">💬</div>
            <div className="mt-4 text-xl font-bold">{lang === "ar" ? g.nameAr : g.nameEn}</div>
            <div className="mt-2 text-xs text-emerald-400">
              {lang === "ar" ? "اضغط للانضمام عبر واتساب" : "Click to join on WhatsApp"}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
