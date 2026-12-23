"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import type { ConsentStatus } from "@/lib/privacy";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; nonce?: string; callback: (resp: { credential?: string }) => void; cancel_on_tap_outside?: boolean }) => void;
          prompt: () => void;
          cancel: () => void;
        };
      };
    };
  }
}

export default function ConsentBanner({
  lang,
  initialConsent,
  googleClientId = "",
}: {
  lang: Lang;
  initialConsent: ConsentStatus;
  googleClientId?: string;
}) {
  const isAr = lang === "ar";
  const pathname = usePathname();
  const [consent, setConsent] = useState<ConsentStatus>(initialConsent);
  const [busy, setBusy] = useState(false);
  const oneTapBooted = useRef(false);

  useEffect(() => {
    const handler = (ev: Event) => {
      const next = (ev as CustomEvent<{ consent?: ConsentStatus }>).detail?.consent;
      if (next) {
        setConsent(next);
        if (next !== "accepted") {
          try {
            window.google?.accounts?.id?.cancel();
          } catch {
            // ignore
          }
        }
      }
    };
    window.addEventListener("cslords:consent-changed", handler);
    return () => window.removeEventListener("cslords:consent-changed", handler);
  }, []);

  // Optional Google One Tap: strictly loads ONLY after explicit consent and when configured
  useEffect(() => {
    if (consent !== "accepted" || !googleClientId || !pathname || pathname.startsWith("/admin")) return;
    if (oneTapBooted.current) return;
    oneTapBooted.current = true;

    let cancelled = false;
    (async () => {
      try {
        const challengeRes = await fetch("/api/auth/google-onetap", { cache: "no-store" });
        if (!challengeRes.ok || cancelled) return;
        const challenge = await challengeRes.json();
        if (!challenge.enabled || !challenge.nonce || !challenge.clientId || cancelled) return;

        const initPrompt = async () => {
          if (cancelled || !window.google?.accounts?.id) return;
          window.google.accounts.id.initialize({
            client_id: challenge.clientId,
            nonce: challenge.nonce,
            cancel_on_tap_outside: true,
            callback: async (resp) => {
              if (!resp.credential) return;
              let fingerprintId: string | undefined;
              try {
                const FingerprintJS = (await import("@fingerprintjs/fingerprintjs")).default;
                const agent = await FingerprintJS.load();
                const fp = await agent.get();
                fingerprintId = fp.visitorId;
              } catch {
                // optional auxiliary signal only
              }
              await fetch("/api/auth/google-onetap", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ credential: resp.credential, fingerprintId }),
              }).catch(() => {});
            },
          });
          window.google.accounts.id.prompt();
        };

        if (window.google?.accounts?.id) {
          await initPrompt();
          return;
        }
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => {
          void initPrompt();
        };
        document.head.appendChild(script);
      } catch {
        // non-fatal: One Tap is strictly optional
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [consent, googleClientId, pathname]);

  if (consent !== "unset" || pathname?.startsWith("/admin") || pathname === "/privacy") {
    return null;
  }

  async function submitDecision(status: "accepted" | "declined") {
    setBusy(true);
    try {
      const r = await fetch("/api/privacy/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (r.ok) {
        setConsent(status);
        window.dispatchEvent(new CustomEvent("cslords:consent-changed", { detail: { consent: status } }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside
      aria-label={isAr ? "إشعار الموافقة على الخصوصية" : "Privacy Consent Banner"}
      className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 rounded-2xl border border-[#1E6EFF]/40 bg-[#090D14]/95 p-4 shadow-2xl backdrop-blur-xl sm:bottom-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs leading-relaxed text-zinc-200">
          <p className="font-bold text-white">
            🍪 {isAr ? "إعدادات الخصوصية والتعرف على الزوار" : "Privacy & Visitor Recognition Consent"}
          </p>
          <p className="mt-1 text-zinc-300">
            {isAr
              ? "بموافقتك نستخدم كوكي جهاز عشوائية آمنة وبصمة متصفح احتياطية لتحسين تحليلات الزيارات (90 يوم للزيارات، 180 يوم للجهاز). قبل موافقتك لا يتم حفظ أي كوكي تعريفية أو تشغيل بصمة المتصفح."
              : "With your consent, we use a secure random httpOnly device cookie and fallback browser fingerprint for analytics (90d visits, 180d device retention). Nothing is stored or run before you accept."}{" "}
            <Link href="/privacy" className="font-semibold text-[#68A2FF] underline hover:text-white">
              {isAr ? "سياسة الخصوصية وحذف البيانات" : "Privacy Policy & Controls"}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => submitDecision("declined")}
            className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
          >
            {isAr ? "رفض" : "Decline"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submitDecision("accepted")}
            className="rounded-xl bg-[#1E6EFF] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#1E6EFF]/25 transition hover:bg-[#3985FF] disabled:opacity-50"
          >
            {isAr ? "موافق" : "Accept"}
          </button>
        </div>
      </div>
    </aside>
  );
}
