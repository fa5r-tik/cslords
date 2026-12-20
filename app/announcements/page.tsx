import Link from "next/link";
import { isSafeHttpUrl } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

type Announcement = {
  id: string;
  title: string;
  content: string;
  category: string;
  priority: "normal" | "important" | "urgent";
  pinned: boolean;
  action_url?: string | null;
  created_at: string;
};

async function fetchAnnouncements(): Promise<Announcement[]> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return [];
  try {
    const r = await fetch(
      `${url}/rest/v1/announcements?published=eq.true&order=pinned.desc,created_at.desc&limit=50`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" }
    );
    if (!r.ok) return [];
    const rows = (await r.json()) as (Announcement & { expires_at?: string | null })[];
    const now = Date.now();
    return rows.filter((a) => !a.expires_at || new Date(a.expires_at).getTime() > now);
  } catch {
    return [];
  }
}

export default async function AnnouncementsPage() {
  const lang = getLang();
  const items = await fetchAnnouncements();

  return (
    <div className="py-2">
      <nav className="glass-panel mb-6 flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
          <span>{lang === "ar" ? "→" : "←"}</span>
          <span>{lang === "ar" ? "رجوع" : "Back"}</span>
        </Link>
        <div className="flex items-center gap-2 opacity-90">
          <Link href="/" className="hover:underline">{t(lang).home}</Link>
          <span className="opacity-50">/</span>
          <span className="font-semibold text-white">{lang === "ar" ? "الإعلانات الأكاديمية" : "Academic Announcements"}</span>
        </div>
      </nav>

      {!items.length ? (
        <div className="glass-panel py-14 text-center text-sm text-zinc-400">
          {lang === "ar" ? "لا توجد إعلانات منشورة حالياً." : "No published announcements right now."}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((a) => (
            <article key={a.id} className="glass-card p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {a.pinned && <span className="rounded bg-[#1E6EFF]/20 px-2 py-0.5 text-[10px] font-bold text-[#3985FF]">PINNED</span>}
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      a.priority === "urgent"
                        ? "bg-red-500/20 text-red-300"
                        : a.priority === "important"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-white/10 text-zinc-300"
                    }`}
                  >
                    {a.priority}
                  </span>
                  <span className="text-xs text-zinc-400">{a.category}</span>
                </div>
                <span className="text-xs text-zinc-500">
                  {new Date(a.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}
                </span>
              </div>
              <h2 className="text-base font-bold text-white">{a.title}</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm text-zinc-300">{a.content}</p>
              {a.action_url && isSafeHttpUrl(a.action_url) && (
                <a
                  href={a.action_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block rounded-lg bg-[#1E6EFF]/15 px-3 py-1.5 text-xs font-semibold text-[#3985FF] hover:bg-[#1E6EFF]/25"
                >
                  {lang === "ar" ? "عرض التفاصيل ↗" : "View Details ↗"}
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
