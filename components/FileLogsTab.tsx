"use client";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { FileActivityLogs } from "@/lib/storage";

function formatCairoTime(ts: string, isAr: boolean) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(isAr ? "ar-EG" : "en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "short",
    timeStyle: "medium",
    hour12: true,
  });
}

function fileActionMeta(action: string, isAr: boolean) {
  if (action === "files.add") {
    return { label: isAr ? "➕ إضافة ملف" : "➕ File Added", cls: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200" };
  }
  if (action === "files.bulk-add") {
    return { label: isAr ? "📦 إضافة مجمعة" : "📦 Bulk Files Added", cls: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200" };
  }
  if (action === "files.update") {
    return { label: isAr ? "✏️ تعديل ملف" : "✏️ File Edited", cls: "border-sky-500/40 bg-sky-500/20 text-sky-200" };
  }
  if (action === "files.delete") {
    return { label: isAr ? "🗑️ حذف ملف" : "🗑️ File Deleted", cls: "border-red-500/40 bg-red-500/20 text-red-200" };
  }
  if (action.startsWith("folders.")) {
    return { label: isAr ? `📁 ${action}` : `📁 ${action}`, cls: "border-indigo-500/40 bg-indigo-500/20 text-indigo-200" };
  }
  if (action.startsWith("subjects.") || action.startsWith("years.") || action.startsWith("sections.")) {
    return { label: isAr ? `📘 ${action}` : `📘 ${action}`, cls: "border-cyan-500/40 bg-cyan-500/20 text-cyan-200" };
  }
  return { label: isAr ? `⏳ ${action}` : `⏳ ${action}`, cls: "border-amber-500/40 bg-amber-500/20 text-amber-200" };
}

export default function FileLogsTab({
  data,
  lang = "en",
}: {
  data: FileActivityLogs;
  lang?: Lang;
}) {
  const isAr = lang === "ar";
  const [kind, setKind] = useState<"all" | "adds" | "updates" | "deletes" | "structure" | "approvals">("all");
  const [userFilter, setUserFilter] = useState("all");
  const [query, setQuery] = useState("");

  const { totals, logs } = data;
  const users = Array.from(new Set(logs.map((l) => l.username || "unknown"))).sort();
  const q = query.trim().toLowerCase();

  const filtered = logs.filter((item) => {
    const act = item.action;
    if (kind === "adds" && act !== "files.add" && act !== "files.bulk-add") return false;
    if (kind === "updates" && act !== "files.update") return false;
    if (kind === "deletes" && act !== "files.delete") return false;
    if (
      kind === "structure" &&
      !act.startsWith("folders.") &&
      !act.startsWith("subjects.") &&
      !act.startsWith("years.") &&
      !act.startsWith("sections.")
    ) {
      return false;
    }
    if (kind === "approvals" && !act.startsWith("approval.")) return false;
    if (userFilter !== "all" && item.username !== userFilter) return false;
    if (q) {
      const hay = [item.action, item.username, item.target || "", item.ip || "", ...item.after].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-3" dir={isAr ? "rtl" : "ltr"}>
      {/* KPI Summary Cards */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-emerald-200">
            {isAr ? "➕ إضافات الملفات" : "➕ File Additions"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-300">
            {totals.fileAdds.toLocaleString("en-US")}{" "}
            <span className="text-xs font-medium text-emerald-200/80">{isAr ? "عملية" : "ops"}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {totals.filesAddedItems.toLocaleString("en-US")} {isAr ? "ملف مضاف إجمالاً" : "total files added"}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E6EFF]/35 bg-[#1E6EFF]/[0.08] p-3">
          <div className="text-[11px] font-semibold text-sky-200">
            {isAr ? "✏️ تعديلات الملفات" : "✏️ File Edits & Reorders"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#3985FF]">
            {totals.fileUpdates.toLocaleString("en-US")}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {isAr ? "تغيير اسم أو ترتيب ملفات" : "Renames & reordering"}
          </div>
        </div>

        <div className="rounded-xl border border-red-400/35 bg-red-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-red-200">
            {isAr ? "🗑️ عمليات الحذف" : "🗑️ File Deletions"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-red-300">
            {totals.fileDeletes.toLocaleString("en-US")}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {isAr ? "ملفات محذوفة من المنصة" : "Removed files logged"}
          </div>
        </div>

        <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.08] p-3">
          <div className="text-[11px] font-semibold text-amber-200">
            {isAr ? "📁 المجلدات والمواد والموافقات" : "📁 Folders, Subjects & Approvals"}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-amber-300">
            {(totals.contentChanges + totals.approvals).toLocaleString("en-US")}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-400">
            {totals.contentChanges} {isAr ? "مجلد/مادة" : "structure"} • {totals.approvals} {isAr ? "موافقات" : "approvals"}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 p-2.5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", isAr ? `الكل (${logs.length})` : `All (${logs.length})`],
              ["adds", isAr ? "➕ إضافات الملفات" : "➕ Additions"],
              ["updates", isAr ? "✏️ تعديلات الملفات" : "✏️ Edits"],
              ["deletes", isAr ? "🗑️ حذف" : "🗑️ Deletes"],
              ["structure", isAr ? "📁 مجلدات ومواد" : "📁 Folders/Subjects"],
              ["approvals", isAr ? "⏳ الموافقات" : "⏳ Approvals"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                kind === k ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-black/60 px-2.5 py-1.5 text-xs text-white outline-none"
          >
            <option value="all">{isAr ? "كل الأدمنز" : "All Admins"}</option>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isAr ? "ابحث باسم الملف أو المادة..." : "Search file, subject, folder..."}
            className="min-w-[180px] flex-1 rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white outline-none focus:border-[#1E6EFF]"
          />
        </div>
      </div>

      {/* Detailed Chronological File Activity List */}
      {!filtered.length ? (
        <div className="rounded-xl border border-white/10 bg-black/30 p-6 text-center text-xs text-zinc-400">
          {isAr ? "لا توجد عمليات ملفات مطابقة لهذا الفلتر." : "No matching file activity logs found."}
        </div>
      ) : (
        <div className="max-h-[540px] overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-2.5">
          <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-zinc-400">
            <span>
              {isAr
                ? `عرض ${filtered.length} من ${totals.totalEvents} عملية (الأحدث أولاً)`
                : `Showing ${filtered.length} of ${totals.totalEvents} file/content operations (newest first)`}
            </span>
          </div>
          <ul className="flex flex-col gap-2">
            {filtered.map((item) => {
              const meta = fileActionMeta(item.action, isAr);
              return (
                <li
                  key={item.id || `${item.ts}-${item.action}-${item.target}`}
                  className="flex flex-col gap-1.5 rounded-lg border border-white/10 bg-[#0B111C] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="font-bold text-emerald-300">👤 {item.username}</span>
                      {item.target && (
                        <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-sky-300" dir="ltr">
                          {item.target}
                        </span>
                      )}
                      {item.ip && (
                        <span className="text-[10px] text-zinc-500" dir="ltr">
                          IP: {item.ip}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-400">{formatCairoTime(item.ts, isAr)}</span>
                  </div>

                  {item.after.length > 0 && (
                    <div className="mt-1 flex flex-col gap-1 rounded-md border border-white/5 bg-black/40 p-2" dir="ltr">
                      {item.after.map((detail, idx) => (
                        <div key={idx} className="break-all font-mono text-[11px] text-zinc-200">
                          • {detail}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
