"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { normalizeChatUrl, type TeamMember } from "@/lib/team";
import type { YearItem } from "@/lib/years";

function Avatar({ name, url, isOwner, size = "md" }: { name: string; url?: string; isOwner?: boolean; size?: "lg" | "md" }) {
  const [failed, setFailed] = useState(false);
  const dim = size === "lg" ? "h-20 w-20 sm:h-28 sm:w-28 text-2xl" : "h-14 w-14 sm:h-16 sm:w-16 text-base sm:text-lg";
  const ring = isOwner
    ? "border-2 border-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.28)]"
    : "border-2 border-[#1E6EFF]/50 shadow-[0_0_16px_rgba(30,110,255,0.2)]";
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "CS";

  if (url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={name}
        onError={() => setFailed(true)}
        className={`${dim} ${ring} shrink-0 rounded-full bg-[#090D14] object-cover`}
      />
    );
  }

  return (
    <div
      className={`${dim} ${ring} flex shrink-0 items-center justify-center rounded-full font-bold text-white ${
        isOwner
          ? "bg-gradient-to-br from-amber-500/30 via-[#1E6EFF]/30 to-[#090D14]"
          : "bg-gradient-to-br from-[#1E6EFF]/30 to-[#090D14]"
      }`}
    >
      {initials}
    </div>
  );
}

