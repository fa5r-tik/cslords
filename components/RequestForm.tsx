"use client";
import { useState } from "react";

const TYPES = [
  "Missing Material",
  "Broken Download Link",
  "Incorrect or Outdated Material",
  "Website Bug",
  "Incorrect Academic Information",
  "General Feedback",
  "Other",
] as const;

export default function RequestForm({
  lang,
  defaultSubject = "",
  defaultUrl = "",
}: {
  lang: "ar" | "en";
  defaultSubject?: string;
  defaultUrl?: string;
}) {
  const [type, setType] = useState<string>(TYPES[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [subjectSlug, setSubjectSlug] = useState(defaultSubject);
  const [resourceUrl, setResourceUrl] = useState(defaultUrl);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [refId, setRefId] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setRefId("");
    try {
      const r = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          title: title.trim(),
          description: description.trim(),
          subjectSlug: subjectSlug.trim() || undefined,
          resourceUrl: resourceUrl.trim() || undefined,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setRefId(d.id || "submitted");
        setTitle("");
        setDescription("");
      } else {
        setErr(d.error || "Submission failed.");
      }
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="glass-panel mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-bold text-white">
          {lang === "ar" ? "الإبلاغ عن مشكلة أو طلب محتوى" : "Report a Problem / Request Material"}
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          {lang === "ar"
            ? "أبلغنا عن أي رابط معطل أو محاضرة ناقصة وسنقوم بمراجعتها."
            : "Let us know about broken links, missing lectures, or feedback."}
        </p>
      </div>

      <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
        <span>{lang === "ar" ? "نوع الطلب" : "Request Type"}</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
        <span>{lang === "ar" ? "العنوان" : "Title"}</span>
        <input
          type="text"
          required
          minLength={3}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={lang === "ar" ? "مثلاً: محاضرة 4 غير موجودة" : "e.g. Lecture 4 link is broken"}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
        <span>{lang === "ar" ? "التفاصيل" : "Description"}</span>
        <textarea
          required
          minLength={5}
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={lang === "ar" ? "اشرح المشكلة أو المحتوى المطلوب..." : "Describe the issue or missing material..."}
          className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
          <span>{lang === "ar" ? "المادة (اختياري)" : "Subject (optional)"}</span>
          <input
            type="text"
            value={subjectSlug}
            onChange={(e) => setSubjectSlug(e.target.value)}
            placeholder="e.g. Physics"
            className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-300">
          <span>{lang === "ar" ? "رابط ذو صلة (اختياري)" : "Related URL (optional)"}</span>
          <input
            type="text"
            dir="ltr"
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            placeholder="https://..."
            className="rounded-xl border border-white/10 bg-[#05070B]/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1E6EFF]"
          />
        </label>
      </div>

      {err && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{err}</p>}
      {refId && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          ✓ {lang === "ar" ? "تم استلام طلبك بنجاح! رقم المرجع:" : "Submitted successfully! Reference:"} <span className="font-mono">{refId}</span>
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="rounded-xl bg-[#1E6EFF] py-3 text-sm font-semibold text-white transition hover:bg-[#3985FF] disabled:opacity-50"
      >
        {busy ? (lang === "ar" ? "جاري الإرسال..." : "Submitting...") : lang === "ar" ? "إرسال الطلب" : "Submit Request"}
      </button>
    </form>
  );
}
