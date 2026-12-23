"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Permissions } from "@/lib/auth";
import type { Lang } from "@/lib/i18n";
import { EMPTY_FILE_ACTIVITY, EMPTY_SECURITY_ANALYTICS, type FileActivityLogs, type SecurityAnalytics } from "@/lib/storage";
import { EMPTY_VISITOR_IDENTITY_ANALYTICS, type VisitorIdentityAnalytics } from "@/lib/visitorTypes";
import type { StaffEmail, Subject, YearItem } from "@/lib/years";
import Logo from "./Logo";
import TeamManager from "./TeamManager";
import UsersManager from "./UsersManager";
import DailyAnalyticsTab from "./DailyAnalyticsTab";
import FileLogsTab from "./FileLogsTab";
import SecurityAttacksTab from "./SecurityAttacksTab";
import VisitorIdentityTab from "./VisitorIdentityTab";
import YearAnalyticsSection, { type DashboardStats } from "./YearAnalyticsSection";
import ApprovalSimulator, { type ApprovalItem } from "./ApprovalSimulator";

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
  lang = "en",
  role = "owner",
  permissions = ALL_PERMS,
  years,
  subjects,
  allYears,
  allSubjects,
  staffEmails = [],
  auditLogs = [],
  visitLogs = [],
  stats = { uniqueIps: 0, uniqueVisitors: 0, totalVisits: 0, totalClicks: 0, onlineNow: 0 },
  securityAnalytics = EMPTY_SECURITY_ANALYTICS,
  fileActivity = EMPTY_FILE_ACTIVITY,
  visitorIdentity = EMPTY_VISITOR_IDENTITY_ANALYTICS,
}: {
  lang?: Lang;
  role?: string;
  permissions?: Permissions;
  years: YearItem[];
  subjects: Subject[];
  allYears?: YearItem[];
  allSubjects?: Subject[];
  staffEmails?: StaffEmail[];
  auditLogs?: Record<string, unknown>[];
  visitLogs?: Record<string, unknown>[];
  stats?: DashboardStats;
  securityAnalytics?: SecurityAnalytics;
  fileActivity?: FileActivityLogs;
  visitorIdentity?: VisitorIdentityAnalytics;
}) {
  const isAr = lang === "ar";
  const router = useRouter();
  const [section, setSection] = useState<"overview" | "content" | "staff" | "team" | "announcements" | "requests" | "logs" | "exams" | "users" | "approvals">("overview");
  const [approvalsList, setApprovalsList] = useState<ApprovalItem[]>([]);
  const [simulatedId, setSimulatedId] = useState<string | null>(null);
  const [approvalTypeFilter, setApprovalTypeFilter] = useState<"all" | "add" | "edit" | "delete">("all");
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [approvalSectionFilter, setApprovalSectionFilter] = useState<"all" | "files" | "folders" | "subjects" | "sections" | "years" | "announcements" | "staff" | "requests" | "security">("all");
  const [contentView, setContentView] = useState<"materials" | "categories" | "subjects" | "years">("materials");
  const [mobileNav, setMobileNav] = useState(false);
  const [annList, setAnnList] = useState<{ id: string; title: string; content: string; category: string; priority: string; pinned: boolean; created_at: string }[]>([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annActionUrl, setAnnActionUrl] = useState("");
  const [annCategory, setAnnCategory] = useState("General");
  const [annPriority, setAnnPriority] = useState<"normal" | "important" | "urgent">("normal");
  const [reqList, setReqList] = useState<{ id: string; type: string; title: string; description: string; status: string; subject_slug?: string; created_at: string }[]>([]);
  const [examSlug, setExamSlug] = useState("cpp-year1");
  const [examModel, setExamModel] = useState("model-1");
  const [examScores, setExamScores] = useState<{ id: string; student_name: string; score: number; total: number; created_at: string }[]>([]);
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<"doctor" | "ta">("doctor");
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
    const t = p.get("tab");
    if (t && ["overview", "content", "staff", "team", "announcements", "requests", "logs", "exams", "users", "approvals"].includes(t)) {
      setSection(t as typeof section);
    }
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
    params.set("tab", section);
    if (yearSlug) params.set("year", yearSlug);
    if (currentSubject?.slug) params.set("subject", currentSubject.slug);
    else params.delete("subject");
    if (currentFolder?.slug) params.set("folder", currentFolder.slug);
    else params.delete("folder");
    window.history.replaceState(null, "", `?${params.toString()}`);
  }, [hydrated, section, yearSlug, currentSubject?.slug, currentFolder?.slug]);

  const [newYearName, setNewYearName] = useState("");
  const [newYearAr, setNewYearAr] = useState("");
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionAr, setNewSectionAr] = useState("");
  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectAr, setNewSubjectAr] = useState("");
  const [newSubjectSection, setNewSubjectSection] = useState("");
  const [subjectBanner, setSubjectBanner] = useState(currentSubject?.image || "");

  const currentYearObj = years.find((y) => y.slug === yearSlug);
  const yearSections = [...(currentYearObj?.sections || [])].sort((a, b) => a.order - b.order);

  useEffect(() => {
    setSubjectBanner(currentSubject?.image || "");
  }, [currentSubject?.slug, currentSubject?.image]);

  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [fileRows, setFileRows] = useState([{ name: "", link: "" }]);
  const [lines, setLines] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [logTab, setLogTab] = useState<"daily" | "visitors" | "by_ip" | "visits" | "files" | "security" | "audit">("daily");
  const [ipYearFilter, setIpYearFilter] = useState<string>("all");
  const [liveVisits, setLiveVisits] = useState<Record<string, unknown>[]>(visitLogs);
  const [liveAudit, setLiveAudit] = useState<Record<string, unknown>[]>(auditLogs);
  const [auditUserFilter, setAuditUserFilter] = useState("all");
  const [auditActionFilter, setAuditActionFilter] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [liveStats, setLiveStats] = useState(stats);
  const [liveSecurity, setLiveSecurity] = useState<SecurityAnalytics>(securityAnalytics);
  const [liveFileLogs, setLiveFileLogs] = useState<FileActivityLogs>(fileActivity);
  const [liveVisitorIdentity, setLiveVisitorIdentity] = useState<VisitorIdentityAnalytics>(visitorIdentity);
  const [msg, setMsg] = useState("");

  const refreshLogsNow = async () => {
    try {
      const r = await fetch(`/api/admin/logs?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (Array.isArray(d.visitLogs)) setLiveVisits(d.visitLogs);
      if (Array.isArray(d.auditLogs)) setLiveAudit(d.auditLogs);
      if (d.stats) setLiveStats(d.stats);
      if (d.securityAnalytics) setLiveSecurity(d.securityAnalytics);
      if (d.fileActivity) setLiveFileLogs(d.fileActivity);
      if (d.visitorIdentity) setLiveVisitorIdentity(d.visitorIdentity);
    } catch {
      // ignore refresh errors
    }
  };

  useEffect(() => {
    if (!permissions.canViewLogs) return;
    let active = true;
    let inFlight = false;
    const id = setInterval(async () => {
      if (inFlight || !active || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        await refreshLogsNow();
      } finally {
        inFlight = false;
      }
    }, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [permissions.canViewLogs]);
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
      body: JSON.stringify({
        year: yearSlug,
        section: newSubjectSection || undefined,
        name: newSubjectName.trim(),
        nameAr: newSubjectAr.trim() || undefined,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
        setNewSubjectName("");
        setNewSubjectAr("");
      } else {
        setMsg(`Added subject "${d.subject.name}" to ${years.find((y) => y.slug === yearSlug)?.nameAr || yearSlug}.`);
        setNewSubjectName("");
        setNewSubjectAr("");
        setSubjectSlug(d.subject.slug);
        setFolderSlug(d.subject.folders[0]?.slug || "");
        router.refresh();
      }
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
      if (d?.pendingApproval) {
        setMsg(d.message);
        setNewYearName("");
        setNewYearAr("");
      } else {
        setMsg(`Added year "${d.year.nameAr || d.year.name}".`);
        setNewYearName("");
        setNewYearAr("");
        setYearSlug(d.year.slug);
        setSubjectSlug("");
        setFolderSlug("");
        router.refresh();
      }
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
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Deleted year "${label}".`);
        if (yearSlug === slug) {
          const remaining = years.filter((y) => y.slug !== slug);
          onYearChange(remaining[0]?.slug || "");
        }
        router.refresh();
      }
    } else {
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
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(successMsg);
        router.refresh();
      }
    } else {
      setMsg(d.error || "Update failed.");
    }
  }

  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    if (!newSectionName.trim()) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/sections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: yearSlug, name: newSectionName.trim(), nameAr: newSectionAr.trim() || undefined }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
        setNewSectionName("");
        setNewSectionAr("");
      } else {
        setMsg(`Added section "${d.section.nameAr || d.section.name}".`);
        setNewSectionName("");
        setNewSectionAr("");
        router.refresh();
      }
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
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Deleted section "${name}".`);
        router.refresh();
      }
    } else {
      setMsg(d.error || "Failed to delete section.");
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
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Deleted subject "${name}".`);
        if (subjectSlug === slug) {
          const remaining = yearSubjects.filter((s) => s.slug !== slug);
          setSubjectSlug(remaining[0]?.slug || "");
          setFolderSlug(remaining[0]?.folders[0]?.slug || "");
        }
        router.refresh();
      }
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
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Updated banner for "${currentSubject.name}".`);
        router.refresh();
      }
    } else {
      setMsg(d.error || "Failed to update banner.");
    }
  }

  async function addSingleFile(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSubject || !currentFolder) return;
    const validLines = fileRows
      .filter((r) => r.name.trim() && r.link.trim())
      .map((r) => `${r.name.trim()} | ${r.link.trim()}`)
      .join("\n");
    if (!validLines) return;
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: currentSubject.slug,
        folder: currentFolder.slug,
        lines: validLines,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
        setFileRows([{ name: "", link: "" }]);
      } else {
        setMsg(`Added ${d.added?.length || 0} file(s). Rejected ${d.rejected?.length || 0}.`);
        if (!d.rejected?.length) setFileRows([{ name: "", link: "" }]);
        router.refresh();
      }
    } else {
      setMsg(d.error || "Failed to add files.");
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
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
        setLines("");
      } else {
        setMsg(`Added ${d.added?.length || 0}. Rejected ${d.rejected?.length || 0}.`);
        if (!d.rejected?.length) setLines("");
        router.refresh();
      }
    } else {
      setMsg(d.error || "Failed to add files.");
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
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Deleted "${name}".`);
        router.refresh();
      }
    } else {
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
      if (d?.pendingApproval) {
        setMsg(d.message);
        setNewCategory("");
      } else {
        setMsg(`Added category "${d.folder.name}" to ${currentSubject.name}.`);
        setNewCategory("");
        setFolderSlug(d.folder.slug);
        router.refresh();
      }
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
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      if (d?.pendingApproval) {
        setMsg(d.message);
      } else {
        setMsg(`Deleted category "${name}" from ${currentSubject.name}.`);
        if (folderSlug === slug) {
          const remaining = folders.filter((f) => f.slug !== slug);
          setFolderSlug(remaining[0]?.slug || "");
        }
        router.refresh();
      }
    } else {
      setMsg(d.error || "Failed to delete category.");
    }
  }

  const totalCategories = subjects.reduce((acc, s) => acc + s.folders.length, 0);
  const totalFiles = subjects.reduce((acc, s) => acc + s.folders.reduce((a, f) => a + f.files.length, 0), 0);

  const pendingApprovalsCount = approvalsList.filter((a) => a.status === "pending").length;

  useEffect(() => {
    if (role === "owner") {
      fetch("/api/admin/approvals", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.approvals) setApprovalsList(d.approvals);
        })
        .catch(() => {});
    }
  }, [role]);

  const navItems = [
    { id: "overview" as const, label: isAr ? "نظرة عامة" : "Overview", icon: "🏠", show: true },
    { id: "content" as const, label: isAr ? "إدارة المحتوى" : "Content Management", icon: "📁", show: true },
    { id: "announcements" as const, label: isAr ? "الإعلانات" : "Announcements", icon: "📢", show: role === "owner" || !!permissions.canManageAnnouncements },
    { id: "requests" as const, label: isAr ? "طلبات الطلاب" : "Student Requests", icon: "🚩", show: role === "owner" || !!permissions.canManageRequests },
    { id: "staff" as const, label: isAr ? "إيميلات الدكاترة والمعيدين" : "Staff Emails", icon: "📧", show: role === "owner" || !!permissions.canManageStaff },
    { id: "logs" as const, label: isAr ? "التحليلات المباشرة" : "Live Analytics", icon: "📊", show: permissions.canViewLogs },
    { id: "exams" as const, label: isAr ? "نتائج الامتحانات" : "Exam Leaderboard", icon: "🏆", show: role === "owner" || !!permissions.canViewLeaderboard },
    { id: "users" as const, label: isAr ? "المستخدمون والصلاحيات" : "Users & Permissions", icon: "👥", show: role === "owner" },
    { id: "team" as const, label: isAr ? "صفحة الفريق والأدمنز" : "Team & Admins Page", icon: "👑", show: role === "owner" },
    {
      id: "approvals" as const,
      label: isAr
        ? pendingApprovalsCount > 0 ? `طلبات الموافقة (${pendingApprovalsCount})` : "طلبات الموافقة"
        : pendingApprovalsCount > 0 ? `Pending Approvals (${pendingApprovalsCount})` : "Pending Approvals",
      icon: "⏳",
      show: role === "owner",
    },
  ].filter((n) => n.show);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Mobile Header */}
      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B111C] p-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <Logo className="h-8 w-8" />
          <span className="text-sm font-bold text-white">{isAr ? "لوحة تحكم CS Lords" : "CS Lords Admin"}</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNav((v) => !v)}
          className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white"
        >
          {mobileNav ? (isAr ? "✕ إغلاق" : "✕ Close") : (isAr ? "☰ القائمة" : "☰ Menu")}
        </button>
      </div>

      {/* Sidebar (Desktop fixed/sticky, Mobile collapsible) */}
      <aside
        className={`${
          mobileNav ? "flex" : "hidden"
        } w-full shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-[#0B111C] p-4 lg:sticky lg:top-20 lg:flex lg:w-64`}
      >
        <div>
          <div className="mb-5 hidden items-center gap-2.5 border-b border-white/10 pb-4 lg:flex">
            <Logo className="h-9 w-9" />
            <div>
              <div className="text-sm font-bold text-white">CS Lords</div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">{role}</div>
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Admin navigation">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={async () => {
                    setSection(item.id);
                    setMobileNav(false);
                    if (item.id === "exams") {
                      const r = await fetch(`/api/exams/score?exam=${examSlug}&model=${examModel}`, { cache: "no-store" });
                      if (r.ok) { const d = await r.json(); setExamScores(d.scores || []); }
                    } else if (item.id === "announcements") {
                      const r = await fetch("/api/admin/announcements", { cache: "no-store" });
                      if (r.ok) { const d = await r.json(); setAnnList(d.announcements || []); }
                    } else if (item.id === "requests") {
                      const r = await fetch("/api/admin/requests", { cache: "no-store" });
                      if (r.ok) { const d = await r.json(); setReqList(d.requests || []); }
                    } else if (item.id === "approvals") {
                      const r = await fetch("/api/admin/approvals", { cache: "no-store" });
                      if (r.ok) { const d = await r.json(); setApprovalsList(d.approvals || []); }
                    }
                  }}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? "bg-[#1E6EFF] text-white shadow-[0_0_16px_rgba(30,110,255,0.35)]"
                      : "text-zinc-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={async () => {
            await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
            router.push("/admin/login");
          }}
          className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
        >
          Logout
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="min-w-0 flex-1 flex flex-col gap-6">
        {role !== "owner" && permissions.requiresApproval && (
          <div dir="rtl" className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <span>⏳ <strong>وضع موافقة المالك مفعّل:</strong> أي إضافة أو تعديل أو حذف تقوم به يتم إرساله كطلب موافقة للمالك قبل ظهوره على الموقع.</span>
          </div>
        )}
        {section === "overview" && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "السنين الدراسية" : "Academic Years"}</div>
                <div className="mt-1 text-2xl font-extrabold text-white">{years.length}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "المواد" : "Subjects"}</div>
                <div className="mt-1 text-2xl font-extrabold text-white">{subjects.length}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "الأقسام" : "Categories"}</div>
                <div className="mt-1 text-2xl font-extrabold text-white">{totalCategories}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "إجمالي الملفات" : "Total Files"}</div>
                <div className="mt-1 text-2xl font-extrabold text-[#3985FF]">{totalFiles}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "أعضاء التدريس" : "Staff Members"}</div>
                <div className="mt-1 text-2xl font-extrabold text-white">{staffEmails.length}</div>
              </div>
              {permissions.canViewLogs && (
                <>
                  <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                    <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "إجمالي الزيارات" : "Total Visits"}</div>
                    <div className="mt-1 text-2xl font-extrabold text-sky-400">{liveStats.totalVisits}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                    <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "الزوار الفريدون" : "Unique Visitors"}</div>
                    <div className="mt-1 text-2xl font-extrabold text-emerald-400">{liveStats.uniqueVisitors ?? liveStats.uniqueIps}</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
                    <div className="text-[11px] font-semibold uppercase text-zinc-400">{isAr ? "دخول/تحميل الملفات" : "File Clicks"}</div>
                    <div className="mt-1 text-2xl font-extrabold text-amber-400">{liveStats.totalClicks}</div>
                  </div>
                </>
              )}
            </div>
            {permissions.canViewLogs && liveSecurity.totals.totalEvents > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/[0.08] px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-red-100">
                  <span className="text-base">🛡️</span>
                  <span className="font-bold">
                    {isAr
                      ? `تم رصد ${liveSecurity.totals.totalEvents.toLocaleString("en-US")} محاولة هجوم/فشل دخول من ${liveSecurity.totals.attackerIps} IP`
                      : `Detected ${liveSecurity.totals.totalEvents.toLocaleString("en-US")} attack / failed login attempts from ${liveSecurity.totals.attackerIps} IPs`}
                  </span>
                  <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                    {liveSecurity.totals.sqliAttempts} SQLi • {liveSecurity.totals.blockedAttempts} Blocked
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSection("logs");
                    setLogTab("security");
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white transition hover:bg-red-500"
                >
                  {isAr ? "عرض تفاصيل الهجمات ←" : "Inspect Attacks →"}
                </button>
              </div>
            )}
            {permissions.canViewLogs && (
              <YearAnalyticsSection
                stats={liveStats}
                lang={lang}
                allowedYearSlugs={years.map((y) => y.slug)}
                isOwner={role === "owner" || permissions.years.includes("*")}
              />
            )}
          </div>
        )}

      {section === "announcements" && (
        <div className="flex flex-col gap-5">
          {permissions.canAdd && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setMsg("");
                const r = await fetch("/api/admin/announcements", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    title: annTitle,
                    content: annContent,
                    category: annCategory,
                    priority: annPriority,
                    actionUrl: annActionUrl.trim() || undefined,
                  }),
                });
                const d = await r.json().catch(() => ({}));
                setBusy(false);
                if (r.ok) {
                  setMsg(d?.pendingApproval ? d.message : "Published announcement.");
                  setAnnTitle("");
                  setAnnContent("");
                  setAnnActionUrl("");
                  if (!d?.pendingApproval) {
                    const res = await fetch("/api/admin/announcements", { cache: "no-store" });
                    if (res.ok) setAnnList((await res.json()).announcements || []);
                  }
                } else {
                  setMsg(d?.error || "Failed to publish announcement.");
                }
              }}
              className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#101827] p-4"
            >
              <h2 className="font-semibold">📢 Publish Announcement</h2>
              <div className="grid gap-2 sm:grid-cols-3">
                <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Title" className="rounded-lg bg-black/60 p-2.5 text-sm sm:col-span-2" />
                <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as "normal" | "important" | "urgent")} className="rounded-lg bg-black/60 p-2.5 text-sm">
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <textarea required rows={3} value={annContent} onChange={(e) => setAnnContent(e.target.value)} placeholder="Announcement details..." className="rounded-lg bg-black/60 p-2.5 text-sm" />
              <input type="url" value={annActionUrl} onChange={(e) => setAnnActionUrl(e.target.value)} placeholder="Optional link URL (e.g. https://...)" className="rounded-lg bg-black/60 p-2.5 text-sm" />
              <div className="flex items-center justify-between gap-2">
                <select value={annCategory} onChange={(e) => setAnnCategory(e.target.value)} className="rounded-lg bg-black/60 p-2 text-xs">
                  <option value="General">General</option>
                  <option value="Exams">Exams</option>
                  <option value="Lectures">Lectures</option>
                  <option value="Assignments">Assignments</option>
                </select>
                <button type="submit" disabled={busy} className="rounded-lg bg-[#1E6EFF] px-5 py-2 text-xs font-semibold text-white">Publish</button>
              </div>
            </form>
          )}
          <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
            <h3 className="mb-3 font-semibold">Published & Drafts ({annList.length})</h3>
            {!annList.length ? (
              <p className="text-xs text-zinc-400">No announcements yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {annList.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg bg-black/40 p-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-white">{a.title}</div>
                      <div className="truncate text-zinc-400">{a.priority.toUpperCase()} • {a.category}</div>
                    </div>
                    {permissions.canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch("/api/admin/announcements", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id }) });
                          const d = await r.json().catch(() => ({}));
                          if (r.ok) {
                            if (d?.pendingApproval) setMsg(d.message);
                            else setAnnList(annList.filter((x) => x.id !== a.id));
                          } else {
                            setMsg(d?.error || "Failed to delete announcement.");
                          }
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        Delete
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {section === "requests" && (
        <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
          <h2 className="mb-3 font-semibold">🚩 Student Requests & Reports ({reqList.length})</h2>
          {!reqList.length ? (
            <p className="text-xs text-zinc-400">No student requests yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {reqList.map((reqItem) => (
                <li key={reqItem.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-black/40 p-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white">{reqItem.title} <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px]">{reqItem.type}</span></div>
                    <div className="mt-0.5 text-zinc-400">{reqItem.description}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={reqItem.status}
                      onChange={async (e) => {
                        const status = e.target.value;
                        const r = await fetch("/api/admin/requests", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: reqItem.id, status }) });
                        const d = await r.json().catch(() => ({}));
                        if (r.ok) {
                          if (d?.pendingApproval) setMsg(d.message);
                          else setReqList(reqList.map((x) => (x.id === reqItem.id ? { ...x, status } : x)));
                        } else {
                          setMsg(d?.error || "Failed to update request.");
                        }
                      }}
                      className="rounded bg-black/70 px-2 py-1 text-xs"
                    >
                      <option value="new">New</option>
                      <option value="under_review">Under Review</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    {permissions.canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch("/api/admin/requests", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: reqItem.id }) });
                          const d = await r.json().catch(() => ({}));
                          if (r.ok) {
                            if (d?.pendingApproval) setMsg(d.message);
                            else setReqList(reqList.filter((x) => x.id !== reqItem.id));
                          } else {
                            setMsg(d?.error || "Failed to delete request.");
                          }
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {section === "users" && role === "owner" && (
        <UsersManager allYears={allYears || years} allSubjects={allSubjects || subjects} lang={lang} />
      )}

      {section === "team" && role === "owner" && (
        <TeamManager allYears={allYears || years} />
      )}

      {section === "approvals" && role === "owner" && (
        <div className="rounded-xl border border-white/10 bg-[#101827] p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">⏳ Pending Approvals (طلبات موافقة المالك)</h2>
            <button
              type="button"
              onClick={async () => {
                const r = await fetch("/api/admin/approvals", { cache: "no-store" });
                if (r.ok) setApprovalsList((await r.json()).approvals || []);
              }}
              className="rounded-md bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
            >
              Refresh
            </button>
          </div>
          <div className="mb-4 flex flex-wrap gap-2 text-xs">
            <select value={approvalTypeFilter} onChange={(e) => setApprovalTypeFilter(e.target.value as any)} className="rounded-lg bg-black/60 px-2.5 py-1.5">
              <option value="all">All Actions (كل العمليات)</option>
              <option value="add">Add (إضافة)</option>
              <option value="edit">Edit (تعديل)</option>
              <option value="delete">Delete (مسح)</option>
            </select>
            <select value={approvalStatusFilter} onChange={(e) => setApprovalStatusFilter(e.target.value as any)} className="rounded-lg bg-black/60 px-2.5 py-1.5">
              <option value="all">All Statuses (كل الحالات)</option>
              <option value="pending">Pending (معلق)</option>
              <option value="approved">Approved (مقبول)</option>
              <option value="rejected">Rejected (مرفوض)</option>
            </select>
            <select value={approvalSectionFilter} onChange={(e) => setApprovalSectionFilter(e.target.value as any)} className="rounded-lg bg-black/60 px-2.5 py-1.5">
              <option value="all">All Sections (كل الأقسام)</option>
              <option value="files">Files (الملفات)</option>
              <option value="folders">Folders (الفولدرات)</option>
              <option value="subjects">Subjects (المواد)</option>
              <option value="sections">Sections (الأقسام)</option>
              <option value="years">Years (السنوات)</option>
              <option value="announcements">Announcements (الإعلانات)</option>
              <option value="staff">Staff (الدكاترة والمعيدين)</option>
              <option value="requests">Requests (الطلبات)</option>
              <option value="security">Security (الحظر والأمان)</option>
            </select>
          </div>
          {!approvalsList.filter((ap) => {
            if (approvalTypeFilter === "add" && !(ap.action.endsWith(".add") || (ap.action.includes("ban-ip") && !ap.action.includes("unban-ip")))) return false;
            if (approvalTypeFilter === "edit" && !(ap.action.endsWith(".update") || ap.action.includes("edit"))) return false;
            if (approvalTypeFilter === "delete" && !(ap.action.endsWith(".delete") || ap.action.includes("unban-ip"))) return false;
            if (approvalStatusFilter !== "all" && ap.status !== approvalStatusFilter) return false;
            if (approvalSectionFilter !== "all" && !ap.action.startsWith(approvalSectionFilter)) return false;
            return true;
          }).length ? (
            <p className="text-xs opacity-60">No matching approval requests.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {approvalsList
                .filter((ap) => {
                  if (approvalTypeFilter === "add" && !(ap.action.endsWith(".add") || (ap.action.includes("ban-ip") && !ap.action.includes("unban-ip")))) return false;
                  if (approvalTypeFilter === "edit" && !(ap.action.endsWith(".update") || ap.action.includes("edit"))) return false;
                  if (approvalTypeFilter === "delete" && !(ap.action.endsWith(".delete") || ap.action.includes("unban-ip"))) return false;
                  if (approvalStatusFilter !== "all" && ap.status !== approvalStatusFilter) return false;
                  if (approvalSectionFilter !== "all" && !ap.action.startsWith(approvalSectionFilter)) return false;
                  return true;
                })
                .map((ap) => {
                  const subObj = typeof ap.payload?.subject === "string" ? subjects.find((s) => s.slug === ap.payload?.subject) : undefined;
                  const isSimOpen = simulatedId === ap.id;
                  const handleDecision = async (decision: "approve" | "reject") => {
                    setBusy(true);
                    const r = await fetch("/api/admin/approvals", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: ap.id, decision }),
                    });
                    setBusy(false);
                    if (r.ok) {
                      const d = await r.json();
                      setApprovalsList(d.approvals || []);
                      setMsg(decision === "approve" ? "✅ تمت الموافقة والتنفيذ بنجاح." : "❌ تم رفض الطلب.");
                      if (decision === "approve") router.refresh();
                    } else {
                      setMsg(decision === "approve" ? "Failed to approve." : "Failed to reject.");
                    }
                  };
                  return (
                <div key={ap.id} className="rounded-lg border border-white/10 bg-black/40 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{ap.requestedBy}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] opacity-80">{ap.action}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          ap.status === "pending"
                            ? "bg-amber-500/20 text-amber-300"
                            : ap.status === "approved"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {ap.status}
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-300">{ap.summary}</p>
                    {ap.payload && (
                      <div className="mt-2 space-y-1 rounded-md border border-white/10 bg-black/50 p-2 text-[11px] text-zinc-300">
                        {typeof ap.payload.name === "string" && ap.payload.name && (
                          <div><span className="text-zinc-400">Name:</span> <span className="font-semibold text-white">{ap.payload.name}</span></div>
                        )}
                        {typeof ap.payload.link === "string" && ap.payload.link && (
                          <div className="truncate">
                            <span className="text-zinc-400">Link:</span>{" "}
                            <a href={ap.payload.link} target="_blank" rel="noreferrer" className="text-[#3985FF] underline hover:text-white">
                              {ap.payload.link}
                            </a>
                          </div>
                        )}
                        {(typeof ap.payload.subject === "string" || typeof ap.payload.folder === "string") && (
                          <div>
                            <span className="text-zinc-400">Target:</span>{" "}
                            <span>{[subObj?.year, ap.payload.subject, ap.payload.folder].filter(Boolean).join(" / ")}</span>
                          </div>
                        )}
                        {typeof ap.payload.lines === "string" && ap.payload.lines && (
                          <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap rounded bg-black/60 p-1.5 text-[10px] text-zinc-300">{ap.payload.lines}</pre>
                        )}
                        {typeof ap.payload.actionUrl === "string" && ap.payload.actionUrl && (
                          <div className="truncate">
                            <span className="text-zinc-400">URL:</span>{" "}
                            <a href={ap.payload.actionUrl} target="_blank" rel="noreferrer" className="text-[#3985FF] underline">{ap.payload.actionUrl}</a>
                          </div>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-[10px] opacity-50">{new Date(ap.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSimulatedId(isSimOpen ? null : ap.id)}
                      className={`rounded-md border px-3 py-1.5 font-semibold transition ${
                        isSimOpen
                          ? "border-sky-400 bg-sky-500/20 text-sky-200"
                          : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                      }`}
                    >
                      {isSimOpen ? "✕ إخفاء المحاكي" : "🔍 محاكاة النتيجة"}
                    </button>
                    {ap.status === "pending" && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDecision("approve")}
                          className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          ✓ Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDecision("reject")}
                          className="rounded-md bg-red-600/80 px-3 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                        >
                          ✕ Reject
                        </button>
                      </>
                    )}
                  </div>
                  </div>
                  {isSimOpen && (
                    <ApprovalSimulator
                      item={ap}
                      years={allYears || years}
                      subjects={allSubjects || subjects}
                      staffEmails={staffEmails}
                      busy={busy}
                      onApprove={() => handleDecision("approve")}
                      onReject={() => handleDecision("reject")}
                    />
                  )}
                </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {section === "exams" && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">🏆 Exam Leaderboard</h2>
              <div className="flex gap-1.5 text-xs">
                {[
                  { slug: "cpp-year1", label: "C++ (Year 1)" },
                  { slug: "sns-year1", label: "SNS الأمن القومي (Year 1)" },
                  { slug: "ds-year2", label: "Data Structures (Year 2)" },
                ].map((ex) => (
                  <button
                    key={ex.slug}
                    type="button"
                    onClick={async () => {
                      setExamSlug(ex.slug);
                      const r = await fetch(`/api/exams/score?exam=${ex.slug}&model=${examModel}`, { cache: "no-store" });
                      if (r.ok) { const d = await r.json(); setExamScores(d.scores || []); }
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold ${examSlug === ex.slug ? "bg-[#1E6EFF] text-white" : "bg-black/40 opacity-70"}`}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 text-xs">
              {["model-1", "model-2", "model-3"].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={async () => {
                    setExamModel(m);
                    const r = await fetch(`/api/exams/score?exam=${examSlug}&model=${m}`, { cache: "no-store" });
                    if (r.ok) { const d = await r.json(); setExamScores(d.scores || []); }
                  }}
                  className={`rounded-md px-3 py-1.5 font-semibold ${examModel === m ? "bg-white/20" : "bg-black/40 opacity-70"}`}
                >
                  {m.replace("-", " ").toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {!examScores.length ? (
            <p className="text-xs opacity-60">No submissions yet for {examModel}.</p>
          ) : (
            <div className="flex flex-col gap-1.5 text-xs">
              {examScores.map((row, idx) => (
                <div key={row.id} className="flex items-center justify-between rounded-lg bg-black/50 px-3 py-2">
                  <span className="font-semibold">
                    <span className="mr-2 text-amber-300">#{idx + 1}</span>
                    {row.student_name}
                  </span>
                  <span className="font-bold text-emerald-300">
                    {row.score} / {row.total}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === "staff" && (
        <div className="flex flex-col gap-5">
          {permissions.canAdd && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setMsg("");
                const r = await fetch("/api/admin/staff", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: staffName.trim(), email: staffEmail.trim(), role: staffRole }),
                });
                const d = await r.json().catch(() => ({}));
                setBusy(false);
                if (r.ok) {
                  setMsg(d?.pendingApproval ? d.message : `Added "${staffName.trim()}".`);
                  setStaffName("");
                  setStaffEmail("");
                  if (!d?.pendingApproval) router.refresh();
                } else setMsg(d.error || "Failed to add.");
              }}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-4"
            >
              <input type="text" required value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Name (e.g. DR AHMED)" className="min-w-[150px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
              <input type="email" required dir="ltr" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="email@acu.edu.eg" className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
              <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as "doctor" | "ta")} className="rounded-lg bg-black/60 p-2.5 text-sm">
                <option value="doctor">Doctor</option>
                <option value="ta">TA</option>
              </select>
              <button type="submit" disabled={busy} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Add</button>
            </form>
          )}
          <div className="rounded-xl border border-white/10 bg-black/30 p-4">
            <h2 className="mb-3 font-semibold">Doctors & TAs ({staffEmails.length})</h2>
            <ul className="flex flex-col gap-2">
              {staffEmails.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/50 p-2.5 text-sm">
                  <div className="min-w-0">
                    <span className="mr-2 rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase">{item.role}</span>
                    <span className="font-medium">{item.name}</span>
                    <span className="ml-2 text-xs text-sky-300" dir="ltr">{item.email}</span>
                  </div>
                  <div className="flex gap-2">
                    {permissions.canEdit && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const name = prompt("New name:", item.name);
                          if (!name?.trim()) return;
                          const email = prompt("New email:", item.email);
                          if (!email?.trim()) return;
                          patchApi("/api/admin/staff", { id: item.id, name: name.trim(), email: email.trim() }, `Updated "${name.trim()}".`);
                        }}
                        className="text-xs opacity-70 hover:opacity-100"
                      >
                        ✏️
                      </button>
                    )}
                    {permissions.canDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          const r = await fetch("/api/admin/staff", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) });
                          const d = await r.json().catch(() => ({}));
                          setBusy(false);
                          if (r.ok) {
                            setMsg(d?.pendingApproval ? d.message : `Deleted "${item.name}".`);
                            if (!d?.pendingApproval) router.refresh();
                          } else {
                            setMsg(d?.error || "Failed to delete.");
                          }
                        }}
                        className="text-xs text-red-400 hover:text-red-300"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {section === "content" && (
        <>
      {/* Focused Content Sub-Navigation (Progressive Disclosure) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B111C] p-2">
        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setContentView("materials")}
            className={`rounded-lg px-3 py-1.5 font-semibold transition ${contentView === "materials" ? "bg-[#1E6EFF] text-white" : "text-zinc-300 hover:bg-white/5"}`}
          >
            📄 Materials
          </button>
          <button
            type="button"
            onClick={() => setContentView("categories")}
            className={`rounded-lg px-3 py-1.5 font-semibold transition ${contentView === "categories" ? "bg-[#1E6EFF] text-white" : "text-zinc-300 hover:bg-white/5"}`}
          >
            📁 Categories
          </button>
          {permissions.canManageSubjects && (
            <button
              type="button"
              onClick={() => setContentView("subjects")}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${contentView === "subjects" ? "bg-[#1E6EFF] text-white" : "text-zinc-300 hover:bg-white/5"}`}
            >
              📘 Subjects & Banner
            </button>
          )}
          {permissions.canManageYears && (
            <button
              type="button"
              onClick={() => setContentView("years")}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${contentView === "years" ? "bg-[#1E6EFF] text-white" : "text-zinc-300 hover:bg-white/5"}`}
            >
              🎓 Years & Sections
            </button>
          )}
        </div>
        <span className="px-2 text-[11px] text-zinc-400">
          {currentYearObj?.nameAr || yearSlug}
          {currentSubject ? ` / ${currentSubject.name}` : ""}
          {currentFolder ? ` / ${currentFolder.name}` : ""}
        </span>
      </div>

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
      {contentView === "years" && permissions.canManageYears && (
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

      {/* Manage Sections (Folders) in Selected Year */}
      {contentView === "years" && permissions.canManageYears && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-4">
          <h2 className="mb-3 font-semibold">Sections in {currentYearObj?.nameAr || yearSlug}</h2>
          <div className="mb-3 flex flex-wrap gap-2">
            {yearSections.map((sec, idx) => (
              <div key={sec.id} className="flex items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
                <span>📁 {sec.nameAr || sec.name}</span>
                <button type="button" disabled={busy || idx === 0} onClick={() => patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, direction: "up" }, "Reordered section.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move up">↑</button>
                <button type="button" disabled={busy || idx === yearSections.length - 1} onClick={() => patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, direction: "down" }, "Reordered section.")} className="text-xs opacity-60 hover:opacity-100 disabled:opacity-20" title="Move down">↓</button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const name = prompt("New English name:", sec.name);
                    if (!name?.trim()) return;
                    const nameAr = prompt("New Arabic name (optional):", sec.nameAr || "") ?? "";
                    patchApi("/api/admin/sections", { year: yearSlug, section: sec.slug, name: name.trim(), nameAr: nameAr.trim() }, `Renamed "${name.trim()}".`);
                  }}
                  className="text-xs opacity-70 hover:opacity-100"
                  title="Rename"
                >
                  ✏️
                </button>
                <button type="button" disabled={busy} onClick={() => deleteSection(sec.slug, sec.name)} className="ml-1 text-xs text-red-400 hover:text-red-300" title="Delete">✕</button>
              </div>
            ))}
            {!yearSections.length && <p className="text-xs opacity-60">No sections yet (subjects show directly in this year).</p>}
          </div>
          <form onSubmit={addSection} className="flex flex-wrap items-center gap-2">
            <input type="text" value={newSectionName} onChange={(e) => setNewSectionName(e.target.value)} placeholder="Section English name (e.g. Official)" className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
            <input type="text" value={newSectionAr} onChange={(e) => setNewSectionAr(e.target.value)} placeholder="الاسم بالعربي (مثلاً: الرسمية)" className="min-w-[180px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm" />
            <button type="submit" disabled={busy || !newSectionName.trim()} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Add Section</button>
          </form>
        </div>
      )}

      {/* Manage Subjects in Selected Year */}
      {contentView === "subjects" && permissions.canManageSubjects && (
      <div className="rounded-xl border border-white/10 bg-black/30 p-4">
        <h2 className="mb-3 font-semibold">Subjects in {years.find((y) => y.slug === yearSlug)?.nameAr || yearSlug}</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {yearSubjects.map((s, idx) => (
            <div key={s.id} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-black/50 px-3 py-1.5 text-sm">
              <span>{s.name}</span>
              {yearSections.length > 0 && permissions.canEdit && (
                <select
                  value={s.section || ""}
                  disabled={busy}
                  onChange={(e) =>
                    patchApi(
                      "/api/admin/subjects",
                      { subject: s.slug, section: e.target.value || null },
                      `Moved "${s.name}" to ${e.target.value || "No Section"}.`
                    )
                  }
                  className="ml-1 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-amber-200"
                  title="Move to Section"
                >
                  <option value="">No Section</option>
                  {yearSections.map((sec) => (
                    <option key={sec.id} value={sec.slug}>
                      📁 {sec.nameAr || sec.name}
                    </option>
                  ))}
                </select>
              )}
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
          {yearSections.length > 0 && (
            <select
              value={newSubjectSection}
              onChange={(e) => setNewSubjectSection(e.target.value)}
              className="rounded-lg bg-black/60 p-2.5 text-sm"
            >
              <option value="">No Section</option>
              {yearSections.map((sec) => (
                <option key={sec.id} value={sec.slug}>
                  📁 {sec.nameAr || sec.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" disabled={busy || !newSubjectName.trim()} className="glass px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Add Subject
          </button>
        </form>
      </div>
      )}

      {/* Subject Banner Image */}
      {contentView === "subjects" && currentSubject && permissions.canEdit && (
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
      {contentView === "materials" && permissions.canAdd && (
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
            {fileRows.map((row, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-black/40 p-2">
                <input
                  type="text"
                  required
                  value={row.name}
                  onChange={(e) => setFileRows(fileRows.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                  placeholder="File name (e.g. Lecture 1.pdf)"
                  className="min-w-[160px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
                />
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={row.link}
                  onChange={(e) => setFileRows(fileRows.map((r, i) => (i === idx ? { ...r, link: e.target.value } : r)))}
                  placeholder="https://... (link)"
                  className="min-w-[200px] flex-1 rounded-lg bg-black/60 p-2.5 text-sm"
                />
                {fileRows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setFileRows(fileRows.filter((_, i) => i !== idx))}
                    className="rounded px-2.5 py-2 text-xs text-red-400 hover:bg-red-500/20"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFileRows([...fileRows, { name: "", link: "" }])}
                className="rounded-lg border border-dashed border-white/25 px-4 py-2.5 text-xs font-semibold opacity-80 hover:opacity-100"
              >
                + Add Another File
              </button>
              <button type="submit" disabled={busy || !currentFolder} className="glass flex-1 p-3 font-semibold disabled:opacity-50">
                Save {fileRows.length > 1 ? `${fileRows.length} Files` : "File"}
              </button>
            </div>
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
      {contentView === "materials" && currentFolder && (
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
            <span>{isAr ? "سجل الزيارات والتحليلات" : "Site Logs"}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live
            </span>
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setLogTab("daily")}
              className={`rounded-md px-3 py-1 ${logTab === "daily" ? "bg-[#1E6EFF] font-semibold text-white" : "bg-black/40 opacity-75 hover:opacity-100"}`}
            >
              {isAr ? "📅 اليومي والتوتل" : "📅 Daily & Totals"}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("visitors")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 ${
                logTab === "visitors"
                  ? "bg-purple-600 font-semibold text-white"
                  : "bg-purple-500/15 text-purple-200 hover:bg-purple-500/25"
              }`}
            >
              <span>{isAr ? "🪪 الزوار والأجهزة" : "🪪 Visitors & Devices"}</span>
              {liveVisitorIdentity.totals.uniqueVisitors > 0 && (
                <span className="rounded-full bg-black/40 px-1.5 py-0.5 text-[10px] font-bold">
                  {liveVisitorIdentity.totals.returningVisitors}/{liveVisitorIdentity.totals.uniqueVisitors}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("by_ip")}
              className={`rounded-md px-3 py-1 ${logTab === "by_ip" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              {isAr ? "حسب الـ IP (المستخدمين)" : "By IP (Users)"}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("visits")}
              className={`rounded-md px-3 py-1 ${logTab === "visits" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              {isAr ? "الزيارات" : "Visits"}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("files")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 ${
                logTab === "files"
                  ? "bg-emerald-600 font-semibold text-white"
                  : "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              }`}
            >
              <span>{isAr ? "📁 سجل الملفات" : "📁 File Logs"}</span>
              {liveFileLogs.totals.totalEvents > 0 && (
                <span className="rounded-full bg-black/40 px-1.5 py-0.5 text-[10px] font-bold">
                  {liveFileLogs.totals.totalEvents}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("security")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 ${
                logTab === "security"
                  ? "bg-red-600 font-semibold text-white"
                  : liveSecurity.totals.totalEvents > 0
                  ? "bg-red-500/15 text-red-200 hover:bg-red-500/25"
                  : "bg-black/40 opacity-70"
              }`}
            >
              <span>{isAr ? "🛡️ الهجمات والأمان" : "🛡️ Security & Attacks"}</span>
              {liveSecurity.totals.totalEvents > 0 && (
                <span className="rounded-full bg-black/40 px-1.5 py-0.5 text-[10px] font-bold">
                  {liveSecurity.totals.totalEvents}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setLogTab("audit")}
              className={`rounded-md px-3 py-1 ${logTab === "audit" ? "bg-white/20 font-semibold" : "bg-black/40 opacity-70"}`}
            >
              {isAr ? "سجل الإدارة" : "Admin Audit"}
            </button>
          </div>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="flex items-center justify-center gap-1.5 text-lg font-bold text-green-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
              {liveStats.onlineNow ?? 0}
            </div>
            <div className="opacity-70">{isAr ? "متصل الآن (5 د)" : "Online Now (5m)"}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-teal-400">{liveStats.uniqueVisitors ?? liveStats.uniqueIps}</div>
            <div className="opacity-70">{isAr ? "الزوار الفريدون" : "Unique Visitors"}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-emerald-400">{liveStats.uniqueIps}</div>
            <div className="opacity-70">{isAr ? "عناوين IP" : "Unique IPs"}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-sky-400">{liveStats.totalVisits}</div>
            <div className="opacity-70">{isAr ? "إجمالي الزيارات" : "Total Visits"}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-2.5">
            <div className="text-lg font-bold text-amber-400">{liveStats.totalClicks}</div>
            <div className="opacity-70">{isAr ? "نقرات الملفات" : "File Clicks"}</div>
          </div>
        </div>
        <div className="mb-3">
          <YearAnalyticsSection
            stats={liveStats}
            lang={lang}
            allowedYearSlugs={years.map((y) => y.slug)}
            isOwner={role === "owner" || permissions.years.includes("*")}
          />
        </div>
        {(() => {
          const allYearsMeta = allYears && allYears.length ? allYears : years;
          const visibleYearList = allYearsMeta.filter((y) =>
            role === "owner" || permissions.years.includes("*") ? true : years.some((py) => py.slug === y.slug)
          );
          const slugToYear = new Map<string, string>();
          const nameToYear = new Map<string, string>();
          for (const sub of allSubjects && allSubjects.length ? allSubjects : subjects) {
            const ySlug = sub.year || "year-1";
            slugToYear.set(sub.slug, ySlug);
            nameToYear.set(sub.name.toLowerCase(), ySlug);
          }
          const validYearSet = new Set(allYearsMeta.map((y) => y.slug));
          const yearLabelOf = (slug: string) => {
            const found = allYearsMeta.find((y) => y.slug === slug);
            return found ? (isAr && found.nameAr ? found.nameAr : found.name) : slug;
          };
          const resolveEntryYear = (entry: Record<string, unknown>): string | null => {
            const p = String(entry.path || "");
            const segs = p.split("/").filter(Boolean);
            if (segs[0] === "s" && segs[1] && slugToYear.has(segs[1])) return slugToYear.get(segs[1]) || null;
            if (segs[0] === "y" && segs[1] && validYearSet.has(segs[1])) return segs[1];
            const subj = String(entry.subject || "").toLowerCase();
            if (subj && nameToYear.has(subj)) return nameToYear.get(subj) || null;
            return null;
          };

          if (logTab === "daily") {
            return (
              <DailyAnalyticsTab
                daily={liveStats.daily}
                years={visibleYearList}
                overall={liveStats}
                lang={lang}
                isOwner={role === "owner" || permissions.years.includes("*")}
              />
            );
          }

          if (logTab === "visitors") {
            return <VisitorIdentityTab data={liveVisitorIdentity} lang={lang} />;
          }

          if (logTab === "files") {
            return <FileLogsTab data={liveFileLogs} lang={lang} />;
          }

          if (logTab === "security") {
            return (
              <SecurityAttacksTab
                data={liveSecurity}
                lang={lang}
                canManageBlocks={role === "owner" || (permissions.canViewLogs && permissions.canEdit)}
                onRefresh={refreshLogsNow}
              />
            );
          }

          return (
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
              const allEntries = Array.from(grouped.entries()).map(([ip, items]) => {
                const ySet = new Set<string>();
                for (const item of items) {
                  const ys = resolveEntryYear(item);
                  if (ys) ySet.add(ys);
                }
                return { ip, items, ipYears: Array.from(ySet).sort() };
              });
              const entries = allEntries.filter(({ ipYears }) => {
                if (ipYearFilter === "all") return true;
                if (ipYearFilter === "multi") return ipYears.length >= 2;
                if (ipYearFilter === "general") return ipYears.length === 0;
                return ipYears.includes(ipYearFilter);
              });
              if (!allEntries.length) return <p className="p-3 text-center opacity-60">{isAr ? "لا توجد زيارات مسجلة بعد." : "No visits recorded yet."}</p>;
              return (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 p-2">
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setIpYearFilter("all")}
                        className={`rounded-md px-2.5 py-1 font-semibold ${ipYearFilter === "all" ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300"}`}
                      >
                        {isAr ? "الكل" : "All"} ({allEntries.length})
                      </button>
                      {visibleYearList.map((y) => (
                        <button
                          key={y.slug}
                          type="button"
                          onClick={() => setIpYearFilter(y.slug)}
                          className={`rounded-md px-2.5 py-1 font-semibold ${ipYearFilter === y.slug ? "bg-[#1E6EFF] text-white" : "bg-white/5 text-zinc-300"}`}
                        >
                          {isAr && y.nameAr ? y.nameAr : y.name}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIpYearFilter("multi")}
                        className={`rounded-md px-2.5 py-1 font-semibold ${ipYearFilter === "multi" ? "bg-purple-600 text-white" : "bg-white/5 text-purple-200"}`}
                      >
                        {isAr ? "دخل الاتنين" : "Both Years"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIpYearFilter("general")}
                        className={`rounded-md px-2.5 py-1 font-semibold ${ipYearFilter === "general" ? "bg-zinc-600 text-white" : "bg-white/5 text-zinc-300"}`}
                      >
                        {isAr ? "عام فقط" : "General Only"}
                      </button>
                    </div>
                    <span className="text-[10px] text-zinc-400">
                      {isAr ? `معروض ${entries.length} IP (آخر 200 حدث)` : `Showing ${entries.length} IPs (latest 200 events)`}
                    </span>
                  </div>
                  {!entries.length && (
                    <p className="p-3 text-center opacity-60">{isAr ? "لا توجد عناوين IP مطابقة لهذا الفلتر." : "No IPs match this filter."}</p>
                  )}
                  {entries.map(({ ip, items, ipYears }) => {
                    const lastTs = items[0]?.ts
                      ? new Date(String(items[0].ts)).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true })
                      : "—";
                    const clicks = items.filter((i) => i.type === "file_click").length;
                    return (
                      <details key={ip} className="rounded-lg border border-white/10 bg-black/40 p-3">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-emerald-300">{ip}</span>
                            {ipYears.length >= 2 && (
                              <span className="rounded-full border border-purple-400/40 bg-purple-500/20 px-2 py-0.5 text-[10px] text-purple-200">
                                🔀 {isAr ? "الاتنين" : "Both"}
                              </span>
                            )}
                            {ipYears.length > 0 ? (
                              ipYears.map((ys) => (
                                <span
                                  key={ys}
                                  className="rounded-full border border-[#1E6EFF]/40 bg-[#1E6EFF]/15 px-2 py-0.5 text-[10px] text-[#7BB2FF]"
                                >
                                  {yearLabelOf(ys)}
                                </span>
                              ))
                            ) : (
                              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-400">
                                {isAr ? "عام" : "General"}
                              </span>
                            )}
                          </span>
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
          ) : logTab === "audit" ? (
            (() => {
              if (!liveAudit.length) return <p className="p-3 text-center opacity-60">No admin actions recorded yet.</p>;
              const uniqueUsers = Array.from(new Set(liveAudit.map((e) => String(e.username || "unknown")))).sort();
              const q = auditSearch.trim().toLowerCase();
              const filteredAudit = liveAudit.filter((entry) => {
                const u = String(entry.username || "unknown");
                const act = String(entry.action || "").toLowerCase();
                const tgt = String(entry.target || "").toLowerCase();
                const ip = String(entry.ip || "").toLowerCase();
                if (auditUserFilter !== "all" && u !== auditUserFilter) return false;
                if (auditActionFilter !== "all") {
                  if (auditActionFilter === "edit") {
                    if (!act.includes("edit") && !act.includes("update")) return false;
                  } else if (!act.includes(auditActionFilter)) {
                    return false;
                  }
                }
                if (q && !u.toLowerCase().includes(q) && !act.includes(q) && !tgt.includes(q) && !ip.includes(q)) return false;
                return true;
              });
              const byUser = new Map<string, Record<string, unknown>[]>();
              for (const entry of filteredAudit) {
                const u = String(entry.username || "unknown");
                const list = byUser.get(u) || [];
                list.push(entry);
                byUser.set(u, list);
              }
              return (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <select value={auditUserFilter} onChange={(e) => setAuditUserFilter(e.target.value)} className="rounded-lg bg-black/60 px-2.5 py-1.5">
                      <option value="all">All Users (كل اليوزرات)</option>
                      {uniqueUsers.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                    <select value={auditActionFilter} onChange={(e) => setAuditActionFilter(e.target.value)} className="rounded-lg bg-black/60 px-2.5 py-1.5">
                      <option value="all">All Actions (كل العمليات)</option>
                      <option value="add">Add (إضافة)</option>
                      <option value="edit">Edit / Update (تعديل)</option>
                      <option value="delete">Delete (مسح)</option>
                      <option value="login">Login (تسجيل دخول)</option>
                      <option value="approval">Approvals (الموافقات)</option>
                    </select>
                    <input
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Search action, target, or IP..."
                      className="min-w-[180px] flex-1 rounded-lg bg-black/60 px-3 py-1.5"
                    />
                  </div>
                  {!filteredAudit.length && <p className="p-3 text-center opacity-60">No matching admin actions.</p>}
                  {Array.from(byUser.entries()).map(([user, actions]) => {
                    const buckets = new Map<string, Record<string, unknown>[]>();
                    for (const entry of actions) {
                      const ms = entry.ts ? new Date(String(entry.ts)).getTime() : 0;
                      const bucketMs = ms ? Math.floor(ms / (5 * 60 * 1000)) * (5 * 60 * 1000) : 0;
                      const bucketLabel = bucketMs
                        ? new Date(bucketMs).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true })
                        : "Unknown time";
                      const list = buckets.get(bucketLabel) || [];
                      list.push(entry);
                      buckets.set(bucketLabel, list);
                    }
                    return (
                      <details key={user} className="rounded-lg border border-white/10 bg-black/40 p-3">
                        <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
                          <span className="text-emerald-300">👤 {user}</span>
                          <span className="text-[11px] font-normal opacity-70">{actions.length} actions • {buckets.size} parts (5m)</span>
                        </summary>
                        <div className="mt-2.5 flex flex-col gap-2 border-t border-white/10 pt-2">
                          {Array.from(buckets.entries()).map(([bucketLabel, bucketActions]) => (
                            <details key={bucketLabel} className="rounded border border-white/10 bg-black/30 p-2">
                              <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold text-amber-200">
                                <span>🕒 {bucketLabel} (5m window)</span>
                                <span className="opacity-70">{bucketActions.length} actions</span>
                              </summary>
                              <ul className="mt-2 flex flex-col gap-1.5">
                                {bucketActions.map((entry, idx) => {
                                  const ts = entry.ts
                                    ? new Date(String(entry.ts)).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", hour12: true })
                                    : "—";
                                  const action = String(entry.action || "action");
                                  const isAlert = action.includes("failed") || action.includes("delete");
                                  return (
                                    <li key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded bg-black/40 px-2.5 py-1.5">
                                      <span className="flex items-center gap-2">
                                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${isAlert ? "bg-red-500/20 text-red-300" : "bg-emerald-500/20 text-emerald-300"}`}>
                                          {action}
                                        </span>
                                        <span className="text-white/85">
                                          {[
                                            entry.target && `${entry.target}`,
                                            Array.isArray(entry.after) && entry.after.length ? `(${entry.after.join(", ")})` : "",
                                            entry.ip && `• IP: ${entry.ip}`,
                                          ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        </span>
                                      </span>
                                      <span className="text-[10px] opacity-60">{ts}</span>
                                    </li>
                                  );
                                })}
                              </ul>
                            </details>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                </div>
              );
            })()
          ) : liveVisits.length === 0 ? (
            <p className="p-3 text-center opacity-60">No visits recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {liveVisits.map((entry, idx) => {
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

                const visitYear = logTab === "visits" ? resolveEntryYear(entry) : null;
                return (
                  <li key={idx} className="flex flex-col gap-1 rounded-lg border border-white/5 bg-black/40 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                          {label}
                        </span>
                        {logTab === "visits" && (
                          <span className="rounded-full border border-[#1E6EFF]/35 bg-[#1E6EFF]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7BB2FF]">
                            {visitYear ? yearLabelOf(visitYear) : isAr ? "عام" : "General"}
                          </span>
                        )}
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
          );
        })()}
      </div>
      )}

      {msg && (
        <div
          role="status"
          dir={msg.includes("المالك") || msg.includes("تم") ? "rtl" : "ltr"}
          className={`fixed left-1/2 top-4 z-50 flex w-[92%] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur ${
            msg.includes("Pending Owner Approval") || msg.includes("للمالك")
              ? "border-amber-400/70 bg-amber-950/95 text-amber-100"
              : "border-[#1E6EFF]/50 bg-[#0B111C]/95 text-white"
          }`}
        >
          <span className="flex items-center gap-2">
            {(msg.includes("Pending Owner Approval") || msg.includes("للمالك")) && <span>⏳</span>}
            <span>{msg}</span>
          </span>
          <button type="button" onClick={() => setMsg("")} className="rounded px-2 py-0.5 text-xs text-zinc-400 hover:bg-white/10 hover:text-white">✕</button>
        </div>
      )}
      </div>
    </div>
  );
}
