"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import CopyLinkButton from "./CopyLinkButton";
import type { Lang } from "@/lib/i18n";

type TabKey = "all" | "axis1" | "axis2" | "axis3" | "axis4" | "cheatsheet";

const STORAGE_REV = "ns_guide_reviewed";

const ALL_SECTION_IDS = [
  "a1-1", "a1-2", "a1-3", "a1-4",
  "a2-1", "a2-2", "a2-3", "a2-4", "a2-5", "a2-6",
  "a3-1", "a3-2", "a3-3",
  "a4-1", "a4-2", "a4-3", "a4-4",
] as const;

const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "الكل (المنهج كاملاً)" },
  { key: "axis1", label: "المحور 1: مفهوم الدولة" },
  { key: "axis2", label: "المحور 2: الأمن القومي" },
  { key: "axis3", label: "المحور 3: الأمن المائي" },
  { key: "axis4", label: "المحور 4: التحديات وحروب الجيل 5" },
  { key: "cheatsheet", label: "⚡ بنك الأرقام واختبار سريع" },
];

const QUICK_NUMBERS: { value: string; label: string; tone: "blue" | "sky" | "rose" | "amber" }[] = [
  { value: "1648", label: "معاهدة وستفاليا (سيادة الدول)", tone: "amber" },
  { value: "1943", label: "تعريف والتر ليبمان للأمن القومي", tone: "amber" },
  { value: "43 دولة", label: "تتبع الحكم الملكي عالمياً", tone: "blue" },
  { value: "1787 / 1958", label: "رئاسي أمريكا / مختلط فرنسا", tone: "blue" },
  { value: "14 / 13 عضواً", label: "الدفاع الوطني / الأمن القومي", tone: "blue" },
  { value: "12 / 3 أشهر", label: "نصاب الدفاع الوطني / دورية الانعقاد", tone: "blue" },
  { value: "6835 كم", label: "طول نهر النيل (11 دولة)", tone: "sky" },
  { value: "1660 / 84", label: "أمطار الحوض / الإيراد عند أسوان", tone: "sky" },
  { value: "85% / 15%", label: "إثيوبيا (83%) / استوائية (أوغندا 36%)", tone: "sky" },
  { value: "55.5 / 18.5", label: "حصة مصر / السودان (اتفاقية 1959)", tone: "sky" },
  { value: "18 مليار م³", label: "مشروعات استقطاب فواقد جنوب السودان", tone: "sky" },
  { value: "74 مليار / 4.8$", label: "سد النهضة: تخزين / تكلفة (6000 ميجاوات)", tone: "sky" },
  { value: "114 / 59.25", label: "احتياجات / موارد (21 فجوة + 34 افتراضية)", tone: "sky" },
  { value: "600 ← 400 م³", label: "نصيب الفرد حالياً / بحلول 2050", tone: "sky" },
  { value: "5% / 95%", label: "الإنترنت السطحي / العميق والمظلم", tone: "rose" },
  { value: "74 دولة", label: "تأثرت بعطل مايكروسوفت 13/11/2026", tone: "rose" },
  { value: "120 مقعداً", label: "عدد مقاعد الكنيست الإسرائيلي", tone: "rose" },
  { value: "16.2% / 19.4%", label: "شائعات 2024 / الاقتصاد والصحة", tone: "rose" },
];

const FLASHCARDS: { tag: string; q: string; a: string; tone: "rose" | "emerald" | "sky" | "amber" }[] = [
  {
    tag: "معادلة أمن قومي",
    q: "عدم توفير الاحتياجات + عدم كفالة الحريات = ؟",
    a: "استقرار ظاهري ينهار في أي لحظة.",
    tone: "rose",
  },
  {
    tag: "أنظمة الحكم",
    q: "ما الدولة الوحيدة في الديمقراطيات الغربية التي تتبع النظام المجلسي؟",
    a: "سويسرا.",
    tone: "emerald",
  },
  {
    tag: "دستور 2014 (مادة 203)",
    q: "كم عدد أعضاء مجلس الدفاع الوطني؟ وما نصاب انعقاده؟",
    a: "14 عضواً، ولا يصح الاجتماع إلا بحضور 12 عضواً على الأقل.",
    tone: "emerald",
  },
  {
    tag: "الأمن المائي",
    q: "كم نسبة ما يصل إلى أسوان من إجمالي الأمطار الساقطة على حوض النيل؟",
    a: "5% فقط (84 مليار م³ من أصل 1660 مليار م³)، والباقي 95% فواقد.",
    tone: "sky",
  },
  {
    tag: "معادلة أمن قومي",
    q: "توفير الاحتياجات + عدم كفالة الحريات = ؟",
    a: "عدم استقرار يطالب بالحريات.",
    tone: "amber",
  },
  {
    tag: "الشائعات 2024",
    q: "ما أكثر قطاعين استهدافاً بالشائعات في مصر عام 2024 وبأي نسبة؟",
    a: "الاقتصاد والصحة بنسبة 19.4% لكل منهما.",
    tone: "rose",
  },
];

const TONE_CLASS: Record<string, string> = {
  blue: "text-[#3985FF]",
  sky: "text-sky-400",
  rose: "text-rose-400",
  amber: "text-amber-300",
  emerald: "text-emerald-400",
};

