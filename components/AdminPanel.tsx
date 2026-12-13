"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Permissions } from "@/lib/auth";
import type { SectionItem, Subject, YearItem } from "@/lib/years";
import UsersManager from "./UsersManager";

const ALL_PERMS: Permissions = {
  years: ["*"],
  subjects: ["*"],
  canAdd: true,
  canEdit: true,
  canDelete: true,
  canManageYears: true,
  canManageSubjects: true,
  canViewLogs: true,
};

export default function AdminPanel({
  role = "owner",
  permissions = ALL_PERMS,
  years,
  sections = [],
  subjects,
  allYears,
  allSubjects,
  auditLogs = [],
  visitLogs = [],
  stats = { uniqueIps: 0, totalVisits: 0, totalClicks: 0, onlineNow: 0 },
}: {
  role?: string;
  permissions?: Permissions;
  years: YearItem[];
  sections?: SectionItem[];
  subjects: Subject[];
  allYears?: YearItem[];
  allSubjects?: Subject[];
  auditLogs?: Record<string, unknown>[];
  visitLogs?: Record<string, unknown>[];
  stats?: { uniqueIps: number; totalVisits: number; totalClicks: number; onlineNow?: number };
}) {
  const router = useRouter();
  const [section, setSection] = useState<"content" | "logs" | "users">("content");
  const [yearSlug, setYearSlug] = useState<string>(years[0]?.slug || "year-1");
  const yearSubjects = subjects.filter((s) => (s.year || "year-1") === yearSlug);

  const [subjectSlug, setSubjectSlug] = useState<string>(yearSubjects[0]?.slug || "");
  const currentSubject = yearSubjects.find((s) => s.slug === subjectSlug) || yearSubjects[0];
  const folders = currentSubject
    ? [...currentSubject.folders]
        .filter(
          (f) =>
            !permissions.folders?.length ||
            permissions.folders.includes("*") ||
            permissions.folders.includes(f.slug) ||
            permissions.folders.includes(`${currentSubject.slug}:${f.slug}`)
        )
        .sort((a, b) => a.order - b.order)
    : [];

  const [folderSlug, setFolderSlug] = useState<string>(folders[0]?.slug || "");
  const currentFolder = folders.find((f) => f.slug === folderSlug) || folders[0];

  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const y = p.get("year");
    const s = p.get("subject");
    const f = p.get("folder");
    if (y && years.some((x) => x.slug === y)) setYearSlug(y);
    if (s) setSubjectSlug(s);
    if (f) setFolderSlug(f);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    if (yearSlug) params.set("year", yearSlug);
    if (currentSubject?.slug) params.set("subject", currentSubject.slug);
    else params.delete("subject");
    if (currentFolder?.slug) params.set("folder", currentFolder.slug);
    else params.delete("folder");
    window.history.replaceState(null, "", `?${params.toString()}`);
  }, [hydrated, yearSlug, currentSubject?.slug, currentFolder?.slug]);

  const [newYearName, setNewYearName] = useState("");
  const [newYearAr, setNewYearAr] = useState("");
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectAr, setNewSubjectAr] = useState("");
  const [newSecName, setNewSecName] = useState("");
  const [newSecAr, setNewSecAr] = useState("");
  const [newSecAuthor, setNewSecAuthor] = useState("");
  const [moveYear, setMoveYear] = useState(yearSlug);
  const [moveSection, setMoveSection] = useState(currentSubject?.section || "");
  const [subjectBanner, setSubjectBanner] = useState(currentSubject?.image || "");

  const yearSections = sections.filter((sec) => sec.year === yearSlug).sort((a, b) => a.order - b.order);

  useEffect(() => {
    setSubjectBanner(currentSubject?.image || "");
    setMoveYear(currentSubject?.year || yearSlug);
    setMoveSection(currentSubject?.section || "");
  }, [currentSubject?.slug, currentSubject?.image, currentSubject?.year, currentSubject?.section, yearSlug]);

  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [fileName, setFileName] = useState("");
  const [fileLink, setFileLink] = useState("");
  const [fileDesc, setFileDesc] = useState("");
  const [lines, setLines] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [logTab, setLogTab] = useState<"by_ip" | "visits" | "audit">("by_ip");
  const [liveVisits, setLiveVisits] = useState<Record<string, unknown>[]>(visitLogs);
  const [liveAudit, setLiveAudit] = useState<Record<string, unknown>[]>(auditLogs);
  const [liveStats, setLiveStats] = useState(stats);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const id = setInterval(async () => {
      if (inFlight || !active) return;
      inFlight = true;
      try {
        const r = await fetch(`/api/admin/logs?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok || !active) return;
        const d = await r.json();
        if (Array.isArray(d.visitLogs)) setLiveVisits(d.visitLogs);
        if (Array.isArray(d.auditLogs)) setLiveAudit(d.auditLogs);
        if (d.stats) setLiveStats(d.stats);
      } catch {
        // ignore polling errors
      } finally {
        inFlight = false;
      }
    }, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  const [busy, setBusy] = useState(false);

  function onYearChange(nextYear: string) {
    setYearSlug(nextYear);
    const nextSubs = subjects.filter((s) => (s.year || "year-1") === nextYear);
    const firstSub = nextSubs[0];
    setSubjectSlug(firstSub?.slug || "");
    const nextFolders = firstSub ? [...firstSub.folders].sort((a, b) => a.order - b.order) : [];
    setFolderSlug(nextFolders[0]?.slug || "");
    setMsg("");
  }

  function onSubjectChange(slug: string) {
    setSubjectSlug(slug);
    const nextSub = yearSubjects.find((s) => s.slug === slug);
    const nextFolders = nextSub ? [...nextSub.folders].sort((a, b) => a.order - b.order) : [];
    setFolderSlug(nextFolders[0]?.slug || "");
    setMsg("");
  }

  async function addSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: yearSlug, name: newSubjectName.trim(), nameAr: newSubjectAr.trim() || undefined }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Added subject "${d.subject.name}" to ${years.find((y) => y.slug === yearSlug)?.nameAr || yearSlug}.`);
      setNewSubjectName("");
      setNewSubjectAr("");
      setSubjectSlug(d.subject.slug);
      setFolderSlug(d.subject.folders[0]?.slug || "");
      router.refresh();
    } else {
      setMsg(d.error || "Failed to add subject.");
    }
  }

  async function addYear(e: React.FormEvent) {
    e.preventDefault();
    if (!newYearName.trim()) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/years", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newYearName.trim(), nameAr: newYearAr.trim() || undefined }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Added year "${d.year.nameAr || d.year.name}".`);
      setNewYearName("");
      setNewYearAr("");
      setYearSlug(d.year.slug);
      setSubjectSlug("");
      setFolderSlug("");
      router.refresh();
    } else {
      setMsg(d.error || "Failed to add year.");
    }
  }

  async function deleteYear(slug: string, label: string) {
    setBusy(true);
    const r = await fetch("/api/admin/years", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: slug }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(`Deleted year "${label}".`);
      if (yearSlug === slug) {
        const remaining = years.filter((y) => y.slug !== slug);
        onYearChange(remaining[0]?.slug || "");
      }
      router.refresh();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(d.error || "Failed to delete year.");
    }
  }

  async function patchApi(url: string, body: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setMsg("");
    const r = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(successMsg);
      router.refresh();
    } else {
      setMsg(d.error || "Update failed.");
    }
  }

  async function deleteSubject(slug: string, name: string) {
    if (!confirm(`Delete subject "${name}" and all its files?`)) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/subjects", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: slug }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Deleted subject "${name}".`);
      if (subjectSlug === slug) {
        const remaining = yearSubjects.filter((s) => s.slug !== slug);
        setSubjectSlug(remaining[0]?.slug || "");
        setFolderSlug(remaining[0]?.folders[0]?.slug || "");
      }
      router.refresh();
    } else {
      setMsg(d.error || "Failed to delete subject.");
    }
  }

  async function saveBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSubject) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: currentSubject.slug, image: subjectBanner.trim() }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Updated banner for "${currentSubject.name}".`);
      router.refresh();
    } else {
      setMsg(d.error || "Failed to update banner.");
    }
  }

  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    if (!newSecName.trim()) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/sections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        year: yearSlug,
        name: newSecName.trim(),
        nameAr: newSecAr.trim() || undefined,
        author: newSecAuthor.trim() || undefined,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Added section "${d.section.name}".`);
      setNewSecName("");
      setNewSecAr("");
      setNewSecAuthor("");
      router.refresh();
    } else {
      setMsg(d.error || "Failed to add section.");
    }
  }

  async function deleteSection(slug: string, name: string) {
    if (!confirm(`Delete section "${name}"? Subjects inside will become unassigned.`)) return;
    setBusy(true);
    const r = await fetch("/api/admin/sections", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: yearSlug, section: slug }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(`Deleted section "${name}".`);
      router.refresh();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(d.error || "Failed to delete section.");
    }
  }

  async function addSingleFile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSubject || !currentFolder) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: currentSubject.slug,
        folder: currentFolder.slug,
        name: fileName,
        link: fileLink,
        description: fileDesc,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Added "${fileName}" to ${currentSubject.name} / ${currentFolder.name}.`);
      setFileName("");
      setFileLink("");
      setFileDesc("");
      router.refresh();
    } else {
      setMsg(d.error || "Failed to add file.");
    }
  }

  async function addBulkFiles() {
    if (!currentSubject || !currentFolder) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: currentSubject.slug,
        folder: currentFolder.slug,
        lines,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? `Added ${d.added.length}. Rejected ${d.rejected.length}.` : d.error);
    if (r.ok) {
      if (!d.rejected.length) setLines("");
      router.refresh();
    }
  }

  async function deleteFile(fileId: string, name: string) {
    if (!currentSubject || !currentFolder) return;
    setBusy(true);
    const r = await fetch("/api/admin/files", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: currentSubject.slug, folder: currentFolder.slug, fileId }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(`Deleted "${name}".`);
      router.refresh();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(d.error || "Failed to delete file.");
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSubject || !newCategory.trim()) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: currentSubject.slug, name: newCategory.trim() }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg(`Added category "${d.folder.name}" to ${currentSubject.name}.`);
      setNewCategory("");
      setFolderSlug(d.folder.slug);
      router.refresh();
    } else {
      setMsg(d.error || "Failed to add category.");
    }
  }

  async function deleteCategory(slug: string, name: string) {
    if (!currentSubject) return;
    setBusy(true);
    const r = await fetch("/api/admin/folders", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: currentSubject.slug, folder: slug }),
    });
    setBusy(false);
    if (r.ok) {
      setMsg(`Deleted category "${name}" from ${currentSubject.name}.`);
      if (folderSlug === slug) {
        const remaining = folders.filter((f) => f.slug !== slug);
        setFolderSlug(remaining[0]?.slug || "");
      }
      router.refresh();
    } else {
      const d = await r.json().catch(() => ({}));
      setMsg(d.error || "Failed to delete category.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-sm">
        <button
          type="button"
          onClick={() => setSection("content")}
          className={`rounded-lg px-4 py-2 font-semibold transition ${section === "content" ? "bg-white/20 text-white" : "bg-black/40 opacity-70 hover:opacity-100"}`}
        >
          📁 Content
        </button>
        {permissions.canViewLogs && (
          <button
            type="button"
            onClick={() => setSection("logs")}
            className={`rounded-lg px-4 py-2 font-semibold transition ${section === "logs" ? "bg-white/20 text-white" : "bg-black/40 opacity-70 hover:opacity-100"}`}
          >
            📊 Live Logs
          </button>
        )}
        {role === "owner" && (
          <button
            type="button"
            onClick={() => setSection("users")}
            className={`rounded-lg px-4 py-2 font-semibold transition ${section === "users" ? "bg-white/20 text-white" : "bg-black/40 opacity-70 hover:opacity-100"}`}
          >
            👥 Users & Permissions
          </button>
        )}
      </div>

      {section === "users" && role === "owner" && (
        <UsersManager allYears={allYears || years} allSubjects={allSubjects || subjects} />
      )}

      {section === "content" && (
        <>
      {/* Year, Subject & Category Selectors */}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="opacity-70">Academic Year</span>
          <select
            value={yearSlug}
            onChange={(e) => onYearChange(e.target.value)}
            className="rounded-lg bg-black/60 p-3"
          >
            {years.map((y) => (
              <option key={y.slug} value={y.slug}>
                {y.nameAr ? `${y.nameAr} (${y.name})` : y.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="opacity-70">Subject</span>
          <select
            value={currentSubject?.slug || ""}
            onChange={(e) => onSubjectChange(e.target.value)}
            disabled={!yearSubjects.length}
            className="rounded-lg bg-black/60 p-3"
          >
            {yearSubjects.length ? (
              yearSubjects.map((s) => (
                <option key={s.id} value={s.slug}>
                  {s.name} {s.nameAr ? `(${s.nameAr})` : ""}
                </option>
              ))
            ) : (
              <option value="">No subjects in this year</option>
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="opacity-70">Category</span>
          <select
            value={currentFolder?.slug || ""}
            onChange={(e) => setFolderSlug(e.target.value)}
            disabled={!folders.length}
            className="rounded-lg bg-black/60 p-3"
          >
            {folders.length ? (
              folders.map((f) => (
                <option key={f.id} value={f.slug}>
                  {f.name} ({f.files.length})
                </option>
              ))
            ) : (
              <option value="">No categories yet</option>
            )}
          </select>
        </label>
      </div>

      {/* Manage Academic Years */}
      {permissions.canManageYears && (
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 font-semibold">Academic Years</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {years.map((y, idx) => (
            <div key={y.slug} className="flex items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
              <span>{y.nameAr || y.name}</span>
              <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/years", { year: y.slug, direction: "up" }, "Reordered year.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move up">↑</button>
              <button type="button" disabled={busy || idx === years.length - 1} onClick={() => patchApi("/api/admin/years", { year: y.slug, direction: "down" }, "Reordered year.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move down">↓</button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const name = prompt("New English name:", y.name);
                  if (!name?.trim()) return;
                  const nameAr = prompt("New Arabic name (optional):", y.nameAr || "") ?? "";
                  patchApi("/api/admin/years", { year: y.slug, name: name.trim(), nameAr: nameAr.trim() }, `Renamed "${name.trim()}".`);
                }}
                className="text-xs opacity-70 hover:opacity-100"
                title="Rename"
              >
                ✏️
              </button>
              <button
                type="button"
                onClick={() => deleteYear(y.slug, y.nameAr || y.name)}
                disabled={busy || years.length <= 1}
                title={`Delete ${y.name}`}
                className="ml-1 text-xs text-red-400 hover:text-red-300 disabled:opacity-30"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={addYear} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newYearName}
            onChange={(e) => setNewYearName(e.target.value)}
            placeholder="Year English name (e.g. Second Year)"
            className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <input
            type="text"
            value={newYearAr}
            onChange={(e) => setNewYearAr(e.target.value)}
            placeholder="الاسم بالعربي (مثلاً: سنة تانية)"
            className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <button type="submit" disabled={busy || !newYearName.trim()} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Add Year
          </button>
        </form>
      </div>
      )}

      {/* Manage Subjects in Selected Year */}
      {permissions.canManageSubjects && (
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 font-semibold">Subjects in {years.find((y) => y.slug === yearSlug)?.nameAr || yearSlug}</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {yearSubjects.map((s, idx) => (
            <div key={s.id} className="flex items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
              <span>{s.name}</span>
              <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/subjects", { subject: s.slug, direction: "up" }, "Reordered subject.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move up">↑</button>
              <button type="button" disabled={busy || idx === yearSubjects.length - 1} onClick={() => patchApi("/api/admin/subjects", { subject: s.slug, direction: "down" }, "Reordered subject.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move down">↓</button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const name = prompt("New English name:", s.name);
                  if (!name?.trim()) return;
                  const nameAr = prompt("New Arabic name (optional):", s.nameAr || "") ?? "";
                  patchApi("/api/admin/subjects", { subject: s.slug, name: name.trim(), nameAr: nameAr.trim() }, `Renamed "${name.trim()}".`);
                }}
                className="text-xs opacity-70 hover:opacity-100"
                title="Rename"
              >
                ✏️
              </button>
              <button
                type="button"
                onClick={() => deleteSubject(s.slug, s.name)}
                disabled={busy}
                title={`Delete ${s.name}`}
                className="ml-1 text-xs text-red-400 hover:text-red-300"
              >
                ✕
              </button>
            </div>
          ))}
          {!yearSubjects.length && <p className="text-sm opacity-60">No subjects in this year.</p>}
        </div>
        <form onSubmit={addSubject} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newSubjectName}
            onChange={(e) => setNewSubjectName(e.target.value)}
            placeholder="Subject English name"
            className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <input
            type="text"
            value={newSubjectAr}
            onChange={(e) => setNewSubjectAr(e.target.value)}
            placeholder="الاسم بالعربي (اختياري)"
            className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <button type="submit" disabled={busy || !newSubjectName.trim()} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Add Subject
          </button>
        </form>
      </div>
      )}

      {/* Sections in Selected Year */}
      {permissions.canManageSubjects && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
          <h2 className="mb-3 font-semibold">Sections / Folders in {years.find((y) => y.slug === yearSlug)?.nameAr || yearSlug}</h2>
          <div className="mb-3 flex flex-wrap gap-2">
            {yearSections.map((sec, idx) => (
              <div key={sec.id} className="flex items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
                <span>📂 {sec.nameAr || sec.name}</span>
                {sec.author && <span className="text-xs text-emerald-300">({sec.author})</span>}
                <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, direction: "up" }, "Reordered section.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20">↑</button>
                <button type="button" disabled={busy || idx === yearSections.length - 1} onClick={() => patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, direction: "down" }, "Reordered section.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20">↓</button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const name = prompt("New English name:", sec.name);
                    if (!name?.trim()) return;
                    const nameAr = prompt("New Arabic name:", sec.nameAr || "") ?? "";
                    const author = prompt("Author / Subtitle (e.g. ملخصات المهندس الفلاني):", sec.author || "") ?? "";
                    patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, name: name.trim(), nameAr: nameAr.trim(), author: author.trim() }, `Updated "${name.trim()}".`);
                  }}
                  className="text-xs opacity-70 hover:opacity-100"
                >
                  ✏️
                </button>
                <button type="button" onClick={() => deleteSection(sec.slug, sec.name)} disabled={busy} className="ml-1 text-xs text-red-400 hover:text-red-300">✕</button>
              </div>
            ))}
            {!yearSections.length && <p className="text-sm opacity-60">No sections yet (subjects show directly under this year).</p>}
          </div>
          <form onSubmit={addSection} className="flex flex-wrap items-center gap-2">
            <input type="text" value={newSecName} onChange={(e) => setNewSecName(e.target.value)} placeholder="Section English (e.g. Official / Summaries)" className="min-w-[160px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
            <input type="text" value={newSecAr} onChange={(e) => setNewSecAr(e.target.value)} placeholder="الاسم بالعربي (مثلاً: الرسميات)" className="min-w-[160px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
            <input type="text" value={newSecAuthor} onChange={(e) => setNewSecAuthor(e.target.value)} placeholder="Author / Note (اختياري: ملخصات م/ فلان)" className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
            <button type="submit" disabled={busy || !newSecName.trim()} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Add Section</button>
          </form>
        </div>
      )}

      {/* Move Subject (Discord-style Move & Save) */}
      {currentSubject && permissions.canEdit && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-4">
          <span className="mr-2 text-sm font-semibold">Move &ldquo;{currentSubject.name}&rdquo; to:</span>
          <select
            value={moveYear}
            onChange={(e) => {
              setMoveYear(e.target.value);
              setMoveSection("");
            }}
            className="rounded-lg bg-black/60 p-2.5 text-sm"
          >
            {(allYears || years).map((y) => (
              <option key={y.slug} value={y.slug}>{y.nameAr || y.name}</option>
            ))}
          </select>
          <select
            value={moveSection}
            onChange={(e) => setMoveSection(e.target.value)}
            className="rounded-lg bg-black/60 p-2.5 text-sm"
          >
            <option value="">No Section (Direct)</option>
            {sections.filter((sec) => sec.year === moveYear).map((sec) => (
              <option key={sec.id} value={sec.slug}>{sec.nameAr || sec.name}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => patchApi("/api/admin/subjects", { subject: currentSubject.slug, year: moveYear, section: moveSection }, `Moved "${currentSubject.name}" & saved!`)}
            className="glass bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
          >
            Move & Save
          </button>
        </div>
      )}

      {/* Subject Banner Image */}
      {currentSubject && permissions.canEdit && (
        <form onSubmit={saveBanner} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-4">
          <span className="mr-2 text-sm font-semibold">Banner for {currentSubject.name}:</span>
          <input
            type="url"
            dir="ltr"
            value={subjectBanner}
            onChange={(e) => setSubjectBanner(e.target.value)}
            placeholder="https://... (direct image link for subject banner)"
            className="min-w-[220px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <button type="submit" disabled={busy} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Save Banner
          </button>
        </form>
      )}

      {/* Add File Section */}
      {permissions.canAdd && (
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Add File</h2>
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`rounded-md px-3 py-1 ${mode === "single" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              Single
            </button>
            <button
              type="button"
              onClick={() => setMode("bulk")}
              className={`rounded-md px-3 py-1 ${mode === "bulk" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              Bulk
            </button>
          </div>
        </div>

        {mode === "single" ? (
          <form onSubmit={addSingleFile} className="flex flex-col gap-3">
            <input
              type="text"
              required
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="File name (shown to students, e.g. Lecture 1.pdf)"
              className="rounded-lg bg-black/60 p-3"
            />
            <input
              type="url"
              required
              dir="ltr"
              value={fileLink}
              onChange={(e) => setFileLink(e.target.value)}
              placeholder="https://... (link opened when student clicks the card)"
              className="rounded-lg bg-black/60 p-3"
            />
            <input
              type="text"
              value={fileDesc}
              onChange={(e) => setFileDesc(e.target.value)}
              placeholder="Description (optional)"
              className="rounded-lg bg-black/60 p-3"
            />
            <button type="submit" disabled={busy || !currentFolder} className="glass p-3 font-semibold disabled:opacity-50">
              Add File
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <textarea
              value={lines}
              onChange={(e) => setLines(e.target.value)}
              rows={6}
              dir="ltr"
              placeholder="Lec5Cal2.pdf | https://drive.google.com/file/d/…/view"
              className="rounded-lg bg-black/60 p-3"
            />
            <button type="button" onClick={addBulkFiles} disabled={busy || !currentFolder} className="glass p-3 font-semibold disabled:opacity-50">
              Add Files
            </button>
          </div>
        )}
      </div>
      )}

      {/* Manage Categories for Selected Subject */}
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 font-semibold">Categories in {currentSubject?.name}</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {folders.map((f, idx) => (
            <div key={f.id} className="flex items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
              <span>{f.name}</span>
              <span className="text-xs opacity-50">({f.files.length})</span>
              <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/folders", { subject: currentSubject.slug, folder: f.slug, direction: "up" }, "Reordered category.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move up">↑</button>
              <button type="button" disabled={busy || idx === folders.length - 1} onClick={() => patchApi("/api/admin/folders", { subject: currentSubject.slug, folder: f.slug, direction: "down" }, "Reordered category.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move down">↓</button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const name = prompt("New category name:", f.name);
                  if (!name?.trim()) return;
                  patchApi("/api/admin/folders", { subject: currentSubject.slug, folder: f.slug, name: name.trim() }, `Renamed "${name.trim()}".`);
                }}
                className="text-xs opacity-70 hover:opacity-100"
                title="Rename"
              >
                ✏️
              </button>
              <button
                type="button"
                onClick={() => deleteCategory(f.slug, f.name)}
                disabled={busy}
                title={`Delete ${f.name}`}
                className="ml-1 text-xs text-red-400 hover:text-red-300"
              >
                ✕
              </button>
            </div>
          ))}
          {!folders.length && <p className="text-sm opacity-60">No categories in this subject.</p>}
        </div>
        <form onSubmit={addCategory} className="flex gap-2">
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="New category name (e.g. Lecture, Tutorial, Lab)"
            className="flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
          />
          <button type="submit" disabled={busy || !newCategory.trim()} className="glass px-4 py-2 text-sm font-semibold disabled:opacity-50">
            Add Category
          </button>
        </form>
      </div>

      {/* Files in Selected Category */}
      {currentFolder && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
          <h2 className="mb-3 font-semibold">
            Files in {currentSubject?.name} / {currentFolder.name}
          </h2>
          {!currentFolder.files.length ? (
            <p className="text-sm opacity-60">No files in this category yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {currentFolder.files.map((file, idx) => (
                <li key={file.id} className="flex items-center justify-between gap-3 rounded-lg bg-black/50 p-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium" dir="ltr">{file.name}</div>
                    <div className="truncate text-xs opacity-50" dir="ltr">{file.url}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/files", { subject: currentSubject.slug, folder: currentFolder.slug, fileId: file.id, direction: "up" }, "Reordered file.")} className="px-1 text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move up">↑</button>
                    <button type="button" disabled={busy || idx === currentFolder.files.length - 1} onClick={() => patchApi("/api/admin/files", { subject: currentSubject.slug, folder: currentFolder.slug, fileId: file.id, direction: "down" }, "Reordered file.")} className="px-1 text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move down">↓</button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const name = prompt("New file name:", file.name);
                        if (!name?.trim()) return;
                        patchApi("/api/admin/files", { subject: currentSubject.slug, folder: currentFolder.slug, fileId: file.id, name: name.trim() }, `Renamed "${name.trim()}".`);
                      }}
                      className="px-1 text-xs opacity-70 hover:opacity-100"
                      title="Rename"
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFile(file.id, file.name)}
                      disabled={busy}
                      className="rounded px-2 py-1 text-xs text-red-400 hover:bg-red-500/20"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
        </>
      )}

      {/* Site Logs */}
      {section === "logs" && permissions.canViewLogs && (
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <span>Site Logs</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </span>
          </h2>
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setLogTab("by_ip")}
              className={`rounded-md px-3 py-1 ${logTab === "by_ip" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              By IP (Users)
            </button>
            <button
              type="button"
              onClick={() => setLogTab("visits")}
              className={`rounded-md px-3 py-1 ${logTab === "visits" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              Visits ({liveVisits.length})
            </button>
            <button
              type="button"
              onClick={() => setLogTab("audit")}
              className={`rounded-md px-3 py-1 ${logTab === "audit" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              Admin Audit ({liveAudit.length})
            </button>
          </div>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="flex items-center justify-center gap-1.5 text-lg font-bold text-green-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
              {liveStats.onlineNow ?? 0}
            </div>
            <div className="opacity-70">Online Now (5m)</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-emerald-400">{liveStats.uniqueIps}</div>
            <div className="opacity-70">Unique Users (IPs)</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-sky-400">{liveStats.totalVisits}</div>
            <div className="opacity-70">Total Visits</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-amber-400">{liveStats.totalClicks}</div>
            <div className="opacity-70">File Clicks</div>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-lg bg-black/50 p-2 text-xs" dir="ltr">
          {logTab === "by_ip" ? (
            (() => {
              const grouped = new Map<string, Record<string, unknown>[]>();
              for (const entry of liveVisits) {
                const ip = String(entry.ip || "unknown");
                const list = grouped.get(ip) || [];
                list.push(entry);
                grouped.set(ip, list);
              }
              const entries = Array.from(grouped.entries());
              if (!entries.length) return <p className="p-3 text-center opacity-60">No visits recorded yet.</p>;
              return (
                <div className="flex flex-col gap-3">
                  {entries.map(([ip, items]) => {
                    const lastTs = items[0]?.ts
                      ? new Date(String(items[0].ts)).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true })
                      : "—";
                    const clicks = items.filter((i) => i.type === "file_click").length;
                    return (
                      <details key={ip} className="rounded-lg border border-white/10 bg-black/40 p-3">
                        <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
                          <span className="text-emerald-300">{ip}</span>
                          <span className="text-[11px] font-normal opacity-75">
                            {items.length} events ({clicks} clicks) • Last: {lastTs}
                          </span>
                        </summary>
                        <ul className="mt-2.5 flex flex-col gap-1.5 border-t border-white/10 pt-2">
                          {items.map((item, idx) => {
                            const ts = item.ts
                              ? new Date(String(item.ts)).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true })
                              : "—";
                            return (
                              <li key={idx} className="flex items-center justify-between gap-2 rounded bg-black/40 px-2 py-1">
                                <span className="truncate">
                                  <span className="mr-2 font-semibold text-sky-300">{String(item.type || "visit")}</span>
                                  {item.file
                                    ? `${item.subject || ""} / ${item.folder || ""} / ${item.file}`
                                    : String(item.path || "")}
                                </span>
                                <span className="shrink-0 text-[10px] opacity-60">{ts}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    );
                  })}
                </div>
              );
            })()
          ) : (logTab === "visits" ? liveVisits : liveAudit).length === 0 ? (
            <p className="p-3 text-center opacity-60">No logs recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {(logTab === "visits" ? liveVisits : liveAudit).map((entry, idx) => {
                const ts = entry.ts ? new Date(String(entry.ts)).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true }) : "—";
                const label = String(logTab === "visits" ? entry.type || "visit" : entry.action || "action");
                const isAlert = label.includes("failed") || label.includes("delete");
                const isSuccess = label.includes("file_click") || label.includes("add") || label.includes("login");
                const badgeClass = isAlert
                  ? "bg-red-500/20 text-red-300 border-red-500/30"
                  : isSuccess
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                  : "bg-sky-500/20 text-sky-300 border-sky-500/30";

                const details =
                  logTab === "visits"
                    ? [
                        entry.path && `Path: ${entry.path}`,
                        entry.file && `File: ${entry.subject || ""} / ${entry.folder || ""} / ${entry.file}`,
                        entry.ip && `IP: ${entry.ip}`,
                      ]
                        .filter(Boolean)
                        .join("  •  ")
                    : [
                        entry.username && `User: ${entry.username}`,
                        entry.target && `Target: ${entry.target}`,
                        Array.isArray(entry.after) && entry.after.length ? `Items: ${entry.after.join(", ")}` : "",
                        entry.ip && `IP: ${entry.ip}`,
                      ]
                        .filter(Boolean)
                        .join("  •  ");

                return (
                  <li key={idx} className="flex flex-col gap-1 rounded-lg border border-white/5 bg-black/40 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                        {label}
                      </span>
                      <span className="text-[11px] opacity-60">{ts}</span>
                    </div>
                    {details && <div className="truncate text-white/80">{details}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      )}

      {msg && (
        <p role="status" className="rounded-lg bg-white/10 p-3 text-sm">
          {msg}
        </p>
      )}
    </div>
  );
}
