"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { normalizeChatUrl, type TeamMember } from "@/lib/team";
import type { YearItem } from "@/lib/years";

const STANDARD_LEVELS = [
  { slug: "year-1", label: "Level 1 (First Year)" },
  { slug: "year-2", label: "Level 2 (Second Year)" },
  { slug: "year-3", label: "Level 3 (Third Year)" },
  { slug: "year-4", label: "Level 4 (Fourth Year)" },
];

export default function TeamManager({ allYears }: { allYears: YearItem[] }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Add form state
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [roleTitle, setRoleTitle] = useState("Level Admin");
  const [roleTitleAr, setRoleTitleAr] = useState("أدمن الدفعة");
  const [levelSlug, setLevelSlug] = useState("year-1");
  const [isOwner, setIsOwner] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [chatUrl, setChatUrl] = useState("");
  const [bio, setBio] = useState("");
  const [bioAr, setBioAr] = useState("");
  const [sortOrder, setSortOrder] = useState("1");

  // Edit form state
  const [editing, setEditing] = useState<TeamMember | null>(null);

  const levelOptions = Array.from(
    new Map(
      [
        ...allYears.map((y) => [y.slug, `${y.name}${y.nameAr ? ` (${y.nameAr})` : ""}`] as const),
        ...STANDARD_LEVELS.map((l) => [l.slug, l.label] as const),
      ]
    ).entries()
  );

  async function load() {
    const r = await fetch("/api/admin/team", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setMembers(d.members || []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          nameAr: nameAr.trim() || null,
          roleTitle: roleTitle.trim() || "Level Admin",
          roleTitleAr: roleTitleAr.trim() || null,
          levelSlug: isOwner ? "owner" : levelSlug,
          isOwner,
          avatarUrl: avatarUrl.trim(),
          chatUrl: chatUrl.trim(),
          bio: bio.trim(),
          bioAr: bioAr.trim(),
          sortOrder: Number(sortOrder) || 0,
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setMsg(d.error || "Failed to add team member.");
        return;
      }
      setName("");
      setNameAr("");
      setAvatarUrl("");
      setChatUrl("");
      setBio("");
      setBioAr("");
      setIsOwner(false);
      setMsg("Team member added!");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/admin/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing.id,
          name: editing.name,
          nameAr: editing.name_ar || null,
          roleTitle: editing.role_title,
          roleTitleAr: editing.role_title_ar || null,
          levelSlug: editing.is_owner ? "owner" : editing.level_slug,
          isOwner: editing.is_owner,
          avatarUrl: editing.avatar_url,
          chatUrl: editing.chat_url,
          bio: editing.bio,
          bioAr: editing.bio_ar,
          sortOrder: editing.sort_order,
          visible: editing.visible,
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setMsg(d.error || "Failed to update member.");
        return;
      }
      setEditing(null);
      setMsg("Updated successfully!");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function toggleVisible(m: TeamMember) {
    await fetch("/api/admin/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, visible: !m.visible }),
    });
    await load();
  }

  async function handleDelete(id: string, memberName: string) {
    if (!confirm(`Delete "${memberName}" from the Team Showcase?`)) return;
    await fetch(`/api/admin/team?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#101827] p-4">
        <div>
          <h2 className="text-lg font-bold text-white">👑 CS Lords Team & Level Admins Showcase</h2>
          <p className="text-xs text-zinc-400">
            Manage Owner & Level Admins photos, names, bios, levels (Level 1/2/3...), and chat links shown on{" "}
            <Link href="/team" target="_blank" className="text-[#3985FF] hover:underline">
              /team ↗
            </Link>
          </p>
        </div>
        <Link
          href="/team"
          target="_blank"
          className="w-full rounded-xl bg-[#1E6EFF] px-4 py-2 text-center text-xs font-bold text-white hover:bg-[#3985FF] sm:w-auto"
        >
          Preview /team ↗
        </Link>
      </div>

      {msg && (
        <div className="rounded-xl border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-4 py-2.5 text-xs font-semibold text-white">
          {msg}
        </div>
      )}

      {/* Add New Team Member */}
      <form onSubmit={handleAdd} className="grid gap-3 rounded-xl border border-white/10 bg-[#101827] p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">+ Add Owner or Level Admin</h3>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-300">
            <input type="checkbox" checked={isOwner} onChange={(e) => setIsOwner(e.target.checked)} />
            <span>👑 Owner (Top & All Levels)</span>
          </label>
        </div>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="Name (English)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <input
          value={nameAr}
          onChange={(e) => setNameAr(e.target.value)}
          placeholder="الاسم بالعربي (اختياري)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <select
          value={isOwner ? "owner" : levelSlug}
          disabled={isOwner}
          onChange={(e) => setLevelSlug(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF] disabled:opacity-60"
        >
          {isOwner ? (
            <option value="owner">👑 Owner (Above & All Levels)</option>
          ) : (
            levelOptions.map(([slug, label]) => (
              <option key={slug} value={slug}>
                {label}
              </option>
            ))
          )}
        </select>

        <input
          value={roleTitle}
          onChange={(e) => setRoleTitle(e.target.value)}
          placeholder="Role Title EN (e.g. Level 2 Admin)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <input
          value={roleTitleAr}
          onChange={(e) => setRoleTitleAr(e.target.value)}
          placeholder="المسمى الوظيفي بالعربي"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <input
          type="number"
          min="0"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          placeholder="Sort Order (1, 2...)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />

        <input
          value={avatarUrl}
          onChange={(e) => setAvatarUrl(e.target.value)}
          placeholder="Photo URL (https://... or /bg/...)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <div className="flex flex-col gap-1">
          <input
            value={chatUrl}
            onChange={(e) => setChatUrl(e.target.value)}
            placeholder="رقم واتساب / يوزر / رابط (010... أو @user)"
            className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
          {chatUrl.trim() && (
            <span className="truncate px-1 text-[10px] text-emerald-300" dir="ltr">
              → {normalizeChatUrl(chatUrl) || "Invalid link/handle"}
            </span>
          )}
        </div>
        <input
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Short description / bio (EN)"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
        <input
          value={bioAr}
          onChange={(e) => setBioAr(e.target.value)}
          placeholder="وصف مختصر بالعربي"
          className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-white outline-none focus:border-[#1E6EFF] sm:col-span-2"
        />

        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-[#1E6EFF] px-4 py-2 text-sm font-bold text-white hover:bg-[#3985FF] disabled:opacity-50"
        >
          {busy ? "Saving..." : "+ Add Member"}
        </button>
      </form>

      {/* Edit Modal / Inline Form */}
      {editing && (
        <form onSubmit={handleSaveEdit} className="grid gap-3 rounded-xl border border-[#1E6EFF]/50 bg-[#0B111C] p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#3985FF]">✏️ Editing: {editing.name}</h3>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-300">
              <input
                type="checkbox"
                checked={editing.is_owner}
                onChange={(e) => setEditing({ ...editing, is_owner: e.target.checked })}
              />
              <span>👑 Owner (Top & All Levels)</span>
            </label>
          </div>
          <input
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            required
            placeholder="Name (EN)"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <input
            value={editing.name_ar || ""}
            onChange={(e) => setEditing({ ...editing, name_ar: e.target.value })}
            placeholder="الاسم بالعربي"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <select
            value={editing.is_owner ? "owner" : editing.level_slug}
            disabled={editing.is_owner}
            onChange={(e) => setEditing({ ...editing, level_slug: e.target.value })}
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white disabled:opacity-60"
          >
            {editing.is_owner ? (
              <option value="owner">👑 Owner (Above & All Levels)</option>
            ) : (
              levelOptions.map(([slug, label]) => (
                <option key={slug} value={slug}>
                  {label}
                </option>
              ))
            )}
          </select>
          <input
            value={editing.role_title}
            onChange={(e) => setEditing({ ...editing, role_title: e.target.value })}
            placeholder="Role Title (EN)"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <input
            value={editing.role_title_ar || ""}
            onChange={(e) => setEditing({ ...editing, role_title_ar: e.target.value })}
            placeholder="المسمى الوظيفي بالعربي"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <input
            type="number"
            min="0"
            value={editing.sort_order}
            onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })}
            placeholder="Sort Order"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <input
            value={editing.avatar_url || ""}
            onChange={(e) => setEditing({ ...editing, avatar_url: e.target.value })}
            placeholder="Photo URL (https://...)"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <div className="flex flex-col gap-1">
            <input
              value={editing.chat_url || ""}
              onChange={(e) => setEditing({ ...editing, chat_url: e.target.value })}
              placeholder="رقم واتساب / يوزر / رابط (010... أو @user)"
              className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
            />
            {(editing.chat_url || "").trim() && (
              <span className="truncate px-1 text-[10px] text-emerald-300" dir="ltr">
                → {normalizeChatUrl(editing.chat_url) || "Invalid link/handle"}
              </span>
            )}
          </div>
          <input
            value={editing.bio || ""}
            onChange={(e) => setEditing({ ...editing, bio: e.target.value })}
            placeholder="Description (EN)"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
          />
          <input
            value={editing.bio_ar || ""}
            onChange={(e) => setEditing({ ...editing, bio_ar: e.target.value })}
            placeholder="الوصف بالعربي"
            className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white sm:col-span-2"
          />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
            <button type="submit" disabled={busy} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500">
              Save Changes
            </button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Existing Members List */}
      <div className="flex flex-col gap-2">
        {members.map((m) => (
          <div
            key={m.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
              m.is_owner ? "border-amber-400/40 bg-amber-500/[0.06]" : "border-white/10 bg-[#101827]"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              {m.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.avatar_url} alt={m.name} className="h-11 w-11 shrink-0 rounded-full object-cover border border-white/20" />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">
                  {m.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                  <span>{m.name}</span>
                  {m.name_ar && m.name_ar !== m.name && <span className="text-xs font-normal text-zinc-400">({m.name_ar})</span>}
                  {m.is_owner ? (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-300">👑 Owner (All Levels)</span>
                  ) : (
                    <span className="rounded-full bg-[#1E6EFF]/20 px-2 py-0.5 text-[10px] text-[#3985FF]">{m.level_slug}</span>
                  )}
                  {!m.visible && <span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">Hidden</span>}
                </div>
                <div className="mt-0.5 truncate text-xs text-zinc-400">
                  {m.role_title} • Order #{m.sort_order} {m.chat_url ? "• 💬 Chat linked" : "• No chat URL"}
                </div>
              </div>
            </div>
            <div className="flex w-full items-center justify-end gap-2 text-xs sm:w-auto">
              <button type="button" onClick={() => setEditing(m)} className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">
                ✏️ Edit
              </button>
              <button type="button" onClick={() => toggleVisible(m)} className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">
                {m.visible ? "Hide" : "Show"}
              </button>
              <button type="button" onClick={() => handleDelete(m.id, m.name)} className="rounded-lg bg-red-500/20 px-3 py-1.5 text-red-300 hover:bg-red-500/30">
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
