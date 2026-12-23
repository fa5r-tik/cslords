import { cookies } from "next/headers";
import Link from "next/link";
import PrivacyControls from "@/components/PrivacyControls";
import { getLang } from "@/lib/lang";
import {
  DEVICE_COOKIE,
  DEVICE_RETENTION_DAYS,
  VISIT_RETENTION_DAYS,
  getConsentStatusFromCookieStore,
  verifySignedDeviceId,
} from "@/lib/privacy";

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const lang = getLang();
  const isAr = lang === "ar";
  const jar = cookies();
  const consent = getConsentStatusFromCookieStore(jar);
  const hasDeviceCookie = Boolean(verifySignedDeviceId(jar.get(DEVICE_COOKIE)?.value) && consent === "accepted");

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="glass-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-2xl font-extrabold text-white">
              🔐 {isAr ? "سياسة الخصوصية وحماية البيانات" : "Privacy Policy & Data Protection"}
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              {isAr
                ? "شفافية كاملة حول كيفية عمل منصة CS Lords مع بيانات الزيارات والأجهزة والموافقة الصريحة."
                : "Full transparency on how CS Lords handles visits, device cookies, optional sign-in, and consent."}
            </p>
          </div>
          <Link href="/" className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10">
            {isAr ? "← العودة للرئيسية" : "← Back Home"}
          </Link>
        </div>

        <div className="mt-5 grid gap-4 text-sm leading-relaxed text-zinc-200 md:grid-cols-2">
          <section className="rounded-xl border border-white/10 bg-black/35 p-4">
            <h2 className="mb-2 text-base font-bold text-[#7BB2FF]">
              {isAr ? "1. ماذا نجمع بعد موافقتك؟" : "1. What We Collect After Consent"}
            </h2>
            <ul className="list-disc space-y-1.5 ps-5 text-xs text-zinc-300">
              <li>
                <strong>{isAr ? "معرّف جهاز عشوائي (deviceId):" : "Random Device Cookie (deviceId):"}</strong>{" "}
                {isAr
                  ? "كوكي آمنة من الخادم (httpOnly و secure و sameSite=lax) صالحة لتمييز عودة الجهاز حتى لو تغير عنوان الـ IP."
                  : "A server-issued httpOnly cookie storing a signed random UUID so returning visits work even if your IP changes."}
              </li>
              <li>
                <strong>{isAr ? "بصمة المتصفح الاحتياطية (FingerprintJS):" : "Fallback FingerprintJS Signal:"}</strong>{" "}
                {isAr
                  ? "لا تعمل إلا بعد موافقتك وتُستخدم كإشارة «محتملة» فقط دون دمج أي سجلات تلقائياً إذا حُذفت الكوكيز."
                  : "Runs only after consent as an auxiliary 'probable' indicator without auto-merging identities if cookies are cleared."}
              </li>
              <li>
                <strong>{isAr ? "معلومات تقنية مساعدة:" : "Auxiliary Telemetry:"}</strong>{" "}
                {isAr
                  ? "عنوان الـ IP (من هيدر الاستضافة الموثوق فقط) ونوع المتصفح (User-Agent) لأغراض الأمان ومنع السبام وتقارير الاستخدام."
                  : "Client IP (from trusted hosting headers only) and User-Agent for security and aggregate analytics."}
              </li>
              <li>
                <strong>{isAr ? "تسجيل Google One Tap الاختياري:" : "Optional Google One Tap:"}</strong>{" "}
                {isAr
                  ? "إذا اخترت ربط حساب Google طوعاً، نتحقق من التوكن على السيرفر ونربط معرّف Google والإيميل بأجهزتك المعتمدة."
                  : "If you voluntarily sign in with Google, we verify your token server-side and link your verified Google ID & email to your devices."}
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-white/10 bg-black/35 p-4">
            <h2 className="mb-2 text-base font-bold text-emerald-300">
              {isAr ? "2. لماذا نجمعها وماذا نمتنع عنه؟" : "2. Purpose & Strict Boundaries"}
            </h2>
            <ul className="list-disc space-y-1.5 ps-5 text-xs text-zinc-300">
              <li>
                {isAr
                  ? "قياس الإقبال الحقيقي على المواد والمحاضرات والملفات لتحسين المحتوى الدراسي وحساب الإحصائيات بدقة."
                  : "Measure genuine usage across subjects, folders, and study files to improve educational content."}
              </li>
              <li>
                {isAr
                  ? `الاحتفاظ المؤقت والمحدد: تُحذف سجلات الزيارات بعد ${VISIT_RETENTION_DAYS} يوماً، وتُحذف بيانات الأجهزة والزوار (بما فيها إيميل Google) بعد ${DEVICE_RETENTION_DAYS} يوماً تلقائياً.`
                  : `Strict retention limits: visits expire automatically after ${VISIT_RETENTION_DAYS} days; device & profile records (including optional Google email) expire after ${DEVICE_RETENTION_DAYS} days.`}
              </li>
              <li>
                <strong className="text-red-300">{isAr ? "ممنوع تماماً:" : "Strictly Forbidden:"}</strong>{" "}
                {isAr
                  ? "لا نقرأ كوكيز مواقع أخرى، ولا نسحب أي كلمات مرور، ولا ننفذ تتبعاً قبل الموافقة أو بعد سحبها، ولا ندمج شخصين مختلفين."
                  : "We never read third-party cookies, never collect passwords, never run hidden tracking before consent, and never merge different Google users."}
              </li>
            </ul>
          </section>
        </div>
      </div>

      <PrivacyControls
        lang={lang}
        initialConsent={consent}
        initialHasDeviceCookie={hasDeviceCookie}
      />
    </div>
  );
}