function normAr(s: string) {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

function SectionCard({
  id,
  title,
  searchText,
  query,
  open,
  reviewed,
  onToggleOpen,
  onToggleReviewed,
  highlightBorder,
  children,
}: {
  id: string;
  title: string;
  searchText: string;
  query: string;
  open: boolean;
  reviewed: boolean;
  onToggleOpen: (id: string) => void;
  onToggleReviewed: (id: string) => void;
  highlightBorder?: boolean;
  children: ReactNode;
}) {
  const q = normAr(query.trim());
  const visible = !q || normAr(`${title} ${searchText}`).includes(q);
  if (!visible) return null;

  const isExpanded = Boolean(q) || open;

  return (
    <article
      className={`glass-panel overflow-hidden transition ${
        highlightBorder ? "border-[#1E6EFF]/45" : "border-white/10"
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onToggleOpen(id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleOpen(id);
          }
        }}
        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#090D14]/80 p-4 transition hover:bg-white/[0.04]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`text-xs font-bold text-[#3985FF] transition-transform ${
              isExpanded ? "rotate-0" : "rotate-90"
            }`}
          >
            ▼
          </span>
          <h3 className="text-sm font-extrabold text-white sm:text-base">{title}</h3>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleReviewed(id);
          }}
          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
            reviewed
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
              : "border-white/15 bg-white/5 text-zinc-300 hover:border-emerald-400/40 hover:bg-emerald-500/10"
          }`}
        >
          {reviewed ? "تمت المراجعة ✓" : "تحديد كمُراجع ✓"}
        </button>
      </div>
      {isExpanded && <div className="space-y-4 p-4 text-sm leading-relaxed text-zinc-200 sm:p-5">{children}</div>}
    </article>
  );
}

/**
 * Interactive SNS Study Guide styled in CS Lords dark glassmorphism theme.
 */
export default function SnsStudyGuide({ lang }: { lang: Lang }) {
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(ALL_SECTION_IDS.map((id) => [id, true]))
  );
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_REV) || "[]");
      if (Array.isArray(saved)) setReviewedIds(saved.filter((x) => typeof x === "string"));
    } catch {
      // ignore storage errors
    }
  }, []);

  function saveReviewed(next: string[]) {
    setReviewedIds(next);
    try {
      localStorage.setItem(STORAGE_REV, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function toggleReviewed(id: string) {
    if (reviewedIds.includes(id)) {
      saveReviewed(reviewedIds.filter((x) => x !== id));
    } else {
      saveReviewed([...reviewedIds, id]);
    }
  }

  function toggleOpen(id: string) {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function setAllOpen(state: boolean) {
    setOpenIds(Object.fromEntries(ALL_SECTION_IDS.map((id) => [id, state])));
  }

  const reviewedCount = reviewedIds.length;
  const totalCount = ALL_SECTION_IDS.length;
  const progressPct = Math.round((reviewedCount / totalCount) * 100);

  const effectiveTab = query.trim() ? "all" : activeTab;

  const showSection = (tab: TabKey) => effectiveTab === "all" || effectiveTab === tab;

  const matchingQuickNumbers = useMemo(() => {
    const q = normAr(query.trim());
    if (!q) return QUICK_NUMBERS;
    return QUICK_NUMBERS.filter((item) => normAr(`${item.value} ${item.label}`).includes(q));
  }, [query]);

  const matchingFlashcards = useMemo(() => {
    const q = normAr(query.trim());
    if (!q) return FLASHCARDS;
    return FLASHCARDS.filter((item) => normAr(`${item.tag} ${item.q} ${item.a}`).includes(q));
  }, [query]);

  return (
    <div dir="rtl" className="flex flex-col gap-6">
      {/* Header Banner */}
      <section className="glass-panel relative overflow-hidden p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#1E6EFF]/35 bg-[#1E6EFF]/15 px-3 py-1 text-xs font-bold text-[#3985FF]">
              📖 كراسة المفاهيم والمراجعة الشاملة — SNS
            </div>
            <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
              الأمن القومي ومفهوم الدولة والأمن المائي
            </h1>
            <p className="mt-1.5 text-xs text-zinc-400 sm:text-sm">
              جامعة الأهرام الكندية / كلية الدفاع الوطني — ملخص شامل للمحاور الأربعة مع بحث فوري وبطاقات اختبار ذاتي.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Link
              href="/exams/sns-year1"
              className="rounded-xl bg-[#1E6EFF] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#3985FF]"
            >
              📝 حل نماذج الامتحانات (90 سؤال)
            </Link>
            <CopyLinkButton path="/s/sns/guide" lang={lang} />
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              🖨️ طباعة
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5 rounded-xl border border-white/10 bg-[#05070B]/70 p-3.5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-[220px] flex-1 items-center gap-3">
              <span className="whitespace-nowrap text-xs font-bold text-[#3985FF]">تقدم المراجعة:</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#1E6EFF] to-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="whitespace-nowrap text-xs font-bold text-white">
                {progressPct}% ({reviewedCount} / {totalCount})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAllOpen(true)}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                فتح الكل
              </button>
              <button
                type="button"
                onClick={() => setAllOpen(false)}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-white/10"
              >
                طي الكل
              </button>
              {reviewedCount > 0 && (
                <button
                  type="button"
                  onClick={() => saveReviewed([])}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                >
                  تصفير التقدم
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Search & Axis Tabs */}
      <section className="flex flex-col gap-3 print:hidden">
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث فوراً في المنهج (مثال: وستفاليا، 55.5، 203، سويسرا، الجيل الخامس، الأوكتاجون، ليبمان)..."
            className="glass-panel w-full py-3.5 pe-20 ps-11 text-sm text-white placeholder:text-zinc-500 focus:border-[#1E6EFF] focus:outline-none"
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base text-zinc-400">
            🔍
          </span>
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-zinc-200 hover:bg-white/20"
            >
              مسح
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const active = activeTab === tab.key && !query.trim();
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveTab(tab.key);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[#1E6EFF] text-white shadow-[0_0_16px_rgba(30,110,255,0.4)]"
                    : "glass-card text-zinc-300 hover:border-[#1E6EFF]/40 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* ==================== المحور الأول ==================== */}
      {showSection("axis1") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#3985FF]">المحور الأول</span>
              <h2 className="text-xl font-black text-white sm:text-2xl">مفهوم الدولة وأنظمة الحكم</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-300">
              لواء أح د. مهندس / جمال عبد الرازق
            </span>
          </div>

          <SectionCard
            id="a1-1"
            title="1. تعريف الدولة ومعاهدة وستفاليا (1648)"
            searchText="تعريف الدولة كيان سياسي منظم شعباً إقليم جغرافي سلطة مركزية السيادة معاهدة وستفاليا 1648 حرب الثلاثين عاماً 1618 حرب الثمانين عاماً 1568 إسبانيا هولندا سيادة الدول النظام الدولي الحديث"
            query={query}
            open={openIds["a1-1"]}
            reviewed={reviewedIds.includes("a1-1")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="rounded-xl border-r-4 border-[#1E6EFF] bg-[#1E6EFF]/10 p-3.5">
              <strong>تعريف الدولة:</strong> هي كيان سياسي منظم يضم شعباً يقيم على إقليم جغرافي محدد ويخضع لسلطة مركزية تتمتع بالسيادة، ويكون معترفاً بها دولياً.
            </div>
            <div className="rounded-xl border-r-4 border-amber-400 bg-amber-500/10 p-3.5">
              <strong>معاهدة وستفاليا (1648):</strong> أنهت <strong>حرب الثلاثين عاماً (1618–1648)</strong> في الإمبراطورية الرومانية المقدسة، و<strong>حرب الثمانين عاماً (1568–1648)</strong> بين إسبانيا وهولندا؛ وضعت حداً للحروب الدينية الكبرى في أوروبا وأسست لمفهوم <strong>سيادة الدول والنظام الدولي الحديث</strong>.
            </div>
          </SectionCard>

          <SectionCard
            id="a1-2"
            title="2. أركان ومكونات الدولة الأساسية وعناصر الإقليم"
            searchText="الشعب الحكومة السلطة التشريعية التنفيذية القضائية السيادة الاعتراف الدولي الإقليم نطاق السيادة أصل الاختصاص الاستقلال الإقليم الأرضي المائي الجوي"
            query={query}
            open={openIds["a1-2"]}
            reviewed={reviewedIds.includes("a1-2")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">1) الشعب</h4>
                <p className="text-sm text-zinc-300">مجموعة الأفراد المقيمين بشكل دائم في الدولة والخاضعين لقوانينها ورابطة المواطنة، بغض النظر عن الاختلافات العرقية أو الدينية أو اللغوية.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">2) الحكومة (السلطة)</h4>
                <p className="text-sm text-zinc-300">السلطة السياسية المنظمة التي تدير شؤون الدولة وتسن القوانين وتنفذها، وتشمل: <strong>التشريعية، التنفيذية، والقضائية</strong>.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">3) السيادة والاعتراف الدولي</h4>
                <p className="text-sm text-zinc-300">السلطة العليا والمستقلة داخلياً وخارجياً دون خضوع لدولة أخرى. ويُضاف <strong>الاعتراف الدولي</strong> كعنصر مكمل للنظام السياسي والشعب والإقليم.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">4) الإقليم (الأهمية القانونية والسياسية)</h4>
                <p className="text-sm text-zinc-300">الرقعة الجغرافية التي تمارس عليها الدولة سيادتها منفردة. أهميته: <strong>نطاق السيادة</strong>، <strong>أصل الاختصاص</strong>، و<strong>الاستقلال</strong> (منع التدخل الأجنبي).</p>
              </div>
            </div>
            <div className="rounded-xl border border-[#1E6EFF]/25 bg-[#1E6EFF]/10 p-3.5">
              <h4 className="mb-2 font-bold text-white">عناصر إقليم الدولة الثلاثة:</h4>
              <ul className="list-disc space-y-1 pr-5 text-sm text-zinc-200">
                <li><strong>الإقليم الأرضي:</strong> الجزء البري المحدد بالحدود السياسية، ويشمل التربة وباطن الأرض والجبال والأنهار والبحيرات الداخلية.</li>
                <li><strong>الإقليم المائي:</strong> المياه الداخلية والمياه الإقليمية الملاصقة للساحل وما تحويه من قاع وثروات.</li>
                <li><strong>الإقليم الجوي:</strong> طبقة الهواء الفضائية التي تعلو الإقليمين الأرضي والمائي حتى حدود الفضاء الخارجي.</li>
              </ul>
            </div>
          </SectionCard>

          <SectionCard
            id="a1-3"
            title="3. تصنيفات الدول (حسب التطور وحسب السيادة)"
            searchText="دول متقدمة نامية هشة فاشلة كاملة السيادة ناقصة السيادة المساواة فلسطين لبنان العراق 2003 كوسوفو صربيا"
            query={query}
            open={openIds["a1-3"]}
            reviewed={reviewedIds.includes("a1-3")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#05070B]/60 p-4">
                <h4 className="font-extrabold text-[#3985FF]">أولاً: حسب التطور والاستقرار</h4>
                <ul className="list-disc space-y-1.5 pr-5 text-zinc-300">
                  <li><strong>دول متقدمة:</strong> ذات سيادة، جودة حياة عالية، اقتصاد متطور، بنية تحتية تكنولوجية، تعليم ورعاية صحية عالية، ناتج قومي ودخل فرد عالٍ، واستقرار سياسي.</li>
                  <li><strong>دول نامية:</strong> ما زالت في طريقها للنمو الاقتصادي والاجتماعي (في طور التحسن والتطور).</li>
                  <li><strong>دول هشة (فاشلة):</strong> فقدت القدرة على أداء وظائفها الأساسية (الأمن، الخدمات العامة، السيطرة على أراضيها)، ضعف الحوكمة، تفشي العنف، والاعتماد الكامل على المساعدات الخارجية.</li>
                </ul>
              </div>
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#05070B]/60 p-4">
                <h4 className="font-extrabold text-[#3985FF]">ثانياً: حسب درجة السيادة</h4>
                <ul className="list-disc space-y-1.5 pr-5 text-zinc-300">
                  <li><strong>دول كاملة السيادة:</strong> تباشر شؤونها الداخلية والخارجية باستقلال تام دون هيمنة خارجية، وتنظم علاقاتها الخارجية وفق <strong>مبدأ المساواة</strong>.</li>
                  <li><strong>دول ناقصة السيادة:</strong> تخضع في سيادتها الداخلية أو الخارجية أو كليهما لإشراف أو مشاركة دولة أجنبية أو منظمة دولية.</li>
                  <li><strong>أمثلة على دول ناقصة السيادة:</strong> <strong>فلسطين، لبنان، العراق (مرحلة ما بعد 2003)، وكوسوفو</strong> (أعلنت استقلالها عن صربيا ولم تعترف بها بعض الدول الكبرى).</li>
                </ul>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="a1-4"
            title="4. مقارنة شاملة لأنظمة الحكم في العالم (ونظام الحكم في مصر)"
            searchText="43 دولة الملكية المطلقة السعودية الفاتيكان عمان بروناي البرلمانية يسود ولا يحكم بريطانيا إسبانيا هولندا الدنمارك السويد الدستورية المغرب البحرين الكويت الأردن الحزب الواحد موسوليني ستالين هتلر الجمهوري الرئاسي أمريكا 1787 البرلماني ألمانيا النرويج اليابان الهند كندا إسرائيل شبه الرئاسي المختلط مصر فرنسا 1958 أيرلندا النمسا فنلندا النظام المجلسي سويسرا"
            query={query}
            open={openIds["a1-4"]}
            reviewed={reviewedIds.includes("a1-4")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <p className="text-zinc-300">
              معلومة هامة: تتبع نحو <strong className="text-white">43 دولة</strong> حول العالم نظام الحكم الملكي بأنواعه الثلاثة.
            </p>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#1E6EFF]/20 text-white">
                  <tr>
                    <th className="w-1/5 p-3 font-bold">نظام الحكم</th>
                    <th className="w-1/2 p-3 font-bold">الخصائص والعلاقة بين السلطات</th>
                    <th className="w-3/10 p-3 font-bold">أبرز الأمثلة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">الملكية المطلقة</td>
                    <td className="p-3">الملك يحكم بسلطة مطلقة وراثية على جميع مؤسسات الدولة بلا مساءلة أو تقييد.</td>
                    <td className="p-3">السعودية، الفاتيكان، سلطنة عُمان، بروناي.</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">الملكية البرلمانية</td>
                    <td className="p-3">الملك <strong>يسود ولا يحكم</strong> (دور رمزي وضامن للدستور)، والحكومة منبثقة من البرلمان ومسؤولة أمامه.</td>
                    <td className="p-3">بريطانيا، إسبانيا، هولندا، الدنمارك، السويد.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">الملكية الدستورية</td>
                    <td className="p-3">الملك يحكم بصلاحيات تقديرية أوسع ولكن بحدود يضعها الدستور، وتستند إلى <strong>الشرعية التاريخية</strong>.</td>
                    <td className="p-3">المغرب، البحرين، الكويت، الأردن.</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">نظام الحزب الواحد</td>
                    <td className="p-3">مرتبط بالحكم الشمولي (لا معارضة ولا ديمقراطية)، تجرى انتخابات منتظمة دون فرصة لفوز حزب آخر.</td>
                    <td className="p-3">تاريخياً بين الحربين: موسوليني (إيطاليا)، ستالين (الاتحاد السوفيتي)، هتلر (ألمانيا).</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">الجمهوري الرئاسي</td>
                    <td className="p-3">فصل صارم بين السلطات؛ الرئيس يقود السلطة التنفيذية، ولا يملك البرلمان إسقاط الحكومة ولا تملك حله.</td>
                    <td className="p-3">الولايات المتحدة الأمريكية (منذ <strong>1787</strong>).</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">الجمهوري البرلماني</td>
                    <td className="p-3">فصل مرن وتعاون؛ الرئيس يسود ولا يحكم (شرفي)، ورئيس الوزراء يحكم وحكومته مسؤولة أمام البرلمان ولها حق حله.</td>
                    <td className="p-3">ألمانيا، النرويج، اليابان، الهند، كندا، إسرائيل.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">شبه الرئاسي (المختلط)</td>
                    <td className="p-3">يجمع بين الرئاسي والبرلماني؛ رئيس منتخب مباشرة بصلاحيات واسعة، وحكومة تنبثق من البرلمان ومسؤولة أمامه وأمام الرئيس.</td>
                    <td className="p-3"><strong>مصر</strong>، فرنسا (منذ دستور <strong>1958</strong>)، أيرلندا، النمسا، فنلندا.</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">النظام المجلسي</td>
                    <td className="p-3">السلطة التنفيذية لجنة تابعة وخاضعة للسلطة التشريعية ولا حق لها في حل البرلمان أو تأجيل اجتماعاته.</td>
                    <td className="p-3"><strong>سويسرا</strong> (الوحيدة في الديمقراطيات الغربية).</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border-r-4 border-emerald-400 bg-emerald-500/10 p-3.5 text-sm">
              <strong>نظام الحكم في مصر (شبه رئاسي):</strong> <strong>رئيس الجمهورية</strong> يمتلك صلاحيات تنفيذية وهو القائد الأعلى للقوات المسلحة ويعيّن رئيس الوزراء؛ <strong>رئيس مجلس الوزراء</strong> يدير شؤون الحكومة ومسؤول أمام البرلمان؛ <strong>البرلمان</strong> له دور رقابي وتشريعي ويمكنه سحب الثقة من الحكومة.
            </div>
          </SectionCard>
        </section>
      )}

      {/* ==================== المحور الثاني ==================== */}
      {showSection("axis2") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#3985FF]">المحور الثاني</span>
              <h2 className="text-xl font-black text-white sm:text-2xl">الأمن القومي: الركائز، المحددات، الدوائر، والمجالس</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-300">
              عميد د. هيثم الطواجني + لواء د. جمال + لواء د. حسام
            </span>
          </div>

          <SectionCard
            id="a2-1"
            title="1. نشأة وتعريف الأمن القومي ومراحل تطوره (4 مراحل)"
            searchText="القرن 16 والتر ليبمان ليمان 1943 حماية قيمها الداخلية التعريف الشامل مراحل تطور ما قبل الحرب العالمية الثانية بعد الحرب الذرية الثمانينيات الاعتماد المتبادل بعد الحرب الباردة متعدد الأبعاد"
            query={query}
            open={openIds["a2-1"]}
            reviewed={reviewedIds.includes("a2-1")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <ul className="list-disc space-y-1.5 pr-5">
              <li>ظهر المصطلح في <strong>القرن الـ16</strong> مع نشأة الدول القومية في أوروبا.</li>
              <li>أول من وضع تعريفاً: العالم الأمريكي <strong>والتر ليبمان (والتر ليمان) عام 1943</strong>: «قدرة الدولة على حماية قيمها الداخلية من التهديدات الخارجية...».</li>
              <li><strong>التعريف الشامل الحديث:</strong> القدرة على توفير أكبر قدر من الحماية والاستقرار لتحقيق التنمية الشاملة في كافة المجالات (السياسية، الاقتصادية، الاجتماعية، الأيديولوجية، العسكرية، البيئية، المعلوماتية/التكنولوجية) ضد كافة التهديدات الداخلية والخارجية الإقليمية والعالمية لتحقيق الأهداف القومية.</li>
            </ul>
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3">
                <div className="font-extrabold text-[#3985FF]">المرحلة الأولى</div>
                <div className="font-bold text-white">ما قبل الحرب العالمية الثانية</div>
                <p className="mt-1 text-xs text-zinc-400">تركيز عسكري تقليدي فقط.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3">
                <div className="font-extrabold text-[#3985FF]">المرحلة الثانية</div>
                <div className="font-bold text-white">بعد الحرب العالمية الثانية</div>
                <p className="mt-1 text-xs text-zinc-400">توسع المفهوم لظهور أسلحة جديدة كالقنابل الذرية والاستعداد العسكري المستمر.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3">
                <div className="font-extrabold text-[#3985FF]">المرحلة الثالثة</div>
                <div className="font-bold text-white">فترة الثمانينيات</div>
                <p className="mt-1 text-xs text-zinc-400">إعادة النظر وظهور مقاربات الاعتماد المتبادل والسياسة الاقتصادية الدولية.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3">
                <div className="font-extrabold text-[#3985FF]">المرحلة الرابعة</div>
                <div className="font-bold text-white">ما بعد الحرب الباردة</div>
                <p className="mt-1 text-xs text-zinc-400">مفهوم متعدد الأبعاد وشامل (عسكري، سياسي، اقتصادي، اجتماعي، بيئي).</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="a2-2"
            title="2. خصائص الأمن القومي والعوامل المؤثرة عليه"
            searchText="غير مطلق سبتمبر 2001 نسبي ديناميكي مصالح دائمة التكامل المرونة الشمول مركب التنوع الثبات التاريخي إسرائيل الدول الإسكندنافية الجغرافي المساحة الصغيرة استراتيجية هجومية الأكراد العراق جنوب السودان إقليم الباسك إسبانيا"
            query={query}
            open={openIds["a2-2"]}
            reviewed={reviewedIds.includes("a2-2")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#05070B]/60 p-4">
                <h4 className="font-extrabold text-[#3985FF]">خصائص الأمن القومي</h4>
                <ul className="list-disc space-y-1.5 pr-5 text-zinc-300">
                  <li><strong>غير مطلق:</strong> لا توجد دولة تحقق أمناً 100% (مثال: تدمير برجي التجارة العالمية بأمريكا سبتمبر 2001).</li>
                  <li><strong>نسبي:</strong> يختلف من دولة لأخرى حسب المصالح (القواعد العسكرية الأجنبية قد تكون أمناً لدولة وتهديداً لأخرى).</li>
                  <li><strong>ديناميكي (متفاعل):</strong> لا توجد صداقات دائمة ولا عداءات دائمة بل <strong>مصالح دائمة</strong>.</li>
                  <li><strong>خصائص إضافية:</strong> <strong>التكامل</strong> (لا يتجزأ)، <strong>المرونة</strong>، <strong>الشمول</strong>، <strong>مركب</strong> (داخلي وخارجي/نظري وعملي)، <strong>التنوع</strong>، و<strong>الثبات</strong> (ثوابت وقيم جوهرية لا تُمس).</li>
                </ul>
              </div>
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#05070B]/60 p-4">
                <h4 className="font-extrabold text-[#3985FF]">العوامل المؤثرة على مفهوم الأمن القومي</h4>
                <ul className="list-disc space-y-1.5 pr-5 text-zinc-300">
                  <li><strong>التاريخي:</strong> الدول الناشئة بالسلاح دائمة العداء مع جيرانها (<strong>إسرائيل</strong>)؛ الدول التي عانت من الاحتلال حساسة تجاه القوى الأجنبية؛ الدول التي لم تتعرض لغزوات حساسيتها أقل (<strong>الدول الإسكندنافية</strong>).</li>
                  <li><strong>الجغرافي:</strong> الدول البحرية أعمق علاقات من الدول الحبيسة، وكثرة الجيران تعقد الترتيبات الأمنية.</li>
                  <li><strong>المساحة والموارد والسكان:</strong> المساحة الصغيرة تتبنى <strong>استراتيجية هجومية</strong>؛ المساحة الكبيرة قليلة السكان غنية الموارد <strong>مطمع للآخرين</strong>؛ الكبيرة كثيفة السكان قليلة الموارد <strong>طاردة للسكان</strong>.</li>
                  <li><strong>الاختلاف الحضاري والتباين المعرفي:</strong> عدم التجانس العرقي/اللغوي/الديني يهدد الأمن (أمثلة: <strong>الأكراد في العراق، جنوب السودان، إقليم الباسك في إسبانيا</strong>).</li>
                </ul>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="a2-3"
            title="3. معادلات الأمن القومي الأربعة (هام جداً في الامتحان)"
            searchText="توفير الاحتياجات كفالة حريات تحقيق استقرار حقيقي عدم استقرار يطالب بالحريات عدم استقرار يطالب بالاحتياجات استقرار ظاهري ينهار في أي لحظة"
            query={query}
            open={openIds["a2-3"]}
            reviewed={reviewedIds.includes("a2-3")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
            highlightBorder
          >
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#1E6EFF]/20 text-white">
                  <tr>
                    <th className="p-3 font-bold">#</th>
                    <th className="p-3 font-bold">المعادلة (الاحتياجات + الحريات)</th>
                    <th className="p-3 font-bold">النتيجة على الاستقرار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr className="bg-emerald-500/[0.08]">
                    <td className="p-3 font-bold">1</td>
                    <td className="p-3 font-semibold">توفير الاحتياجات + كفالة حريات</td>
                    <td className="p-3 font-extrabold text-emerald-300">تحقيق استقرار حقيقي</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">2</td>
                    <td className="p-3 font-semibold">توفير الاحتياجات + عدم كفالة حريات</td>
                    <td className="p-3 font-extrabold text-amber-300">عدم استقرار يطالب بالحريات</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">3</td>
                    <td className="p-3 font-semibold">عدم توفير الاحتياجات + كفالة حريات</td>
                    <td className="p-3 font-extrabold text-orange-300">عدم استقرار يطالب بالاحتياجات</td>
                  </tr>
                  <tr className="bg-rose-500/[0.08]">
                    <td className="p-3 font-bold">4</td>
                    <td className="p-3 font-semibold">عدم توفير الاحتياجات + عدم كفالة حريات</td>
                    <td className="p-3 font-extrabold text-rose-300">استقرار ظاهري ينهار في أي لحظة</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard
            id="a2-4"
            title="4. دوائر ونطاقات الأمن القومي المصري (6 نطاقات)"
            searchText="الدائرة الداخلية الأخطر الإرهاب الفتنة الطائفية المخدرات المباشر الحدود الآمنة فلسطين ليبيا السودان الإقليمي حوض النيل حزام الأمن تركيا إيران إثيوبيا العالمي قوى كبرى فرنسا ألمانيا المملكة المتحدة روسيا الصين اليابان الهند الولايات المتحدة"
            query={query}
            open={openIds["a2-4"]}
            reviewed={reviewedIds.includes("a2-4")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3.5">
                <h4 className="mb-1 font-extrabold text-rose-300">1) الدائرة الداخلية (الأخطر والأهم)</h4>
                <p className="text-xs text-zinc-200 sm:text-sm">أراضي الدولة والقوة البشرية. أبرز تهديداتها: الإرهاب، الفتنة الطائفية، المخدرات، تهريب الأسلحة، الاعتصام وقطع الطرق، انشقاق الكتل السياسية، المطالب الفئوية غير المسؤولة.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-extrabold text-[#3985FF]">2) نطاق الأمن المباشر (الحدود الآمنة)</h4>
                <p className="text-xs text-zinc-300 sm:text-sm">دول الحدود المشتركة: <strong>فلسطين، ليبيا، السودان</strong> (وقد تدخل قبرص، السعودية، الأردن).</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-extrabold text-[#3985FF]">3) نطاق الأمن الإقليمي</h4>
                <p className="text-xs text-zinc-300 sm:text-sm">باقي الدول العربية ودول حوض النيل. (الأبعاد الخارجية لمصر: عربي، إسلامي، أفريقي، نيلي، متوسطي، ومسيحي).</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-extrabold text-[#3985FF]">4) حزام الأمن للنطاق الإقليمي</h4>
                <p className="text-xs text-zinc-300 sm:text-sm">دول لها حدود مع النطاق الإقليمي وتؤثر فيه: <strong>تركيا، إيران، إثيوبيا</strong>، وعدد من الدول الأفريقية.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-extrabold text-[#3985FF]">5) نطاق الأمن العالمي (قوى كبرى)</h4>
                <p className="text-xs text-zinc-300 sm:text-sm">أوروبا: <strong>فرنسا، ألمانيا، المملكة المتحدة، روسيا الاتحادية</strong>. آسيا: <strong>الصين، اليابان، الهند</strong> (مصادر سلاح وتكنولوجيا وتوازن).</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-extrabold text-[#3985FF]">6) نطاق الأمن العالمي (دول عظمى)</h4>
                <p className="text-xs text-zinc-300 sm:text-sm"><strong>الولايات المتحدة الأمريكية</strong> (دعم العلاقات مع الحفاظ على حرية الإرادة وتجنب التحالفات).</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="a2-5"
            title="5. الركائز (الأوكتاجون)، المجالات الثمانية، المحددات، والوسائل"
            searchText="الأوكتاجون المثمن 8 مبان الرابع عالميا ميار عثمان المجالات الثمانية العسكري الجيوبوليتيكي المعلوماتي قناة السويس أجهزة الأمن المخابرات العمود الفقري القوات المسلحة الدرع الواقي"
            query={query}
            open={openIds["a2-5"]}
            reviewed={reviewedIds.includes("a2-5")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="rounded-xl border-r-4 border-amber-400 bg-amber-500/10 p-3.5">
              <strong>مركز القيادة الاستراتيجية (الأوكتاجون المصري):</strong> كلمة يونانية تعني <strong>الشكل المثمن الأضلاع</strong>، يتكون من <strong>8 مبانٍ خارجية رئيسية</strong>، يُعد <strong>الرابع عالمياً</strong> والأضخم في الشرق الأوسط وأفريقيا، ويجمع تصميمه بين الحضارة المصرية القديمة والعمارة الإسلامية.
            </div>
            <ul className="list-disc space-y-1.5 pr-5 text-zinc-200">
              <li><strong>الركائز الأساسية:</strong> العسكرية والأمنية، الاقتصادية، السياسية والدبلوماسية، الاجتماعية والثقافية (حماية الهوية؛ تجربة الطفلة <strong>ميار عثمان</strong>)، التكنولوجية والمعلوماتية، البيئية والمائية. (وركائز إضافية: الإدراك والوعي، المشروعات القومية، تنمية قوى الدولة الشاملة، سيناريوهات الأزمات).</li>
              <li><strong>المجالات الثمانية:</strong> السياسي، الاقتصادي (التوازن بين: الإنتاج والاستهلاك، الادخار والاستثمار، الاستيراد والتصدير)، <strong>العسكري (أكثر المجالات فاعلية ولا يُسمح بضعفه أبداً)</strong>، الاجتماعي، الأيديولوجي، البيئي، الجيوبوليتيكي (استغلال الحقائق الجغرافية سياسياً)، والمعلوماتي (Cyberspace).</li>
              <li><strong>المحددات:</strong> <strong>داخلية</strong> (البيئة الداخلية، الموقع الاستراتيجي وقناة السويس، القوة البشرية والوحدة الوطنية، السياسي، العسكري، الثقافي والتاريخي والإرادة المصرية، الاقتصادي) و<strong>خارجية</strong> (البيئة الدولية، العلاقات الدولية، البيئة الإقليمية، النظام الدولي).</li>
              <li><strong>وسائل تحقيق الأمن القومي:</strong> مراكز البحوث العلمية المتخصصة، <strong>أجهزة الأمن والمخابرات (العمود الفقري)</strong>، مجالس الأمن القومي (استشارية/خبير)، و<strong>القوات المسلحة (الدرع الواقي)</strong>.</li>
            </ul>
          </SectionCard>

          <SectionCard
            id="a2-6"
            title="6. مقارنة: مجلس الدفاع الوطني vs مجلس الأمن القومي (دستور 2014 - مادة 203)"
            searchText="مجلس الدفاع الوطني مجلس الأمن القومي دستور 2014 مادة 203 14 عضوا 13 عضوا 3 أشهر انعقاد مستمر 12 عضوا يرجح جانب الرئيس"
            query={query}
            open={openIds["a2-6"]}
            reviewed={reviewedIds.includes("a2-6")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
            highlightBorder
          >
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#1E6EFF]/20 text-white">
                  <tr>
                    <th className="w-1/5 p-3 font-bold">وجه المقارنة</th>
                    <th className="w-2/5 p-3 font-bold">مجلس الدفاع الوطني</th>
                    <th className="w-2/5 p-3 font-bold">مجلس الأمن القومي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">عدد الأعضاء</td>
                    <td className="p-3"><strong>14 عضواً</strong> برئاسة رئيس الجمهورية.</td>
                    <td className="p-3"><strong>13 عضواً</strong> برئاسة رئيس الجمهورية.</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">التشكيل</td>
                    <td className="p-3 text-xs sm:text-sm">رئيس الجمهورية، رئيس الوزراء، رئيس النواب، وزراء (الدفاع، الخارجية، الداخلية، المالية)، رئيس المخابرات العامة، رئيس الأركان، قادة (البحرية، الجوية، الدفاع الجوي)، رئيس هيئة العمليات، مدير المخابرات الحربية.</td>
                    <td className="p-3 text-xs sm:text-sm">رئيس الجمهورية، رئيس الوزراء، رئيس النواب، وزراء (الدفاع، الخارجية، الداخلية، المالية، العدل، الصحة، الاتصالات، التعليم)، رئيس المخابرات العامة، رئيس لجنة الدفاع والأمن القومي بالنواب.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">المهام الرئيسية</td>
                    <td className="p-3">تأمين البلاد، مناقشة موازنة القوات المسلحة (<strong>تُدرج رقماً واحداً</strong>)، إبداء الرأي في قوانين القوات المسلحة.</td>
                    <td className="p-3">إقرار استراتيجيات الأمن، مواجهة الكوارث والأزمات، تحديد مصادر الأخطار داخلياً وخارجياً.</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold text-[#3985FF]">قواعد الانعقاد</td>
                    <td className="p-3">دورياً كل <strong>3 أشهر</strong> أو طارئ عند الضرورة.</td>
                    <td className="p-3">دورياً كل <strong>3 أشهر</strong> بحد أدنى، أو طارئ، وفي حالة الحرب أو الكوارث يكون في <strong>حالة انعقاد مستمر</strong>.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold text-[#3985FF]">النصاب والسرية والتصويت</td>
                    <td className="p-3">النصاب: <strong>12 عضواً على الأقل</strong>. الجلسات سرية. التصويت بأغلبية الحاضرين وعند التساوي <strong>يرجح جانب الرئيس</strong>.</td>
                    <td className="p-3">النصاب: <strong>أغلبية الأعضاء</strong>. المداولات سرية. تصدر القرارات <strong>بالأغلبية</strong>.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </SectionCard>
        </section>
      )}

      {/* ==================== المحور الثالث ==================== */}
      {showSection("axis3") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#3985FF]">المحور الثالث</span>
              <h2 className="text-xl font-black text-white sm:text-2xl">الأمن المائي المصري وحوض النيل وسد النهضة</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-300">
              لواء أح د. سمير بدوي
            </span>
          </div>

          <SectionCard
            id="a3-1"
            title="1. جغرافية ومياه حوض النيل والأحواض الرئيسية"
            searchText="6835 كم 11 دولة 1660 مليار 84 مليار أسوان 5% 95% الهضبة الإثيوبية 590 بحر الغزال 540 الاستوائية 530 الحوض الشرقي 85% 83% الحوض الغربي أوغندا 36% 15%"
            query={query}
            open={openIds["a3-1"]}
            reviewed={reviewedIds.includes("a3-1")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="text-lg font-black text-sky-300">6835 كم</div>
                <div className="text-xs font-semibold text-zinc-300">طول نهر النيل</div>
              </div>
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="text-lg font-black text-sky-300">11 دولة</div>
                <div className="text-xs font-semibold text-zinc-300">2 مصب + 9 منابع</div>
              </div>
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="text-lg font-black text-sky-300">1660 مليار م³</div>
                <div className="text-xs font-semibold text-zinc-300">الأمطار السنوية على الحوض</div>
              </div>
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                <div className="text-lg font-black text-sky-300">84 مليار م³</div>
                <div className="text-xs font-semibold text-zinc-300">الإيراد عند أسوان (5% فقط)</div>
              </div>
            </div>
            <ul className="list-disc space-y-1.5 pr-5">
              <li><strong>توزيع الأمطار (1660 مليار م³):</strong> الهضبة الإثيوبية (590 مليار)، بحر الغزال (540 مليار)، الهضبة الاستوائية (530 مليار). وتضيع <strong>95%</strong> فواقد (بخر، تسرب، مستنقعات).</li>
              <li><strong>الحوض الشرقي (الهضبة الإثيوبية):</strong> يضم إثيوبيا وإريتريا؛ يشارك بـ <strong>85%</strong> من الإيراد (إثيوبيا وحدها <strong>83%</strong>)، والفواقد 13 مليار م³.</li>
              <li><strong>الحوض الغربي (البحيرات الاستوائية):</strong> يضم كينيا، أوغندا، تنزانيا، رواندا، بوروندي، الكونغو الديمقراطية، وجنوب السودان؛ يشارك بـ <strong>15%</strong> من الإيراد (أوغندا <strong>36%</strong>)، والفواقد 114 مليار م³.</li>
            </ul>
          </SectionCard>

          <SectionCard
            id="a3-2"
            title="2. الاتفاقيات التاريخية ومشروعات استقطاب الفواقد بجنوب السودان"
            searchText="اتفاقية 1929 بريطانيا 1959 55.5 18.5 48 14.5 عنتيبي 2010 جنوب السودان 18 مليار جونجلي مشار بحر الغزال فيكتوريا البحر المتوسط"
            query={query}
            open={openIds["a3-2"]}
            reviewed={reviewedIds.includes("a3-2")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <ul className="list-disc space-y-1.5 pr-5">
              <li><strong>اتفاقية 1929 (مصر وبريطانيا نيابة عن دول الهضبة الاستوائية):</strong> تحريم إقامة أي مشروع يؤثر على كمية أو مواعيد المياه دون موافقة مصر، وحق مصر في الرقابة وإجراء البحوث.</li>
              <li><strong>اتفاقية 1959 (مصر والسودان):</strong> الحقوق المكتسبة قبل السد العالي (48 مليار لمصر، 4 للسودان) + صافي فائدة السد (7.5 لمصر، 14.5 للسودان) = الحصة النهائية عند أسوان: <strong>55.5 مليار م³ لمصر</strong> و<strong>18.5 مليار م³ للسودان</strong> (و10 مليار بخر)، مع تقاسم مشروعات زيادة الإيراد وتوحيد الرؤية.</li>
              <li><strong>اتفاقية عنتيبي (مايو 2010):</strong> طرحتها دول المنابع بحضور دول الحوض العشرة آنذاك، وأثارت خلافات حول الحقوق التاريخية.</li>
            </ul>
            <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
              <h4 className="mb-1.5 font-bold text-[#3985FF]">مشروعات استقطاب الفواقد بجنوب السودان (إجمالي 18 مليار م³):</h4>
              <ul className="list-disc space-y-1 pr-5 text-zinc-300">
                <li><strong>قناة جونجلي:</strong> مرحلة أولى (4 مليار م³) + مرحلة ثانية (3 مليار م³ بعد خزان ألبرت).</li>
                <li><strong>قناة مشار:</strong> 4 مليار م³.</li>
                <li><strong>بحر الغزال:</strong> 7 مليار م³.</li>
                <li><strong>مشروع الربط الملاحي بين بحيرة فيكتوريا والبحر المتوسط:</strong> للتبادل التجاري، إنشاء موانئ، وزيادة التدفقات بتهذيب المجرى.</li>
              </ul>
            </div>
          </SectionCard>

          <SectionCard
            id="a3-3"
            title="3. سد النهضة الإثيوبي والميزان المائي المصري والسيناريوهات"
            searchText="سد النهضة 2011 6000 ميجاوات 170 1800 74 مليار ساليني الإيطالية 4.8 مليار دولار الفلاشا الصين 114 مليار 34 مياه افتراضية 61 للزراعة 59.25 21 مليار فجوة مائية 41 مليار 2035 600 400 2050 الندرة المائية تبطين الترع السيناريوهات"
            query={query}
            open={openIds["a3-3"]}
            reviewed={reviewedIds.includes("a3-3")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="rounded-xl border-r-4 border-amber-400 bg-amber-500/10 p-3.5">
              <strong>سد النهضة الإثيوبي (بدأ 2011):</strong> الغرض: توليد الكهرباء (<strong>6000 ميجاوات</strong>) | النوع: خرساني | الارتفاع: <strong>170 م</strong> | الطول: <strong>1800 م</strong> | سعة التخزين: <strong>74 مليار م³</strong> | الشركة المنفذة: <strong>ساليني الإيطالية</strong> | التكلفة (تقدير 2011): <strong>4.8 مليار دولار</strong> (3 مليار إنشاءات + 1.8 مليار توربينات).
              <br />
              <strong>مصادر التمويل:</strong> تمويل ذاتي، تحويلات يهود الفلاشا في إسرائيل، دول وهيئات مانحة، و<strong>الصين (قيمة التوربينات)</strong>.
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#1E6EFF]/20 text-white">
                  <tr>
                    <th className="p-3 font-bold">البند في الميزان المائي المصري</th>
                    <th className="p-3 font-bold">القيمة</th>
                    <th className="p-3 font-bold">التفاصيل والمؤشرات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr>
                    <td className="p-3 font-bold">إجمالي الاحتياجات المائية</td>
                    <td className="p-3 font-extrabold text-[#3985FF]">114 مليار م³</td>
                    <td className="p-3">34 مليار مياه افتراضية مستوردة + 80.25 مليار استخدامات فعلية (منها <strong>61 مليار للزراعة</strong>).</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">إجمالي الموارد التقليدية</td>
                    <td className="p-3 font-extrabold text-[#3985FF]">59.25 مليار م³</td>
                    <td className="p-3">النيل (55.5) + جوفية عميقة (2.1) + أمطار (1.3) + تحلية (0.35).</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">العجز والفجوة المائية</td>
                    <td className="p-3 font-extrabold text-rose-300">55 / 21 مليار م³</td>
                    <td className="p-3">العجز الكلي 55 مليار (يُسَد بـ 34 مليار مياه افتراضية + <strong>21 مليار فجوة مائية</strong> تُعوض بإعادة استخدام الصرف الزراعي 13 مليار والجوفية الضحلة 7.5 مليار؛ متوقع ارتفاعها لـ <strong>41 مليار بحلول 2035</strong>).</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">نصيب الفرد والفجوة الغذائية</td>
                    <td className="p-3 font-extrabold text-[#3985FF]">600 م³ / سنة</td>
                    <td className="p-3">متوقع انخفاضه لأقل من <strong>400 م³ بحلول 2050</strong> | نصيب الفرد من الأرض الزراعية: <strong>0.1 فدان</strong> | الفجوة الغذائية: <strong>10 مليار دولار</strong>.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="space-y-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
              <p><strong>الهدف الاستراتيجي:</strong> التحول من <strong>ثقافة الوفرة المائية إلى ثقافة الندرة المائية</strong>.</p>
              <p><strong>جهود الدولة:</strong> السد العالي وخزان أسوان، مخرات السيول، تبطين الترع، التحول للري الحديث (تنقيط ورش)، استنباط سلالات تتحمل الجفاف والملوحة، معالجة مياه المصارف، تحلية المياه.</p>
              <p><strong>السيناريوهات المستقبلية الـ 3:</strong> <strong>(1) الأول:</strong> استمرار الوضع الحالي دون استقطاب فواقد. <strong>(2) الثاني (المتوازن):</strong> تنمية أعلى + بعض مشروعات استقطاب الفواقد + انخفاض الزيادة السكانية. <strong>(3) الثالث (المتفائل):</strong> تنفيذ كافة مشروعات استقطاب الفواقد + انخفاض السكان + ارتفاع التنمية.</p>
            </div>
          </SectionCard>
        </section>
      )}

      {/* ==================== المحور الرابع ==================== */}
      {showSection("axis4") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#3985FF]">المحور الرابع</span>
              <h2 className="text-xl font-black text-white sm:text-2xl">التحديات والتهديدات المعاصرة وحروب الجيل الخامس</h2>
            </div>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-300">
              لواء د. حسام أنور + لواء د. جمال عبد الرازق
            </span>
          </div>

          <SectionCard
            id="a4-1"
            title="1. التكتلات الدولية، الثورات العربية، وملفات التهديد الرئيسية"
            searchText="بريكس شنغهاي الآسيان مجموعة السبع الناتو الاتحاد الأوروبي الثورات العربية تونس 2010 مصر 2011 السودان الجزائر لبنان سيناء كامب ديفيد 1979 جادي آيزنكوت عقيدة الضاحية الكنيست 120 تيجراي التقسيم الطائفي 5 دويلات النوبة"
            query={query}
            open={openIds["a4-1"]}
            reviewed={reviewedIds.includes("a4-1")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">التنافس الدولي والتكتلات</h4>
                <p><strong>المعسكر الشرقي:</strong> مجموعة بريكس (BRICS)، منظمة شنغهاي، معاهدة الأمن الجماعي، الآسيان (ASEAN).</p>
                <p className="mt-1"><strong>المعسكر الغربي:</strong> مجموعة السبع (G7)، حلف الناتو (NATO)، الاتحاد الأوروبي.</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#05070B]/60 p-3.5">
                <h4 className="mb-1 font-bold text-[#3985FF]">الثورات الشعبية العربية وتداعياتها</h4>
                <p><strong>المرحلة الأولى:</strong> تونس (17/12/2010)، مصر (25/1/2011)، اليمن، ليبيا، سوريا.</p>
                <p><strong>المرحلة الثانية:</strong> السودان (12/2018)، الجزائر (2/2019)، لبنان (10/2019).</p>
                <p className="mt-1 text-xs text-zinc-400">التداعيات: انهيار مؤسسات وتقسيم دول، فوضى وإرهاب، تراجع اقتصادي، هجرة غير شرعية، تدخلات أجنبية.</p>
              </div>
            </div>
            <ul className="list-disc space-y-1.5 pr-5">
              <li><strong>الإرهاب:</strong> رؤية مصر للقضاء عليه تقوم على الردع القانوني والأمني والقضائي والعسكري + <strong>تنمية سيناء</strong> + محاربة الجهل والتطرف.</li>
              <li><strong>الملف الإسرائيلي:</strong> مطامع في سيناء؛ موقف مصر: الالتزام بمعاهدة السلام (<strong>كامب ديفيد 1979</strong>) كأول دولة عربية، دعم حل الدولتين على حدود 1967، رفض التهجير، الوساطة للتهدئة بغزة (مؤتمر شرم الشيخ)، وضبط أمن الحدود. (<strong>جادي آيزنكوت:</strong> رئيس الأركان الأسبق 2015–2019، ارتبط بـ <strong>عقيدة الضاحية</strong>، أسس حزب يشار 2025؛ عدد مقاعد الكنيست <strong>120 مقعداً</strong>).</li>
              <li><strong>الوضع في إثيوبيا:</strong> علاقات متوترة مع جيرانها الستة (إريتريا، جيبوتي، الصومال/أوغادين، كينيا، السودان، وجنوب السودان) وتوتر داخلي (سيطرة تيجراي على مطارات ميكيلي وأكسوم وشيري). مع تحديات باب المندب وترسيم الحدود البحرية.</li>
              <li><strong>مخطط التقسيم الطائفي لمصر (5 دويلات):</strong> تحت النفوذ اليهودي، نطاق إسرائيل الكبرى، مصر الإسلامية، الدولة المسيحية، ودولة النوبة. والمجابهة بدعم الثقافة الوطنية، قيم المواطنة، الإعلام الوطني، ومكافحة التحريض.</li>
            </ul>
          </SectionCard>

          <SectionCard
            id="a4-2"
            title="2. التهديدات السيبرانية، عطل مايكروسوفت، والعولمة"
            searchText="الإنترنت السطحي Surface Web 5% العميق Deep Web المظلم Dark Web 95% مايكروسوفت 13/11/2026 74 دولة السيادة الرقمية العولمة الهوية الثقافية"
            query={query}
            open={openIds["a4-2"]}
            reviewed={reviewedIds.includes("a4-2")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <ul className="list-disc space-y-1.5 pr-5">
              <li><strong>أقسام الإنترنت:</strong> <strong>الإنترنت السطحي Surface Web (5%)</strong> مقابل <strong>الإنترنت العميق Deep Web والمظلم Dark Web (95%)</strong>؛ والمظلم جزء من العميق لا يخضع لرقابة وتستخدمه التنظيمات الإرهابية.</li>
              <li><strong>عطل مايكروسوفت العالمي (13/11/2026):</strong> أربك <strong>74 دولة</strong> و130 ألف أمريكي ومنصات الحكومة اليابانية. الدروس الاستراتيجية: هشاشة البنية التحتية الرقمية، الأخطاء الفنية تضاهي الاختراقات، وضرورة <strong>السيادة الرقمية</strong>.</li>
              <li><strong>مجابهة التهديدات السيبرانية:</strong> <strong>مستوى الدولة</strong> (هيئات وطنية، تشريعات، تعاون دولي، بنية تحتية) و<strong>مستوى الأفراد</strong> (مضادات فيروسات، تحديث الأنظمة، كلمات مرور قوية، نسخ احتياطي، عدم فتح مواقع مشبوهة، عدم نشر الشائعات).</li>
              <li><strong>العولمة:</strong> تقليص سيادة الدولة، تحديات أمنية عابرة للحدود، تضرر الاقتصاد المحلي، تقويض الهوية الثقافية؛ وفرصها في فتح الأسواق ونقل التكنولوجيا.</li>
            </ul>
          </SectionCard>

          <SectionCard
            id="a4-3"
            title="3. جدول أجيال الحروب الخمسة وإحصاءات الشائعات (2024)"
            searchText="الجيل الأول التقليدية الثاني العصابات الثالث الوقائية الاستباقية الرابع غير المتماثلة الخامس 5GW المعلومات الإدراك الشائعات 2024 16.2% 0.8% الاقتصاد 19.4% الصحة"
            query={query}
            open={openIds["a4-3"]}
            reviewed={reviewedIds.includes("a4-3")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#1E6EFF]/20 text-white">
                  <tr>
                    <th className="w-1/5 p-3 font-bold">الجيل</th>
                    <th className="w-1/4 p-3 font-bold">المسمى</th>
                    <th className="p-3 font-bold">السمات والأدوات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  <tr><td className="p-2.5 font-bold">الجيل الأول</td><td className="p-2.5 font-semibold">الحرب التقليدية</td><td className="p-2.5">المواجهات المباشرة بين الجيوش النظامية.</td></tr>
                  <tr className="bg-white/[0.02]"><td className="p-2.5 font-bold">الجيل الثاني</td><td className="p-2.5 font-semibold">حرب العصابات</td><td className="p-2.5">القتال غير النظامي وتكتيكات الكر والفر.</td></tr>
                  <tr><td className="p-2.5 font-bold">الجيل الثالث</td><td className="p-2.5 font-semibold">الحرب الوقائية / الاستباقية</td><td className="p-2.5">ضربات استباقية لشل قدرات الخصم قبل هجومه.</td></tr>
                  <tr className="bg-white/[0.02]"><td className="p-2.5 font-bold">الجيل الرابع</td><td className="p-2.5 font-semibold">الحرب غير المتماثلة</td><td className="p-2.5">إضعاف الدول من الداخل وتعدد الفاعلين من غير الدول.</td></tr>
                  <tr className="bg-amber-500/10">
                    <td className="p-2.5 font-extrabold text-amber-300">الجيل الخامس (5GW)</td>
                    <td className="p-2.5 font-extrabold text-white">حرب المعلومات والإدراك</td>
                    <td className="p-2.5">الحرب السيبرانية، الهندسة الاجتماعية والتضليل الإعلامي، الذكاء الاصطناعي والأنظمة المستقلة، العمليات النفسية، تلاشي حدود ساحة المعركة، تعدد الفاعلين، والجمع بين القوة التقليدية وغير التقليدية.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border-r-4 border-rose-400 bg-rose-500/10 p-3.5">
              <strong>إحصاءات الشائعات (المركز الإعلامي لمجلس الوزراء 2024):</strong> تصدّر عام 2024 بنسبة <strong>16.2%</strong> (مقابل 0.8% في 2014). أكثر القطاعات استهدافاً في 2024: <strong>الاقتصاد (19.4%)</strong>، <strong>الصحة (19.4%)</strong>، التعليم (11.3%)، السياحة والآثار (11.3%)، التموين (9.7%)، والزراعة (9.7%).
            </div>
          </SectionCard>

          <SectionCard
            id="a4-4"
            title="4. المشروعات القومية، التحديات الاقتصادية والاجتماعية، ودور المواطن"
            searchText="4 مليون فدان 7000 كم الدلتا الجديدة الضبعة العاصمة الجديدة قناة السويس حياة كريمة خدمة الدين الروسية الأوكرانية هرمز الذكاء الاصطناعي دور المواطن الأزهر الكنيسة"
            query={query}
            open={openIds["a4-4"]}
            reviewed={reviewedIds.includes("a4-4")}
            onToggleOpen={toggleOpen}
            onToggleReviewed={toggleReviewed}
          >
            <p><strong>المشروعات القومية الداعمة لصمود الاقتصاد:</strong> استصلاح <strong>4 مليون فدان</strong>، طرق <strong>7000 كم</strong>، الدلتا الجديدة، 8 مطارات، 22 مدينة صناعية، 26 مركزاً سياحياً، 3 محطات كهرباء، محطة الضبعة النووية، العاصمة الجديدة، محور قناة السويس، تنمية سيناء، حياة كريمة، وإطلاق قمر صناعي جديد.</p>
            <p><strong>التحديات الاقتصادية والاجتماعية والرقمية:</strong> أعباء الدعم وخدمة الدين، الحرب الروسية الأوكرانية، غلق مضيق هرمز، الانفجار السكاني، إدمان الإنترنت والانعزالية، ألعاب الفيديو وأفلام الكرتون الموجهة لتغيير القيم، واستخدام الذكاء الاصطناعي في تزييف الحقائق.</p>
            <div className="rounded-xl border-r-4 border-[#1E6EFF] bg-[#1E6EFF]/10 p-3.5">
              <strong>دور المواطن (دورك إيه؟):</strong> <strong>الدين</strong> (التعلم من الأزهر الشريف والكنيسة المصرية)، <strong>التعليم</strong> (التعلم النافع)، <strong>الثقافة</strong> (الاعتزاز بالهوية والقيم)، <strong>العائلة والمجتمع</strong> (نشر التسامح)، <strong>الصحة</strong>، و<strong>العمل</strong> (الإتقان والتطوير).
            </div>
          </SectionCard>
        </section>
      )}

      {/* ==================== بنك الأرقام وبطاقات الاختبار ==================== */}
      {showSection("cheatsheet") && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#3985FF]">مراجعة ليلة الامتحان</span>
              <h2 className="text-xl font-black text-white sm:text-2xl">⚡ بنك الأرقام السريعة وبطاقات الاختبار الذاتي</h2>
            </div>
          </div>

          {matchingQuickNumbers.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {matchingQuickNumbers.map((item, idx) => (
                <div key={idx} className="glass-card p-3 text-center">
                  <div className={`text-base font-black sm:text-lg ${TONE_CLASS[item.tone]}`}>{item.value}</div>
                  <div className="mt-1 text-xs font-semibold text-zinc-300">{item.label}</div>
                </div>
              ))}
            </div>
          )}

          {matchingFlashcards.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-lg font-extrabold text-white">🧠 اختبار ذاتي سريع (اضغط على البطاقة لإظهار الإجابة)</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {matchingFlashcards.map((card, idx) => {
                  const revealed = Boolean(flippedCards[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      className="glass-card glass-hover p-4 text-right transition"
                    >
                      <div className="mb-1 text-xs font-bold text-[#3985FF]">{card.tag}</div>
                      <div className="text-sm font-bold text-white">{card.q}</div>
                      {revealed ? (
                        <div className={`mt-3 border-t border-white/10 pt-2.5 text-sm font-extrabold ${TONE_CLASS[card.tone]}`}>
                          {card.a}
                        </div>
                      ) : (
                        <div className="mt-3 text-[11px] font-semibold text-zinc-500">اضغط لإظهار الإجابة</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
