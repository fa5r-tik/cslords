"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function Tracker() {
  const path = usePathname();
  const lastTracked = useRef<{ path: string; ts: number }>({ path: "", ts: 0 });

  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    const now = Date.now();
    // Prevent duplicate tracking from React StrictMode double-mount or rapid re-renders
    if (lastTracked.current.path === path && now - lastTracked.current.ts < 1500) return;
    lastTracked.current = { path, ts: now };

    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        path,
        referrer: document.referrer,
        screen: `${screen.width}x${screen.height}`,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    }).catch(() => {});
  }, [path]);

  return null;
}
