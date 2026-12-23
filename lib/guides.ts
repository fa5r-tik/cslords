export type SubjectGuide = {
  slug: string;
  subjectSlug: string;
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  href: string;
  standalonePath: string;
  badge?: string;
  badgeAr?: string;
};

/**
 * Interactive study guides attached to academic subjects.
 */
export const SUBJECT_GUIDES: SubjectGuide[] = [
  {
    slug: "sns-concepts-guide",
    subjectSlug: "sns",
    title: "Comprehensive Study Guide — National Security & State Concept",
    titleAr: "كراسة المفاهيم والمراجعة الشاملة — الأمن القومي ومفهوم الدولة",
    description: "Interactive study guide in CS Lords theme: 4 axes, live search, flashcards, progress tracker & print view.",
    descriptionAr: "صفحة شرح تفاعلية متكاملة تضم المحاور الأربعة، بحث فوري، بطاقات اختبار ذاتي، تتبع المراجعة وطباعة.",
    href: "/s/sns/guide",
    standalonePath: "/s/sns/guide",
    badge: "Interactive Guide",
    badgeAr: "ملف شرح تفاعلي",
  },
];

export const getGuidesBySubject = (subjectSlug: string) =>
  SUBJECT_GUIDES.filter((g) => g.subjectSlug === subjectSlug);
