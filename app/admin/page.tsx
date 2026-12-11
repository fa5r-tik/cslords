import { getContent, getYears } from "@/lib/content";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import AdminPanel from "@/components/AdminPanel";

export const dynamic = "force-dynamic";

export default async function Admin() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  const content = await getContent();
  const years = getYears(content);
  return (
    <div className="glass p-6">
      <h1 className="mb-1 text-xl font-bold">Admin — {s.username} ({s.role})</h1>
      <p className="mb-4 text-sm opacity-70">Manage academic years, subjects, categories, and files.</p>
      <AdminPanel years={years} subjects={[...content.subjects].sort((a, b) => a.order - b.order)} />
    </div>
  );
}
