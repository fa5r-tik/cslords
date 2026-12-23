import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Cairo, Inter } from "next/font/google";
import AnnouncementAlert from "@/components/AnnouncementAlert";
import Background from "@/components/Background";
import ConsentBanner from "@/components/ConsentBanner";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import Navbar from "@/components/Navbar";
import Tracker from "@/components/Tracker";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
import { getConsentStatusFromCookieStore } from "@/lib/privacy";
import { isDatabaseHealthy } from "@/lib/storage";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
export const metadata: Metadata = {
  title: "Cs Lords",
  description: "University study materials, organized.",
  icons: {
    icon: "/bg/196a78fc-93a8-463a-a8eb-c907eea75276%20(1).png",
    apple: "/bg/196a78fc-93a8-463a-a8eb-c907eea75276%20(1).png",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = getLang();
  const initialConsent = getConsentStatusFromCookieStore();
  const googleClientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "").trim();
  const dbOk = await isDatabaseHealthy();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`${cairo.variable} ${inter.variable}`}>
      <body className="font-sans">
        <DisclaimerBanner lang={lang} />
        <Background />
        <Tracker initialConsent={initialConsent} />
        <ConsentBanner lang={lang} initialConsent={initialConsent} googleClientId={googleClientId} />
        <Navbar lang={lang} />
        <AnnouncementAlert lang={lang} />
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6">
          {!dbOk ? (
            <div className="glass-panel mx-auto my-16 max-w-md p-8 text-center">
              <div className="mb-3 text-4xl">⚠️</div>
              <h1 className="text-xl font-bold text-white">
                {lang === "ar" ? "هناك مشكلة تقنية وجاري الحل" : "Service Temporarily Unavailable"}
              </h1>
              <p className="mt-2 text-sm text-zinc-300">
                {lang === "ar"
                  ? "هناك مشكلة جاري الحل — تواصل مع @mix.host"
                  : "We are experiencing a temporary database issue. Please contact @mix.host"}
              </p>
              <a
                href="https://wa.me/"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
              >
                💬 {lang === "ar" ? "تواصل عبر واتساب" : "Contact on WhatsApp"}
              </a>
            </div>
          ) : (
            children
          )}
        </main>
        <footer className="mx-auto mt-12 max-w-6xl rounded-t-2xl border-t border-white/20 bg-black/40 px-6 pt-10 pb-32 text-center backdrop-blur-md sm:pb-36 lg:pb-12">
          {<p className="mb-3 text-xs opacity-70">{t(lang).privacy}</p>}
          <p className="mb-5 text-base font-bold text-white">
            {lang === "ar"
              ? "تم تطوير هذا الموقع بواسطة شركة Mix Host — جميع الحقوق محفوظة © Mix Host"
              : "Developed by Mix Host — All rights reserved © Mix Host"}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-sm font-medium">
            <a
              href="https://www.instagram.com/mixhost.it/"
              target="_blank"
              rel="noopener noreferrer"
              className="glass rounded-full px-5 py-2.5 transition hover:bg-white/15"
            >
              📸 {lang === "ar" ? "إنستغرام Mix Host" : "Mix Host Instagram"}
            </a>
            <a
              href="https://fa5r-tik.github.io/Mixhost/"
              target="_blank"
              rel="noopener noreferrer"
              className="glass rounded-full px-5 py-2.5 transition hover:bg-white/15"
            >
              🌐 {lang === "ar" ? "موقع Mix Host" : "Mix Host Website"}
            </a>
            <a
              href="https://wa.me/mix.host"
              target="_blank"
              rel="noopener noreferrer"
              className="glass rounded-full px-5 py-2.5 transition hover:bg-white/15"
            >
              💬 {lang === "ar" ? "واتساب Mix Host" : "Mix Host WhatsApp"}
            </a>
            <Link
              href="/privacy"
              className="glass rounded-full px-5 py-2.5 transition hover:bg-white/15"
            >
              🔐 {lang === "ar" ? "سياسة الخصوصية وحذف البيانات" : "Privacy & Data Controls"}
            </Link>
          </div>
        </footer>
        <Link
          href="/status"
          aria-label={lang === "ar" ? "حالة النظام" : "System Status"}
          className="fixed bottom-14 left-2.5 z-40 flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#090D14]/90 px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 sm:bottom-20 sm:left-6 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <span>🟢</span>
          <span>{lang === "ar" ? "حالة النظام" : "System Status"}</span>
        </Link>
        <Link
          href="/staff"
          aria-label={lang === "ar" ? "إيميلات الدكاترة والمعيدين" : "Doctors & TAs Emails"}
          className="fixed bottom-3 left-2.5 z-40 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#090D14]/90 px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-[#1E6EFF]/60 sm:bottom-6 sm:left-6 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <span>📧</span>
          <span>{lang === "ar" ? "إيميلات الدكاترة" : "Doctors & TAs"}</span>
        </Link>
        <Link
          href="/team"
          aria-label={lang === "ar" ? "فريق CS Lords" : "CS Lords Team"}
          className="fixed bottom-14 right-2.5 z-40 flex max-w-[165px] items-center gap-1.5 rounded-full border border-[#1E6EFF]/40 bg-[#090D14]/90 px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-[#3985FF]/80 sm:bottom-[92px] sm:right-6 sm:max-w-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
        >
          <span>👑</span>
          <span className="truncate">{lang === "ar" ? "فريق CS Lords" : "CS Lords Team"}</span>
        </Link>
        <Link
          href="/whatsapp"
          aria-label="Cs Lords WhatsApp Groups"
          className="fixed bottom-3 right-2.5 z-40 flex max-w-[165px] items-center gap-1.5 rounded-full border border-emerald-400/35 bg-[#090D14]/90 p-1 pr-2.5 shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 sm:bottom-6 sm:right-6 sm:max-w-none sm:gap-2.5 sm:p-1.5 sm:pr-3.5"
          dir="ltr"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/bg/196a78fc-93a8-463a-a8eb-c907eea75276%20(1).png"
            alt="Cs Lords"
            className="h-7 w-7 shrink-0 rounded-full object-cover sm:h-11 sm:w-11"
          />
          <span className="truncate text-[10px] font-semibold text-white sm:text-xs">WhatsApp Groups</span>
        </Link>
      </body>
    </html>
  );
}
