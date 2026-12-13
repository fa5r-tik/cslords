import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Cairo, Inter } from "next/font/google";
import Background from "@/components/Background";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import LangToggle from "@/components/LangToggle";
import Tracker from "@/components/Tracker";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = getLang();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`${cairo.variable} ${inter.variable}`}>
      <body className="font-sans">
        <DisclaimerBanner lang={lang} />
        <Background />
        <Tracker />
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/bg/196a78fc-93a8-463a-a8eb-c907eea75276.png" alt="Cs Lords" width={40} height={40} className="rounded-lg object-cover" /> Cs Lords
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/gpa" className="glass rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:bg-white/15">
              🧮 GPA Calculator
            </Link>
            <LangToggle lang={lang} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16">{children}</main>
        <footer className="mx-auto mt-12 max-w-6xl rounded-t-2xl border-t border-white/20 bg-black/40 px-6 pt-10 pb-28 text-center backdrop-blur-md sm:pb-10">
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
          </div>
        </footer>
        <Link
          href="/staff"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border border-sky-400/40 bg-black/80 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md transition hover:scale-105 sm:bottom-6 sm:left-6 sm:text-sm"
        >
          <span>📧</span>
          <span>{lang === "ar" ? "إيميلات الدكاترة" : "Doctors & TAs"}</span>
        </Link>
        <Link
          href="/whatsapp"
          className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 transition hover:scale-105 sm:bottom-6 sm:right-6"
          dir="ltr"
        >
          <span className="relative flex items-center gap-2 rounded-2xl rounded-br-sm border border-emerald-400/40 bg-black/85 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md animate-bounce">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            cs lords whatsapp group
          </span>
          <span className="relative flex items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/40" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/bg/196a78fc-93a8-463a-a8eb-c907eea75276%20(1).png"
              alt="Cs Lords"
              className="relative h-14 w-14 rounded-full border-2 border-emerald-400/60 object-cover shadow-2xl sm:h-16 sm:w-16"
            />
          </span>
        </Link>
      </body>
    </html>
  );
}