function MemberCard({ member, lang, highlightOwner = false }: { member: TeamMember; lang: Lang; highlightOwner?: boolean }) {
  const isAr = lang === "ar";
  const displayName = (isAr && member.name_ar ? member.name_ar : member.name) || member.name;
  const displayRole = (isAr && member.role_title_ar ? member.role_title_ar : member.role_title) || member.role_title;
  const displayBio = (isAr && member.bio_ar ? member.bio_ar : member.bio) || member.bio || member.bio_ar;

  return (
    <div
      className={`glass-card flex flex-col justify-between gap-4 p-5 transition hover:-translate-y-0.5 ${
        highlightOwner || member.is_owner
          ? "border-amber-400/45 bg-gradient-to-br from-amber-500/[0.08] via-[#090D14]/90 to-[#1E6EFF]/[0.06]"
          : "hover:border-[#1E6EFF]/55"
      }`}
    >
      <div className="flex items-start gap-3.5">
        <Avatar name={displayName} url={member.avatar_url} isOwner={member.is_owner} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {member.is_owner && (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                👑 {isAr ? "المالك والمشرف العام" : "Owner • All Levels"}
              </span>
            )}
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                member.is_owner
                  ? "border-[#1E6EFF]/40 bg-[#1E6EFF]/15 text-[#3985FF]"
                  : "border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              {displayRole}
            </span>
          </div>
          <h3 className="mt-1.5 break-words text-base font-bold text-white">{displayName}</h3>
          {displayBio && <p className="mt-1 break-words text-xs leading-relaxed text-zinc-300">{displayBio}</p>}
        </div>
      </div>

      <div className="flex items-center justify-end border-t border-white/10 pt-3">
        {(() => {
          const href = normalizeChatUrl(member.chat_url);
          return href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition sm:w-auto sm:py-2 ${
                member.is_owner
                  ? "bg-gradient-to-r from-[#1E6EFF] to-emerald-600 hover:opacity-95"
                  : "bg-[#1E6EFF] hover:bg-[#3985FF]"
              }`}
            >
              <span>💬</span>
              <span>{isAr ? "تواصل عبر الشات" : "Chat Now"}</span>
              <span>↗</span>
            </a>
          ) : (
            <span className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[11px] text-zinc-500">
              {isAr ? "رابط الشات غير مضاف" : "Chat link not set"}
            </span>
          );
        })()}
      </div>
    </div>
  );
}

const DEFAULT_LEVEL_LABELS: Record<string, { en: string; ar: string }> = {
  "year-1": { en: "Level 1 — First Year", ar: "المستوى الأول (Level 1)" },
  "year-2": { en: "Level 2 — Second Year", ar: "المستوى الثاني (Level 2)" },
  "year-3": { en: "Level 3 — Third Year", ar: "المستوى الثالث (Level 3)" },
  "year-4": { en: "Level 4 — Fourth Year", ar: "المستوى الرابع (Level 4)" },
};

export default function TeamShowcase({
  lang,
  members,
  years,
}: {
  lang: Lang;
  members: TeamMember[];
  years: YearItem[];
}) {
  const isAr = lang === "ar";
  const [selectedLevel, setSelectedLevel] = useState<string>("all");
  const [search, setSearch] = useState("");

  const owners = members.filter((m) => m.is_owner);
  const nonOwners = members.filter((m) => !m.is_owner);

  // Build ordered levels from platform years + any level present on members
  const levelSlugs = Array.from(
    new Set([
      ...years.map((y) => y.slug),
      ...nonOwners.map((m) => m.level_slug).filter((s) => s && s !== "owner"),
    ])
  );

  const getLevelLabel = (slug: string) => {
    const yr = years.find((y) => y.slug === slug);
    if (yr) {
      return isAr && yr.nameAr ? `${yr.nameAr} (${yr.name})` : yr.name;
    }
    const def = DEFAULT_LEVEL_LABELS[slug];
    if (def) return isAr ? def.ar : def.en;
    return slug;
  };

  const q = search.trim().toLowerCase();
  const matchesSearch = (m: TeamMember) =>
    !q ||
    m.name.toLowerCase().includes(q) ||
    (m.name_ar || "").toLowerCase().includes(q) ||
    m.role_title.toLowerCase().includes(q) ||
    (m.role_title_ar || "").toLowerCase().includes(q) ||
    m.bio.toLowerCase().includes(q) ||
    m.bio_ar.toLowerCase().includes(q);

  const visibleLevels = levelSlugs.filter((slug) => {
    if (selectedLevel !== "all" && slug !== selectedLevel) return false;
    const levelAdmins = nonOwners.filter((m) => m.level_slug === slug && matchesSearch(m));
    return levelAdmins.length > 0 || (selectedLevel === slug && owners.length > 0);
  });

  return (
    <div className="flex flex-col gap-5 pb-10 sm:gap-8 sm:pb-4">
      {/* Page Header */}
      <div className="glass-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              👑 {isAr ? "فريق إدارة CS Lords" : "CS Lords Team & Admins"}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-300">
              {isAr
                ? "تعرف على مالك الموقع والأدمنز المسؤولين عن كل فرقة دراسية وتواصل معهم مباشرة."
                : "Meet the CS Lords Owner and Level Admins supporting each academic year — reach out anytime."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-300">
              👑 {owners.length} {isAr ? "المالك" : "Owner"}
            </span>
            <span className="rounded-xl border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-3 py-1.5 font-semibold text-[#3985FF]">
              🛡️ {nonOwners.length} {isAr ? "أدمن" : "Admins"}
            </span>
          </div>
        </div>

        {/* Search & Level Filter */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? "ابحث عن أدمن بالاسم أو الوصف..." : "Search owner or admin by name or bio..."}
            className="flex-1 rounded-xl border border-white/10 bg-[#05070B]/80 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#1E6EFF] focus:outline-none"
          />
          <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs sm:flex-wrap sm:overflow-visible sm:pb-0">
            <button
              type="button"
              onClick={() => setSelectedLevel("all")}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 font-semibold transition ${
                selectedLevel === "all" ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {isAr ? "الكل" : "All Levels"}
            </button>
            {levelSlugs.map((slug) => {
              const count = nonOwners.filter((m) => m.level_slug === slug).length;
              if (!count) return null;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setSelectedLevel(slug)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 font-semibold transition ${
                    selectedLevel === slug ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {getLevelLabel(slug)} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Featured Owner Card Above All */}
      {owners.filter(matchesSearch).length > 0 && (
        <section aria-label="Website Owner">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-lg">👑</span>
            <h2 className="text-lg font-bold text-amber-300">
              {isAr ? "مؤسس ومالك الموقع و CS Lords" : "Founder & Owner of Website & CS Lords"}
            </h2>
          </div>
          <div className="flex flex-col gap-4">
            {owners.filter(matchesSearch).map((owner) => {
              const displayName = (isAr && owner.name_ar ? owner.name_ar : owner.name) || owner.name;
              const displayRole = (isAr && owner.role_title_ar ? owner.role_title_ar : owner.role_title) || owner.role_title;
              const displayBio = (isAr && owner.bio_ar ? owner.bio_ar : owner.bio) || owner.bio || owner.bio_ar;
              return (
                <div
                  key={owner.id}
                  className="glass-panel relative overflow-hidden border border-amber-400/50 bg-gradient-to-br from-amber-500/[0.12] via-[#090D14]/95 to-[#1E6EFF]/[0.12] p-6 shadow-[0_0_40px_-12px_rgba(251,191,36,0.35)]"
                >
                  <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-start">
                    <Avatar name={displayName} url={owner.avatar_url} isOwner size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <span className="rounded-full border border-amber-400/60 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200">
                          👑 {isAr ? "المالك — فوق جميع الفرق" : "Owner — Leading All Levels"}
                        </span>
                        <span className="rounded-full border border-[#1E6EFF]/40 bg-[#1E6EFF]/20 px-3 py-1 text-xs font-semibold text-[#3985FF]">
                          {displayRole}
                        </span>
                      </div>
                      <h3 className="mt-2 text-2xl font-bold text-white">{displayName}</h3>
                      {displayBio && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-200">{displayBio}</p>}
                    </div>
                    <div className="w-full shrink-0 sm:w-auto">
                      {(() => {
                        const ownerHref = normalizeChatUrl(owner.chat_url);
                        return ownerHref ? (
                          <a
                            href={ownerHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-[#1E6EFF] to-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:scale-[1.02] sm:w-auto"
                          >
                            <span>💬</span>
                            <span>{isAr ? "تواصل مع المالك" : "Chat with Owner"}</span>
                            <span>↗</span>
                          </a>
                        ) : (
                          <span className="inline-block rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-zinc-400">
                            {isAr ? "زر الشات غير مضاف" : "Chat link not set"}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Level Sections (Each includes Owner leading + that Level's Admins) */}
      {!visibleLevels.length ? (
        <p className="glass-panel py-12 text-center text-sm text-zinc-400">
          {isAr ? "لا يوجد أعضاء مطابقون لبحثك." : "No matching team members found."}
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {visibleLevels.map((slug) => {
            const levelAdmins = nonOwners.filter((m) => m.level_slug === slug && matchesSearch(m));
            const visibleOwnersInLevel = owners.filter(matchesSearch);
            return (
              <section key={slug} className="glass-panel p-5 sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">🎓</span>
                    <h2 className="text-lg font-bold text-white">{getLevelLabel(slug)}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {visibleOwnersInLevel.length > 0 && (
                      <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">
                        👑 {isAr ? "بإشراف المالك" : "Owner + Lead"}
                      </span>
                    )}
                    <span className="rounded-full border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-3 py-1 font-bold text-[#3985FF]">
                      {levelAdmins.length} {isAr ? "أدمن" : levelAdmins.length === 1 ? "Admin" : "Admins"}
                    </span>
                  </div>
                </div>

                {/* Owner is ALWAYS present and leading above/inside every level */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleOwnersInLevel.map((owner) => (
                    <MemberCard key={`${slug}-${owner.id}`} member={owner} lang={lang} highlightOwner />
                  ))}
                  {levelAdmins.map((admin) => (
                    <MemberCard key={admin.id} member={admin} lang={lang} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
