import SmartAssistant from "@/components/SmartAssistant";
import { getContent } from "@/lib/content";
import { getLang } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const lang = getLang();
  const content = await getContent();
  const subjects = [...content.subjects]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ slug: s.slug, name: lang === "ar" && s.nameAr ? s.nameAr : s.name }));

  return <SmartAssistant lang={lang} subjects={subjects} />;
}
