import Link from "next/link";
import { getContent, getYears } from "@/lib/content";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Home() {
  const lang = getLang();
  const content = await getContent();
  const { subjects } = content;
  const years = getYears(content);

  const quickTools = [
    {
      href: "/gpa",
      icon: "🧮",
      title: lang === "ar" ? "حاسبة المعدل (GPA)" : "GPA Calculator",
      desc: lang === "ar" ? "احسب معدلك الفصلي والتراكمي بدقة" : "ACU 2023 Bylaw semester & cumulative GPA",
    },
    {
      href: "/exams",
      icon: "📝",
      title: lang === "ar" ? "بنك الأسئلة والامتحانات" : "Exam Question Bank",
      desc: lang === "ar" ? "نماذج تدريبية تفاعلية بالإجابات والشرح" : "Interactive practice models with explanations",
    },
    {
      href: "/staff",
      icon: "📧",
      title: lang === "ar" ? "إيميلات الدكاترة والمعيدين" : "Doctors & TAs",
      desc: lang === "ar" ? "تواصل مباشر عبر Microsoft Teams" : "Direct Microsoft Teams contact directory",
    },
    {
      href: "/team",
      icon: "👑",
      title: lang === "ar" ? "فريق الإدارة" : "CS Lords Team",
      desc: lang === "ar" ? "تعرف على المالك وأدمنز كل فرقة وتواصل معهم" : "Meet the Owner & Level Admins and chat directly",
    },
    {
      href: "/planner",
      icon: "📅",
      title: lang === "ar" ? "مخطط المذاكرة" : "Study Planner",
      desc: lang === "ar" ? "نظم محاضراتك ومهامك ومواعيد الامتحانات" : "Organize lectures, assignments & exam prep",
    },
    {
      href: "/whatsapp",
      icon: "💬",
      title: lang === "ar" ? "جروبات الواتساب" : "WhatsApp Groups",
      desc: lang === "ar" ? "انضم لجروب دفعتك على واتساب" : "Join your academic year WhatsApp group",
    },
  ];

  return (
    <div className="flex flex-col gap-10 py-2">
      {/* Hero Section */}
      <section className="glass-panel relative overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-14">
        <div className="mx-auto max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#1E6EFF]/30 bg-[#1E6EFF]/10 px-3 py-1 text-xs font-semibold text-[#3985FF]">
            CS Lords Academic Portal
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {lang === "ar" ? "كل اللي تحتاجه لرحلتك الدراسية في مكان واحد." : "Your Academic Journey Starts Here."}
          </h1>
          <p className="mt-3 text-sm text-zinc-400 sm:text-base">
            {lang === "ar"
              ? "ذاكر بذكاء، تدرب على الامتحانات، وتابع ملفاتك الدراسية بسهولة مع CS Lords."
              : "Study smarter, practice better, and stay ahead with CS Lords."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#years"
              className="rounded-xl bg-[#1E6EFF] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3985FF]"
            >
              {lang === "ar" ? "تصفح المواد الدراسية" : "Explore Materials"}
            </a>
            <Link
              href="/gpa"
              className="glass-card glass-hover px-6 py-2.5 text-sm font-semibold text-white"
            >
              {lang === "ar" ? "احسب الـ GPA" : "Calculate GPA"}
            </Link>
          </div>
        </div>
      </section>

      {/* Academic Years */}
      <section id="years">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white sm:text-xl">{t(lang).chooseYear}</h2>
          <span className="text-xs text-zinc-400">{years.length} {lang === "ar" ? "سنوات" : "years"}</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {years.map((y) => {
            const yearSubjects = subjects.filter((s) => (s.year || "year-1") === y.slug);
            return (
              <Link
                key={y.slug}
                href={`/y/${y.slug}`}
                className="glass-card glass-hover flex items-center justify-between p-6"
              >
                <div>
                  <div className="text-xl font-bold text-white">{lang === "ar" && y.nameAr ? y.nameAr : y.name}</div>
                  <div className="mt-1 text-xs text-zinc-400">
                    {yearSubjects.length} {t(lang).subjects}
                  </div>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1E6EFF]/15 text-2xl">
                  🎓
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Quick Access Tools */}
      <section>
        <h2 className="mb-4 text-lg font-bold text-white sm:text-xl">
          {lang === "ar" ? "أدوات سريعة" : "Quick Access"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickTools.map((tool) => (
            <Link key={tool.href} href={tool.href} className="glass-card glass-hover flex flex-col gap-2 p-5">
              <span className="text-2xl">{tool.icon}</span>
              <div className="font-bold text-white">{tool.title}</div>
              <p className="text-xs leading-relaxed text-zinc-400">{tool.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
