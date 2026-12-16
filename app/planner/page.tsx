import StudyPlanner from "@/components/StudyPlanner";
import { getContent } from "@/lib/content";
import { getLang } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function PlannerPage() {
  const lang = getLang();
  const content = await getContent();
  const subjects = [...content.subjects]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ slug: s.slug, name: lang === "ar" && s.nameAr ? s.nameAr : s.name }));

  return <StudyPlanner lang={lang} subjects={subjects} />;
}
