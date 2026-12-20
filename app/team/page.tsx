import TeamShowcase from "@/components/TeamShowcase";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { getTeamMembers } from "@/lib/team";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const lang = getLang();
  const [content, members] = await Promise.all([getContent(), getTeamMembers(false)]);
  const years = getYears(content);

  return <TeamShowcase lang={lang} members={members} years={years} />;
}
