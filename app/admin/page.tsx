import { getContent, getYears } from "@/lib/content";
import { getSession } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { redirect } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export type LogEntry = Record<string, unknown>;

export default async function Admin() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  const content = await getContent();
  const years = getYears(content);
  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs] = await Promise.all([
    storage.read<LogEntry[]>("audit-log.json", []),
    storage.read<LogEntry[]>(monthKey, []),
  ]);
  const uniqueIps = new Set(visitLogs.map((v) => String(v.ip || "unknown"))).size;
  const totalClicks = visitLogs.filter((v) => v.type === "file_click").length;
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const onlineNow = new Set(
    visitLogs.filter((v) => v.ts && new Date(String(v.ts)).getTime() >= fiveMinAgo).map((v) => String(v.ip || "unknown"))
  ).size;
  return (
    <div className="glass p-6">
      <h1 className="mb-1 text-xl font-bold">Admin — {s.username} ({s.role})</h1>
      <p className="mb-4 text-sm opacity-70">Manage academic years, subjects, categories, and files.</p>
      <AdminPanel
        years={years}
        subjects={[...content.subjects].sort((a, b) => a.order - b.order)}
        auditLogs={auditLogs.slice(-100).reverse()}
        visitLogs={visitLogs.slice(-200).reverse()}
        stats={{ uniqueIps, totalVisits: visitLogs.length, totalClicks, onlineNow }}
      />
    </div>
  );
}
