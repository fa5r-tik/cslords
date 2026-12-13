"use client";
import { useEffect, useState } from "react";
import type { Permissions } from "@/lib/auth";
import type { Subject, YearItem } from "@/lib/years";

type SafeUser = {
  id: string;
  username: string;
  role: "owner" | "editor";
  permissions?: Permissions;
  createdAt: string;
  disabled: boolean;
};

const DEFAULT_EDITOR_PERMS: Permissions = {
  years: ["*"],
  subjects: ["*"],
  folders: ["*"],
  canAdd: true,
  canEdit: true,
  canDelete: false,
  canManageYears: false,
  canManageSubjects: false,
  canViewLogs: false,
};

export default function UsersManager({ allYears, allSubjects }: { allYears: YearItem[]; allSubjects: Subject[] }) {
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [perms, setPerms] = useState<Permissions>(DEFAULT_EDITOR_PERMS);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPerms, setEditPerms] = useState<Permissions>(DEFAULT_EDITOR_PERMS);

  const allCategoryOptions = allSubjects.flatMap((s) =>
    s.folders.map((f) => ({ key: `${s.slug}:${f.slug}`, label: `${s.name} / ${f.name}` }))
  );

  async function load() {
    const r = await fetch("/api/admin/users", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      setUsers(d.users || []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function toggleScope(list: string[], val: string): string[] {
    if (val === "*") return ["*"];
    const clean = list.filter((x) => x !== "*");
    const next = clean.includes(val) ? clean.filter((x) => x !== val) : [...clean, val];
    return next.length ? next : ["*"];
  }

  function ScopePicker({ value, onChange }: { value: Permissions; onChange: (p: Permissions) => void }) {
    const folders = value.folders || ["*"];
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
          <span className="text-xs font-semibold opacity-80">Scope (Years → Subjects → Categories)</span>
          <button
            type="button"
            onClick={() => onChange({ ...value, years: ["*"], subjects: ["*"], folders: ["*"] })}
            className={`rounded-md px-2.5 py-1 text-xs ${
              value.years.includes("*") && value.subjects.includes("*") && folders.includes("*")
                ? "bg-emerald-500/30 font-semibold text-emerald-200"
                : "bg-black/50 opacity-70 hover:opacity-100"
            }`}
          >
            All Access (*)
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {allYears.map((y) => {
            const yearSubs = allSubjects.filter((s) => (s.year || "year-1") === y.slug);
            const yearActive = !value.years.includes("*") && value.years.includes(y.slug);
            return (
              <div key={y.slug} className="rounded-lg border border-white/10 bg-black/40 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onChange({ ...value, years: toggleScope(value.years, y.slug) })}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      yearActive ? "bg-emerald-500/30 text-emerald-200" : "bg-white/10 opacity-80 hover:opacity-100"
                    }`}
                  >
                    🎓 {y.nameAr || y.name}
                  </button>
                  <span className="text-[10px] opacity-50">{yearSubs.length} subjects</span>
                </div>
                <div className="flex flex-col gap-2 pl-2 border-l border-white/10">
                  {yearSubs.map((s) => {
                    const subActive = !value.subjects.includes("*") && value.subjects.includes(s.slug);
                    return (
                      <div key={s.id} className="rounded bg-black/40 p-2">
                        <button
                          type="button"
                          onClick={() => onChange({ ...value, subjects: toggleScope(value.subjects, s.slug) })}
                          className={`mb-1.5 rounded px-2 py-0.5 text-xs font-medium ${
                            subActive ? "bg-sky-500/30 text-sky-200" : "bg-white/10 opacity-80 hover:opacity-100"
                          }`}
                        >
                          📘 {s.name}
                        </button>
                        {s.folders.length > 0 && (
                          <div className="flex flex-wrap gap-1 pl-2">
                            {s.folders.map((f) => {
                              const key = `${s.slug}:${f.slug}`;
                              const fActive = !folders.includes("*") && folders.includes(key);
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => onChange({ ...value, folders: toggleScope(folders, key) })}
                                  className={`rounded px-2 py-0.5 text-[11px] ${
                                    fActive ? "bg-amber-500/30 text-amber-200" : "bg-black/50 opacity-65 hover:opacity-100"
                                  }`}
                                >
                                  📁 {f.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!yearSubs.length && <span className="text-[11px] opacity-50">No subjects</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password, permissions: perms }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Created user "${username.trim()}".`);
      setUsername("");
      setPassword("");
      setPerms(DEFAULT_EDITOR_PERMS);
      void load();
    } else {
      setMsg(d.error || "Failed to create user.");
    }
  }

  async function toggleDisable(u: SafeUser) {
    setBusy(true);
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, disabled: !u.disabled }),
    });
    setBusy(false);
    if (r.ok) void load();
  }

  async function deleteUser(u: SafeUser) {
    if (!confirm(`Delete user "${u.username}"?`)) return;
    setBusy(true);
    const r = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id }),
    });
    setBusy(false);
    if (r.ok) void load();
  }

  async function saveEditPerms(id: string) {
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, permissions: editPerms }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg("Updated user permissions.");
      setEditingId(null);
      void load();
    } else {
      setMsg(d.error || "Failed to update permissions.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={createUser} className="flex flex-col gap-4 rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="text-base font-semibold">Add New Admin / Editor</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="rounded-lg bg-black/60 p-3 text-sm"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 4 chars)"
            className="rounded-lg bg-black/60 p-3 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg bg-black/40 p-3">
            <div className="mb-2 text-xs font-semibold opacity-75">Allowed Years</div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPerms({ ...perms, years: ["*"] })}
                className={`rounded-md px-2.5 py-1 ${perms.years.includes("*") ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
              >
                All Years
              </button>
              {allYears.map((y) => (
                <button
                  key={y.slug}
                  type="button"
                  onClick={() => setPerms({ ...perms, years: toggleScope(perms.years, y.slug) })}
                  className={`rounded-md px-2.5 py-1 ${!perms.years.includes("*") && perms.years.includes(y.slug) ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
                >
                  {y.nameAr || y.name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg bg-black/40 p-3">
            <div className="mb-2 text-xs font-semibold opacity-75">Allowed Subjects</div>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto text-xs">
              <button
                type="button"
                onClick={() => setPerms({ ...perms, subjects: ["*"] })}
                className={`rounded-md px-2.5 py-1 ${perms.subjects.includes("*") ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
              >
                All Subjects
              </button>
              {allSubjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPerms({ ...perms, subjects: toggleScope(perms.subjects, s.slug) })}
                  className={`rounded-md px-2.5 py-1 ${!perms.subjects.includes("*") && perms.subjects.includes(s.slug) ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-lg bg-black/40 p-3 sm:col-span-2">
            <div className="mb-2 text-xs font-semibold opacity-75">Allowed Categories</div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setPerms({ ...perms, folders: ["*"] })}
                className={`rounded-md px-2.5 py-1 ${(perms.folders || ["*"]).includes("*") ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
              >
                All Categories
              </button>
              {allCategoryOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPerms({ ...perms, folders: toggleScope(perms.folders || ["*"], opt.key) })}
                  className={`rounded-md px-2.5 py-1 ${!(perms.folders || ["*"]).includes("*") && (perms.folders || []).includes(opt.key) ? "bg-emerald-500/30 text-emerald-200" : "bg-black/50 opacity-70"}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 rounded-lg bg-black/40 p-3 text-xs">
          {(
            [
              ["canAdd", "Can Add"],
              ["canEdit", "Can Edit / Rename / Reorder"],
              ["canDelete", "Can Delete"],
              ["canManageYears", "Manage Years"],
              ["canManageSubjects", "Manage Subjects"],
              ["canViewLogs", "View Site Logs"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={perms[key]}
                onChange={(e) => setPerms({ ...perms, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button type="submit" disabled={busy} className="glass p-3 text-sm font-semibold disabled:opacity-50">
          Create User
        </button>
        {msg && <p className="text-xs text-emerald-300">{msg}</p>}
      </form>

      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 text-base font-semibold">Existing Users ({users.length})</h2>
        <div className="flex flex-col gap-2">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-black/50 p-3 text-xs">
              <div>
                <div className="font-semibold text-sm">
                  {u.username}{" "}
                  <span className="ml-1 rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase">{u.role}</span>
                  {u.disabled && <span className="ml-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">Disabled</span>}
                </div>
                {u.role === "editor" && u.permissions && (
                  <div className="mt-1 opacity-70">
                    Years: {u.permissions.years.join(", ")} • Subjects: {u.permissions.subjects.join(", ")} •{" "}
                    {[
                      u.permissions.canAdd && "Add",
                      u.permissions.canEdit && "Edit",
                      u.permissions.canDelete && "Delete",
                      u.permissions.canViewLogs && "Logs",
                    ]
                      .filter(Boolean)
                      .join(", ") || "Read-only"}
                  </div>
                )}
              </div>
              {u.role !== "owner" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (editingId === u.id) {
                        setEditingId(null);
                      } else {
                        setEditingId(u.id);
                        setEditPerms(u.permissions || DEFAULT_EDITOR_PERMS);
                      }
                    }}
                    className="rounded bg-sky-500/20 px-2.5 py-1 text-sky-300 hover:bg-sky-500/30"
                  >
                    {editingId === u.id ? "Close" : "Edit Permissions"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleDisable(u)}
                    className="rounded bg-white/10 px-2.5 py-1 hover:bg-white/20"
                  >
                    {u.disabled ? "Enable" : "Disable"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => deleteUser(u)}
                    className="rounded bg-red-500/20 px-2.5 py-1 text-red-300 hover:bg-red-500/30"
                  >
                    Delete
                  </button>
                </div>
              )}
              {editingId === u.id && (
                <div className="mt-3 w-full space-y-3 border-t border-white/10 pt-3">
                  <ScopePicker value={editPerms} onChange={setEditPerms} />
                  <div className="flex flex-wrap gap-3 rounded-lg bg-black/40 p-2.5">
                    {(
                      [
                        ["canAdd", "Add"],
                        ["canEdit", "Edit"],
                        ["canDelete", "Delete"],
                        ["canManageYears", "Manage Years"],
                        ["canManageSubjects", "Manage Subjects"],
                        ["canViewLogs", "View Logs"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={editPerms[key]} onChange={(e) => setEditPerms({ ...editPerms, [key]: e.target.checked })} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <button type="button" disabled={busy} onClick={() => saveEditPerms(u.id)} className="glass px-4 py-1.5 font-semibold">
                    Save Permissions
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
