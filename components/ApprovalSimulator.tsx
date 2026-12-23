"use client";
import type { StaffEmail, Subject, YearItem } from "@/lib/years";

export type ApprovalItem = {
  id: string;
  requestedBy: string;
  action: string;
  endpoint?: string;
  method?: string;
  summary: string;
  payload?: Record<string, unknown>;
  status: string;
  createdAt: string;
  reviewedBy?: string;
};

type Props = {
  item: ApprovalItem;
  years: YearItem[];
  subjects: Subject[];
  staffEmails: StaffEmail[];
  onApprove?: () => void;
  onReject?: () => void;
  busy?: boolean;
};

type DiffRow = { label: string; before?: string; after?: string };

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function buildSimulation(
  item: ApprovalItem,
  years: YearItem[],
  subjects: Subject[],
  staffEmails: StaffEmail[]
): {
  title: string;
  severity: "add" | "edit" | "delete";
  targetLabel: string;
  effects: string[];
  diffs: DiffRow[];
  warning?: string;
} {
  const p = item.payload || {};
  const action = item.action;
  const isDelete = action.endsWith(".delete") || action.includes("unban-ip");
  const isAdd = action.endsWith(".add") || (action.includes("ban-ip") && !action.includes("unban-ip"));
  const severity: "add" | "edit" | "delete" = isDelete ? "delete" : isAdd ? "add" : "edit";

  const subSlug = str(p.subject);
  const folderSlug = str(p.folder);
  const yearSlug = str(p.year);
  const sub = subjects.find((s) => s.slug === subSlug);
  const folder = sub?.folders.find((f) => f.slug === folderSlug);
  const yr = years.find((y) => y.slug === yearSlug);

  // 1. FILES
  if (action === "files.add") {
    const lines = str(p.lines)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const single = str(p.name) ? [`${str(p.name)} | ${str(p.link)}`] : [];
    const items = lines.length ? lines : single;
    const beforeCount = folder?.files.length ?? 0;
    return {
      title: "إضافة ملفات جديدة للمادة",
      severity: "add",
      targetLabel: [sub?.year, sub?.name || subSlug, folder?.name || folderSlug].filter(Boolean).join(" / "),
      effects: [
        `عدد الملفات في الفولدر سيتغير: ${beforeCount} ← ${beforeCount + items.length}`,
        ...items.slice(0, 6).map((l) => `+ ${l}`),
        ...(items.length > 6 ? [`... و ${items.length - 6} ملفات أخرى`] : []),
      ],
      diffs: [{ label: "عدد الملفات", before: `${beforeCount}`, after: `${beforeCount + items.length}` }],
    };
  }

  if (action === "files.update") {
    const fileIdx = folder?.files.findIndex((f) => f.id === str(p.fileId)) ?? -1;
    const file = fileIdx >= 0 ? folder?.files[fileIdx] : undefined;
    const diffs: DiffRow[] = [];
    const effects: string[] = [];
    if (str(p.name)) {
      diffs.push({ label: "اسم الملف", before: file?.name || "(غير معروف)", after: str(p.name) });
      effects.push(`تغيير اسم الملف من "${file?.name || str(p.fileId)}" إلى "${str(p.name)}"`);
    }
    if (str(p.direction) && fileIdx >= 0 && folder) {
      const swapIdx = str(p.direction) === "up" ? fileIdx - 1 : fileIdx + 1;
      const other = folder.files[swapIdx];
      diffs.push({
        label: "الترتيب",
        before: `#${fileIdx + 1} (${file?.name})`,
        after: other ? `#${swapIdx + 1} (تبديل مع ${other.name})` : `#${fileIdx + 1} (لا تغيير)`,
      });
      if (other) effects.push(`تحريك "${file?.name}" ${str(p.direction) === "up" ? "للأعلى" : "للأسفل"} بدل "${other.name}"`);
    }
    return {
      title: "تعديل بيانات أو ترتيب ملف",
      severity: "edit",
      targetLabel: [sub?.year, sub?.name || subSlug, folder?.name || folderSlug].filter(Boolean).join(" / "),
      effects: effects.length ? effects : ["تحديث بيانات الملف"],
      diffs,
    };
  }

  if (action === "files.delete") {
    const file = folder?.files.find((f) => f.id === str(p.fileId));
    const beforeCount = folder?.files.length ?? 0;
    return {
      title: "حذف ملف من الفولدر",
      severity: "delete",
      targetLabel: [sub?.year, sub?.name || subSlug, folder?.name || folderSlug].filter(Boolean).join(" / "),
      effects: [
        `سيتم حذف الملف: "${file?.name || str(p.fileId)}"`,
        `عدد الملفات سيتغير: ${beforeCount} ← ${Math.max(0, beforeCount - 1)}`,
      ],
      diffs: [{ label: "الملف المحذوف", before: file?.name || str(p.fileId), after: "سيتم الحذف نهائياً" }],
      warning: "الحذف نهائي من قائمة الملفات، وسيختفي الرابط فوراً للطلاب.",
    };
  }

  // 2. FOLDERS
  if (action === "folders.add") {
    const beforeCount = sub?.folders.length ?? 0;
    return {
      title: "إضافة فولدر (تصنيف) جديد للمادة",
      severity: "add",
      targetLabel: [sub?.year, sub?.name || subSlug].filter(Boolean).join(" / "),
      effects: [
        `سيتم إنشاء فولدر جديد باسم "${str(p.name)}"`,
        `عدد الفولدرات في المادة: ${beforeCount} ← ${beforeCount + 1}`,
      ],
      diffs: [{ label: "الفولدر الجديد", before: "غير موجود", after: str(p.name) }],
    };
  }

  if (action === "folders.update") {
    const sorted = sub ? [...sub.folders].sort((a, b) => a.order - b.order) : [];
    const idx = sorted.findIndex((f) => f.slug === folderSlug);
    const fObj = idx >= 0 ? sorted[idx] : folder;
    const diffs: DiffRow[] = [];
    if (str(p.name)) diffs.push({ label: "اسم الفولدر", before: fObj?.name || folderSlug, after: str(p.name) });
    if (str(p.direction) && idx >= 0) {
      const swapIdx = str(p.direction) === "up" ? idx - 1 : idx + 1;
      const other = sorted[swapIdx];
      diffs.push({
        label: "الترتيب",
        before: `#${idx + 1}`,
        after: other ? `#${swapIdx + 1} (تبديل مع ${other.name})` : `#${idx + 1}`,
      });
    }
    return {
      title: "تعديل فولدر داخل المادة",
      severity: "edit",
      targetLabel: [sub?.year, sub?.name || subSlug, fObj?.name || folderSlug].filter(Boolean).join(" / "),
      effects: diffs.map((d) => `${d.label}: ${d.before} ← ${d.after}`),
      diffs,
    };
  }

  if (action === "folders.delete") {
    const fileCount = folder?.files.length ?? 0;
    return {
      title: "حذف فولدر بالكامل",
      severity: "delete",
      targetLabel: [sub?.year, sub?.name || subSlug, folder?.name || folderSlug].filter(Boolean).join(" / "),
      effects: [
        `سيتم حذف الفولدر "${folder?.name || folderSlug}"`,
        `عدد الملفات التي ستُحذف بداخله: ${fileCount} ملف`,
      ],
      diffs: [{ label: "الفولدر", before: `${folder?.name || folderSlug} (${fileCount} ملف)`, after: "محذوف" }],
      warning: fileCount > 0 ? `تنبيه: هذا الفولدر يحتوي على ${fileCount} ملف سيتم حذفهم جميعاً!` : "سيتم حذف الفولدر نهائياً.",
    };
  }

  // 3. SUBJECTS
  if (action === "subjects.add") {
    return {
      title: "إضافة مادة دراسية جديدة",
      severity: "add",
      targetLabel: yr?.nameAr || yr?.name || yearSlug,
      effects: [
        `إنشاء مادة "${str(p.name)}"${str(p.nameAr) ? ` (${str(p.nameAr)})` : ""}`,
        "سيتم إنشاء فولدرين افتراضيين: Lecture و Lab",
      ],
      diffs: [{ label: "المادة الجديدة", before: "غير موجودة", after: str(p.name) }],
    };
  }

  if (action === "subjects.update") {
    const diffs: DiffRow[] = [];
    if (p.name !== undefined) diffs.push({ label: "الاسم (EN)", before: sub?.name || subSlug, after: str(p.name) });
    if (p.nameAr !== undefined) diffs.push({ label: "الاسم (AR)", before: sub?.nameAr || "(فارغ)", after: str(p.nameAr) || "(فارغ)" });
    if (p.image !== undefined) diffs.push({ label: "البانر (صورة)", before: sub?.image || "(بدون)", after: str(p.image) || "(مسح الصورة)" });
    if (p.year !== undefined) diffs.push({ label: "السنة", before: sub?.year || "", after: str(p.year) });
    if (p.section !== undefined) diffs.push({ label: "القسم", before: sub?.section || "(بدون)", after: str(p.section) || "(بدون)" });
    if (str(p.direction)) diffs.push({ label: "الترتيب", before: sub?.name || subSlug, after: `تحريك ${str(p.direction) === "up" ? "للأعلى" : "للأسفل"}` });
    return {
      title: "تعديل بيانات مادة دراسية",
      severity: "edit",
      targetLabel: sub?.name || subSlug,
      effects: diffs.map((d) => `${d.label}: ${d.before} ← ${d.after}`),
      diffs,
    };
  }

  if (action === "subjects.delete") {
    const fCount = sub?.folders.length ?? 0;
    const filesCount = sub?.folders.reduce((acc, f) => acc + f.files.length, 0) ?? 0;
    return {
      title: "حذف مادة دراسية بالكامل",
      severity: "delete",
      targetLabel: [sub?.year, sub?.name || subSlug].filter(Boolean).join(" / "),
      effects: [
        `حذف المادة "${sub?.name || subSlug}"`,
        `سيتم حذف ${fCount} فولدر و ${filesCount} ملف تابع لها`,
      ],
      diffs: [{ label: "المادة", before: `${sub?.name || subSlug} (${filesCount} ملف)`, after: "محذوفة نهائياً" }],
      warning: `تحذير خطير: حذف المادة سيمسح ${fCount} فولدرات و ${filesCount} ملفاً نهائياً!`,
    };
  }

  // 4. SECTIONS & YEARS
  if (action.startsWith("sections.")) {
    const secSlug = str(p.section);
    const secObj = yr?.sections?.find((s) => s.slug === secSlug);
    const affectedSubs = subjects.filter((s) => (s.year || "year-1") === yearSlug && s.section === secSlug).length;
    return {
      title: action === "sections.add" ? "إضافة قسم في السنة" : action === "sections.delete" ? "حذف قسم من السنة" : "تعديل قسم",
      severity,
      targetLabel: `${yr?.nameAr || yr?.name || yearSlug}${secObj ? ` / ${secObj.name}` : ""}`,
      effects: [
        item.summary,
        ...(action === "sections.delete" && affectedSubs > 0 ? [`${affectedSubs} مادة داخل هذا القسم ستصبح بدون قسم (Unassigned)`] : []),
      ],
      diffs: str(p.name) ? [{ label: "اسم القسم", before: secObj?.name || "(جديد)", after: str(p.name) }] : [],
      warning: action === "sections.delete" ? "سيتم حذف القسم وفك ارتباط المواد التابعة له." : undefined,
    };
  }

  if (action.startsWith("years.")) {
    const affectedSubs = subjects.filter((s) => (s.year || "year-1") === yearSlug).length;
    return {
      title: action === "years.add" ? "إضافة سنة دراسية" : action === "years.delete" ? "حذف سنة دراسية" : "تعديل سنة دراسية",
      severity,
      targetLabel: yr?.nameAr || yr?.name || yearSlug || str(p.name),
      effects: [
        item.summary,
        ...(action === "years.delete" && affectedSubs > 0 ? [`تنبيه: يوجد ${affectedSubs} مادة مرتبطة بهذه السنة`] : []),
      ],
      diffs: str(p.name) ? [{ label: "اسم السنة", before: yr?.name || "(جديد)", after: str(p.name) }] : [],
      warning: action === "years.delete" ? "حذف السنة قد يخفي المواد المرتبطة بها من التنقل." : undefined,
    };
  }

  // 5. ANNOUNCEMENTS
  if (action.startsWith("announcements.")) {
    return {
      title: action === "announcements.add" ? "نشر إعلان جديد" : action === "announcements.delete" ? "حذف إعلان" : "تعديل إعلان",
      severity,
      targetLabel: str(p.title) || str(p.id),
      effects: [
        ...(str(p.title) ? [`العنوان: ${str(p.title)}`] : []),
        ...(str(p.priority) ? [`الأولوية: ${str(p.priority).toUpperCase()}`] : []),
        ...(str(p.category) ? [`التصنيف: ${str(p.category)}`] : []),
        ...(str(p.content) ? [`المحتوى: ${str(p.content).slice(0, 120)}${str(p.content).length > 120 ? "..." : ""}`] : []),
      ],
      diffs: [],
      warning: action === "announcements.delete" ? "سيتم حذف الإعلان نهائياً من قاعدة البيانات." : undefined,
    };
  }

  // 6. STAFF
  if (action.startsWith("staff.")) {
    const staffObj = staffEmails.find((x) => x.id === str(p.id));
    const diffs: DiffRow[] = [];
    if (action === "staff.update" && staffObj) {
      if (str(p.name)) diffs.push({ label: "الاسم", before: staffObj.name, after: str(p.name) });
      if (str(p.email)) diffs.push({ label: "الإيميل", before: staffObj.email, after: str(p.email) });
    }
    return {
      title: action === "staff.add" ? "إضافة دكتور/معيد" : action === "staff.delete" ? "حذف دكتور/معيد" : "تعديل بيانات دكتور/معيد",
      severity,
      targetLabel: staffObj?.name || str(p.name) || str(p.id),
      effects: [item.summary],
      diffs,
      warning: action === "staff.delete" ? "سيتم إزالة بيانات التواصل الخاصة به من الصفحة." : undefined,
    };
  }

  // 7. REQUESTS
  if (action.startsWith("requests.")) {
    return {
      title: action === "requests.delete" ? "حذف طلب طالب" : "تحديث حالة طلب طالب",
      severity,
      targetLabel: `Request #${str(p.id).slice(0, 8)}`,
      effects: [
        ...(str(p.status) ? [`الحالة الجديدة: ${str(p.status)}`] : []),
        ...(str(p.internalNotes) ? [`ملاحظات: ${str(p.internalNotes)}`] : []),
      ],
      diffs: str(p.status) ? [{ label: "الحالة", before: "الحالية", after: str(p.status) }] : [],
      warning: action === "requests.delete" ? "سيتم مسح طلب الطالب من قاعدة البيانات." : undefined,
    };
  }

  // 8. SECURITY
  if (action.startsWith("security.")) {
    const ip = str(p.ip);
    const isBan = action === "security.ban-ip";
    return {
      title: isBan ? "تنفيذ حظر IP على الموقع" : "فك حظر IP",
      severity: isBan ? "delete" : "add",
      targetLabel: ip,
      effects: isBan
        ? [
            `سيتم منع ${ip} من الوصول للموقع وقاعدة البيانات`,
            `المدة: ${typeof p.durationMinutes === "number" ? `${p.durationMinutes} دقيقة` : "دائم (Permanent)"}`,
            ...(str(p.reason) ? [`السبب: ${str(p.reason)}`] : []),
          ]
        : [`سيتم إعادة السماح للـ IP ${ip} بالوصول للموقع`],
      diffs: [{ label: "حالة الـ IP", before: isBan ? "مسموح" : "محظور", after: isBan ? "محظور (403)" : "مسموح" }],
      warning: isBan ? "تأكد أن هذا الـ IP لا يخص أحد أعضاء الفريق أو المراقبة." : undefined,
    };
  }

  return {
    title: "معاينة تنفيذ الطلب",
    severity,
    targetLabel: item.action,
    effects: [item.summary],
    diffs: [],
  };
}

