"use client";
import { useEffect, useState } from "react";
import type { Permissions } from "@/lib/auth";
import type { Lang } from "@/lib/i18n";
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
  canManageAnnouncements: false,
  canManageStaff: false,
  canManageRequests: false,
  canViewLeaderboard: false,
  requiresApproval: false,
};

export default function UsersManager({
  allYears,
  allSubjects,
  lang = "en",
}: {
  allYears: YearItem[];
  allSubjects: Subject[];
  lang?: Lang;
}) {
  const isAr = lang === "ar";
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [perms, setPerms] = useState<Permissions>(DEFAULT_EDITOR_PERMS);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPerms, setEditPerms] = useState<Permissions>(DEFAULT_EDITOR_PERMS);
  const [editPassword, setEditPassword] = useState("");
  const [showEditPw, setShowEditPw] = useState(false);
  const [pwEditId, setPwEditId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);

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
                        {s.section && (
                          <div className="mb-1 text-[10px] text-amber-300/80">
                            📁 {y.sections?.find((x) => x.slug === s.section)?.nameAr || s.section}
                          </div>
                        )}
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
    setErr("");
    const r = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password, permissions: perms }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(isAr ? `تم إنشاء حساب "${username.trim()}" بنجاح.` : `Created user "${username.trim()}".`);
      setUsername("");
      setPassword("");
      setPerms(DEFAULT_EDITOR_PERMS);
      void load();
    } else {
      setErr(d.error || (isAr ? "فشل إنشاء الحساب." : "Failed to create user."));
    }
  }

  async function toggleDisable(u: SafeUser) {
    setBusy(true);
    setMsg("");
    setErr("");
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, disabled: !u.disabled }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(
        isAr
          ? `${u.disabled ? "تم تفعيل" : "تم تعطيل"} حساب "${u.username}".`
          : `${u.disabled ? "Enabled" : "Disabled"} "${u.username}".`
      );
      void load();
    } else {
      const d = await r.json().catch(() => ({}));
      setErr(d.error || (isAr ? "فشل تحديث حالة الحساب." : "Failed to update user."));
    }
  }

  async function deleteUser(u: SafeUser) {
    if (!confirm(isAr ? `حذف المستخدم "${u.username}"؟` : `Delete user "${u.username}"?`)) return;
    setBusy(true);
    setMsg("");
    setErr("");
    const r = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(isAr ? `تم حذف "${u.username}".` : `Deleted "${u.username}".`);
      void load();
    } else {
      const d = await r.json().catch(() => ({}));
      setErr(d.error || (isAr ? "فشل حذف المستخدم." : "Failed to delete user."));
    }
  }

  async function saveEditPerms(id: string) {
    setMsg("");
    setErr("");
    if (editPassword.length > 0 && editPassword.trim().length < 4) {
      setErr(isAr ? "كلمة المرور يجب أن لا تقل عن 4 أحرف." : "Password must be at least 4 characters.");
      return;
    }
    setBusy(true);
    const payload: Record<string, unknown> = { id, permissions: editPerms };
    if (editPassword.trim().length >= 4) payload.password = editPassword;
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(
        editPassword
          ? isAr ? "تم تحديث الصلاحيات وكلمة المرور." : "Updated permissions and password."
          : isAr ? "تم تحديث الصلاحيات." : "Updated user permissions."
      );
      setEditingId(null);
      setEditPassword("");
      setShowEditPw(false);
      void load();
    } else {
      setErr(d.error || (isAr ? "فشل تحديث الصلاحيات." : "Failed to update permissions."));
    }
  }

  async function savePassword(u: SafeUser, e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (newPassword.trim().length < 4) {
      setErr(isAr ? "كلمة المرور الجديدة يجب أن لا تقل عن 4 أحرف." : "New password must be at least 4 characters.");
      return;
    }
    setBusy(true);
    const r = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, password: newPassword }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(isAr ? `تم تغيير كلمة المرور للمستخدم "${u.username}".` : `Password updated for "${u.username}".`);
      setPwEditId(null);
      setNewPassword("");
      setShowNewPw(false);
      void load();
    } else {
      setErr(d.error || (isAr ? "فشل تحديث كلمة المرور." : "Failed to update password."));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {(msg || err) && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            err
              ? "border-red-500/40 bg-red-500/15 text-red-200"
              : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
          }`}
        >
          {err || msg}
        </div>
      )}

      <form onSubmit={createUser} className="flex flex-col gap-4 rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="text-base font-semibold">
          {isAr ? "إضافة أدمن / محرر جديد" : "Add New Admin / Editor"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={isAr ? "اسم المستخدم (Username)" : "Username"}
            className="rounded-lg bg-black/60 p-3 text-sm"
          />
          <div className="relative">
            <input
              type={showCreatePw ? "text" : "password"}
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isAr ? "كلمة المرور (4 أحرف على الأقل)" : "Password (min 4 chars)"}
              className="w-full rounded-lg bg-black/60 p-3 pe-10 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowCreatePw((v) => !v)}
              aria-label={showCreatePw ? "Hide password" : "Show password"}
              className="absolute inset-y-0 end-3 flex items-center text-xs text-zinc-400 hover:text-white"
            >
              {showCreatePw ? "🙈" : "👁️"}
            </button>
          </div>
        </div>

        <ScopePicker value={perms} onChange={setPerms} />

        <div className="flex flex-wrap gap-4 rounded-lg bg-black/40 p-3 text-xs">
          {(
            [
              ["canAdd", "Can Add"],
              ["canEdit", "Can Edit / Rename / Reorder"],
              ["canDelete", "Can Delete"],
              ["canManageYears", "Manage Years"],
              ["canManageSubjects", "Manage Subjects"],
              ["canViewLogs", "View Site Logs"],
              ["canManageAnnouncements", "Manage Announcements"],
              ["canManageStaff", "Manage Staff Emails"],
              ["canManageRequests", "Manage Student Requests"],
              ["canViewLeaderboard", "View Exam Leaderboard"],
              ["requiresApproval", "Requires Owner Approval (يحتاج موافقة المالك)"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={!!perms[key]}
                onChange={(e) => setPerms({ ...perms, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button type="submit" disabled={busy} className="glass p-3 text-sm font-semibold disabled:opacity-50">
          {isAr ? "إنشاء الحساب" : "Create User"}
        </button>
      </form>

      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 text-base font-semibold">
          {isAr ? `المستخدمون الحاليون (${users.length})` : `Existing Users (${users.length})`}
        </h2>
        <div className="flex flex-col gap-2">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-black/50 p-3 text-xs">
              <div>
                <div className="font-semibold text-sm">
                  {u.username}{" "}
                  <span className="ms-1 rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase">{u.role}</span>
                  {u.disabled && (
                    <span className="ms-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">
                      {isAr ? "معطل" : "Disabled"}
                    </span>
                  )}
                </div>
                {u.role === "editor" && u.permissions && (
                  <div className="mt-1 opacity-70">
                    Years: {u.permissions.years.join(", ")} • Subjects: {u.permissions.subjects.join(", ")} •{" "}
                    {[
                      u.permissions.canAdd && "Add",
                      u.permissions.canEdit && "Edit",
                      u.permissions.canDelete && "Delete",
                      u.permissions.canViewLogs && "Logs",
                      u.permissions.requiresApproval && "⏳ Approval Required",
                    ]
                      .filter(Boolean)
                      .join(", ") || "Read-only"}
                  </div>
                )}
              </div>
              {u.role !== "owner" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (pwEditId === u.id) {
                        setPwEditId(null);
                        setNewPassword("");
                        setShowNewPw(false);
                      } else {
                        setPwEditId(u.id);
                        setNewPassword("");
                        setShowNewPw(false);
                        setEditingId(null);
                      }
                    }}
                    className={`rounded px-2.5 py-1 font-medium ${
                      pwEditId === u.id ? "bg-amber-500 text-black font-semibold" : "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                    }`}
                  >
                    {pwEditId === u.id
                      ? isAr ? "إغلاق الباسورد" : "Close Password"
                      : isAr ? "🔑 تغيير الباسورد" : "🔑 Password"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (editingId === u.id) {
                        setEditingId(null);
                        setEditPassword("");
                        setShowEditPw(false);
                      } else {
                        setEditingId(u.id);
                        setEditPerms(u.permissions || DEFAULT_EDITOR_PERMS);
                        setEditPassword("");
                        setShowEditPw(false);
                        setPwEditId(null);
                      }
                    }}
                    className="rounded bg-sky-500/20 px-2.5 py-1 text-sky-300 hover:bg-sky-500/30"
                  >
                    {editingId === u.id
                      ? isAr ? "إغلاق" : "Close"
                      : isAr ? "تعديل الصلاحيات" : "Edit Permissions"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleDisable(u)}
                    className="rounded bg-white/10 px-2.5 py-1 hover:bg-white/20"
                  >
                    {u.disabled ? (isAr ? "تفعيل" : "Enable") : (isAr ? "تعطيل" : "Disable")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => deleteUser(u)}
                    className="rounded bg-red-500/20 px-2.5 py-1 text-red-300 hover:bg-red-500/30"
                  >
                    {isAr ? "حذف" : "Delete"}
                  </button>
                </div>
              )}
              {pwEditId === u.id && (
                <form
                  onSubmit={(e) => savePassword(u, e)}
                  className="mt-2 flex w-full flex-col gap-2 rounded-lg border border-amber-400/30 bg-amber-500/[0.06] p-3 sm:flex-row sm:items-center"
                >
                  <span className="text-xs font-semibold text-amber-200">
                    {isAr ? `كلمة مرور جديدة لـ ${u.username}:` : `New password for ${u.username}:`}
                  </span>
                  <div className="relative flex-1">
                    <input
                      type={showNewPw ? "text" : "password"}
                      required
                      minLength={4}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={isAr ? "أدخل الباسورد الجديد (4 أحرف على الأقل)" : "Enter new password (min 4 chars)"}
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 pe-10 text-xs text-white outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 end-2.5 flex items-center text-xs text-zinc-400 hover:text-white"
                    >
                      {showNewPw ? "🙈" : "👁️"}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
                    >
                      {isAr ? "حفظ الباسورد" : "Save Password"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwEditId(null);
                        setNewPassword("");
                        setShowNewPw(false);
                      }}
                      className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white hover:bg-white/20"
                    >
                      {isAr ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                </form>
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
                        ["canManageAnnouncements", "Announcements"],
                        ["canManageStaff", "Staff"],
                        ["canManageRequests", "Requests"],
                        ["canViewLeaderboard", "Leaderboard"],
                        ["requiresApproval", "Requires Approval"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex cursor-pointer items-center gap-1.5">
                        <input type="checkbox" checked={!!editPerms[key]} onChange={(e) => setEditPerms({ ...editPerms, [key]: e.target.checked })} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-black/40 p-2.5 sm:flex-row sm:items-center">
                    <span className="text-[11px] font-medium text-zinc-300">
                      {isAr ? "تغيير الباسورد (اختياري):" : "New Password (optional):"}
                    </span>
                    <div className="relative flex-1">
                      <input
                        type={showEditPw ? "text" : "password"}
                        minLength={4}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder={isAr ? "اتركه فارغاً للإبقاء على الحالي" : "Leave blank to keep current password"}
                        className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 pe-9 text-xs text-white outline-none focus:border-[#1E6EFF]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPw((v) => !v)}
                        aria-label={showEditPw ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 end-2.5 flex items-center text-xs text-zinc-400 hover:text-white"
                      >
                        {showEditPw ? "🙈" : "👁️"}
                      </button>
                    </div>
                  </div>
                  <button type="button" disabled={busy} onClick={() => saveEditPerms(u.id)} className="glass px-4 py-1.5 font-semibold">
                    {isAr ? "حفظ التعديلات" : "Save Changes"}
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
