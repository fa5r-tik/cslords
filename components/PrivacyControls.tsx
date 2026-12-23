"use client";
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { ConsentStatus } from "@/lib/privacy";

export default function PrivacyControls({
  lang,
  initialConsent,
  initialHasDeviceCookie,
}: {
  lang: Lang;
  initialConsent: ConsentStatus;
  initialHasDeviceCookie: boolean;
}) {
  const isAr = lang === "ar";
  const [consent, setConsent] = useState<ConsentStatus>(initialConsent);
  const [hasDeviceCookie, setHasDeviceCookie] = useState(initialHasDeviceCookie);
  const [confirmForget, setConfirmForget] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refreshStatus = async () => {
    try {
      const r = await fetch("/api/privacy/consent", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (d.consent) setConsent(d.consent);
      setHasDeviceCookie(Boolean(d.hasDeviceCookie));
    } catch {
      // ignore network error
    }
  };

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ consent?: ConsentStatus }>).detail;
      if (detail?.consent) setConsent(detail.consent);
      void refreshStatus();
    };
    window.addEventListener("cslords:consent-changed", handler);
    return () => window.removeEventListener("cslords:consent-changed", handler);
  }, []);

  async function updateConsent(status: "accepted" | "declined" | "withdrawn") {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/privacy/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: d.error || (isAr ? "حدث خطأ، حاول مجدداً." : "Request failed.") });
        return;
      }
      setConsent(d.consent || status);
      setHasDeviceCookie(Boolean(d.trackingActive));
      window.dispatchEvent(new CustomEvent("cslords:consent-changed", { detail: { consent: d.consent || status } }));
      if (status === "accepted") {
        setMsg({ ok: true, text: isAr ? "تم تفعيل موافقة التتبع وإنشاء معرّف الجهاز." : "Consent accepted and device ID issued." });
      } else {
        setMsg({
          ok: true,
          text: isAr
            ? "تم إيقاف التتبع فوراً ومسح جميع كوكيز التعريف من متصفحك."
            : "Tracking stopped immediately and all identifying cookies cleared.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteMyData() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/privacy/forget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: d.error || (isAr ? "تعذر حذف البيانات حالياً." : "Failed to delete stored data.") });
        return;
      }
      setConsent("declined");
      setHasDeviceCookie(false);
      setConfirmForget(false);
      window.dispatchEvent(new CustomEvent("cslords:consent-changed", { detail: { consent: "declined" } }));
      setMsg({
        ok: true,
        text: isAr
          ? "تم مسح جميع سجلات جهازك وزياراتك (وإيميل Google المرتبط إن وجد) من قاعدة البيانات، ومسح جميع الكوكيز نهائياً."
          : "All your stored visits, device records, linked Google email, and cookies have been permanently deleted.",
      });
    } finally {
      setBusy(false);
    }
  }

  const statusBadge =
    consent === "accepted"
      ? { cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300", label: isAr ? "موافق ومفعّل" : "Accepted (Active)" }
      : consent === "withdrawn"
      ? { cls: "border-amber-500/40 bg-amber-500/15 text-amber-200", label: isAr ? "تم سحب الموافقة (متوقف)" : "Withdrawn (Stopped)" }
      : consent === "declined"
      ? { cls: "border-red-500/40 bg-red-500/15 text-red-300", label: isAr ? "مرفوض (متوقف)" : "Declined (Stopped)" }
      : { cls: "border-white/20 bg-white/5 text-zinc-300", label: isAr ? "لم يتم الاختيار بعد (متوقف)" : "Not Set (Tracking Off)" };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#090D14]/85 p-5 shadow-xl backdrop-blur-md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            {isAr ? "التحكم في الموافقة ومسح بياناتك" : "Consent & Data Erasure Controls"}
          </h2>
          <p className="text-xs text-zinc-400">
            {isAr ? "يمكنك سحب موافقتك أو حذف كل سجلاتك فوراً في أي وقت." : "You may withdraw consent or permanently delete all stored records at any time."}
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusBadge.cls}`}>
          {statusBadge.label}
        </span>
      </div>

      <div className="mb-4 grid gap-2 text-xs text-zinc-300 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/40 p-3">
          <div className="opacity-65">{isAr ? "حالة كوكي الجهاز (deviceId)" : "Device Cookie (httpOnly)"}</div>
          <div className="mt-1 font-semibold text-white">
            {hasDeviceCookie ? (isAr ? "نشط (صالح لمدة 180 يوم)" : "Active (180-day expiry)") : isAr ? "غير موجود / محذوف" : "Not present / Cleared"}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/40 p-3">
          <div className="opacity-65">{isAr ? "الحذف التلقائي للبيانات" : "Automatic Retention Expiry"}</div>
          <div className="mt-1 font-semibold text-white">
            {isAr ? "90 يوم للزيارات • 180 يوم للأجهزة والحسابات" : "90 days for visits • 180 days for devices & profiles"}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {consent !== "accepted" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => updateConsent("accepted")}
            className="rounded-xl bg-[#1E6EFF] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#3985FF] disabled:opacity-50"
          >
            {isAr ? "موافق على التحليلات وتفعيل الحماية" : "Accept & Enable Recognition"}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => updateConsent("withdrawn")}
            className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            {isAr ? "سحب الموافقة وإيقاف التتبع فوراً" : "Withdraw Consent & Stop Tracking"}
          </button>
        )}

        {!confirmForget ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmForget(true)}
            className="rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
          >
            {isAr ? "مسح جميع بياناتي نهائياً" : "Delete All My Data"}
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/50 bg-red-950/50 px-3 py-2">
            <span className="text-xs font-semibold text-red-200">
              {isAr ? "متأكد من مسح كل سجلاتك وكوكيز جهازك؟" : "Confirm permanent deletion of all your device & visit records?"}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={deleteMyData}
              className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {busy ? "..." : isAr ? "نعم، امسح الآن" : "Yes, Delete Now"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmForget(false)}
              className="rounded-lg bg-white/10 px-3 py-1 text-xs text-white hover:bg-white/20"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <p className={`mt-3 rounded-xl border px-3 py-2 text-xs ${msg.ok ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200" : "border-red-500/35 bg-red-500/10 text-red-200"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