export default function ApprovalSimulator({ item, years, subjects, staffEmails, onApprove, onReject, busy }: Props) {
  const sim = buildSimulation(item, years, subjects, staffEmails);
  const borderColor =
    sim.severity === "delete"
      ? "border-red-500/40 bg-red-950/20"
      : sim.severity === "add"
        ? "border-emerald-500/40 bg-emerald-950/20"
        : "border-sky-500/40 bg-sky-950/20";

  return (
    <div dir="rtl" className={`mt-3 rounded-xl border p-3.5 text-xs ${borderColor}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">🔍 محاكي الموافقة (Simulation)</span>
          <span className="font-bold text-white">{sim.title}</span>
        </div>
        {item.method && item.endpoint && (
          <code dir="ltr" className="rounded bg-black/60 px-2 py-0.5 text-[10px] text-zinc-300">
            {item.method} {item.endpoint}
          </code>
        )}
      </div>

      <div className="mt-2.5 space-y-2 text-zinc-200">
        {sim.targetLabel && (
          <div>
            <span className="text-zinc-400">الهدف: </span>
            <span className="font-semibold text-white">{sim.targetLabel}</span>
          </div>
        )}

        {sim.diffs.length > 0 && (
          <div className="space-y-1 rounded-lg border border-white/10 bg-black/50 p-2">
            {sim.diffs.map((d, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-zinc-400">{d.label}:</span>
                {d.before !== undefined && <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-300 line-through">{d.before}</span>}
                <span className="text-zinc-500">←</span>
                {d.after !== undefined && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300">{d.after}</span>}
              </div>
            ))}
          </div>
        )}

        {sim.effects.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-black/40 p-2.5 text-[11px] text-zinc-300">
            {sim.effects.map((eff, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-0.5 text-sky-400">•</span>
                <span className="break-all">{eff}</span>
              </li>
            ))}
          </ul>
        )}

        {sim.warning && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300">
            ⚠️ {sim.warning}
          </div>
        )}
      </div>

      {item.status === "pending" && onApprove && onReject && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onApprove}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            ✓ تأكيد والموافقة الآن (Execute)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onReject}
            className="rounded-lg bg-red-600/80 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            ✕ رفض الطلب
          </button>
        </div>
      )}
    </div>
  );
}
