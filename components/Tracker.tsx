"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { ConsentStatus } from "@/lib/privacy";

export default function Tracker({ initialConsent = "unset" }: { initialConsent?: ConsentStatus }) {
  const path = usePathname();
  const [consent, setConsent] = useState<ConsentStatus>(initialConsent);
  const lastTracked = useRef<{ path: string; ts: number; consent: ConsentStatus }>({
    path: "",
    ts: 0,
    consent: "unset",
  });
  const fpRef = useRef<string | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const next = (ev as CustomEvent<{ consent?: ConsentStatus }>).detail?.consent;
      if (!next) return;
      if (next !== "accepted") {
        // Clear cached fingerprint and stop tracking immediately upon decline/withdrawal
        fpRef.current = null;
        lastTracked.current = { path: "", ts: 0, consent: next };
      }
      setConsent(next);
    };
    window.addEventListener("cslords:consent-changed", handler);
    return () => window.removeEventListener("cslords:consent-changed", handler);
  }, []);

  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    // Strict consent enforcement: NEVER initialize FingerprintJS or call /api/track before explicit acceptance
    if (consent !== "accepted") return;

    const now = Date.now();
    if (
      lastTracked.current.path === path &&
      lastTracked.current.consent === "accepted" &&
      now - lastTracked.current.ts < 1500
    ) {
      return;
    }
    lastTracked.current = { path, ts: now, consent: "accepted" };

    let cancelled = false;
    (async () => {
      let fingerprintId = fpRef.current;
      if (!fingerprintId) {
        try {
          const FingerprintJS = (await import("@fingerprintjs/fingerprintjs")).default;
          const fp = await FingerprintJS.load();
          const res = await fp.get();
          fingerprintId = res.visitorId;
          fpRef.current = fingerprintId;
        } catch {
          fingerprintId = null;
        }
      }

      if (cancelled || consent !== "accepted") return;

      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          path,
          referrer: document.referrer,
          screen: `${screen.width}x${screen.height}`,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          ...(fingerprintId ? { fingerprintId } : {}),
        }),
      }).catch(() => {});
    })();

    return () => {
      cancelled = true;
    };
  }, [path, consent]);

  return null;
}
