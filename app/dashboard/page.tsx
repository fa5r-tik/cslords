import StudentDashboard from "@/components/StudentDashboard";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const lang = getLang();
  const content = await getContent();
  const years = getYears(content).map((y) => ({
    slug: y.slug,
    label: lang === "ar" && y.nameAr ? y.nameAr : y.name,
    subjectCount: content.subjects.filter((s) => (s.year || "year-1") === y.slug).length,
  }));
  return <StudentDashboard lang={lang} years={years} />;
}
