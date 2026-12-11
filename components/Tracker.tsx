"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
export default function Tracker() {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith("/admin")) return;
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ path, referrer: document.referrer, screen: `${screen.width}x${screen.height}`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) }).catch(() => {});
  }, [path]);
  return null;
}
