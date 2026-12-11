import Link from "next/link";
import { getLang } from "@/lib/lang";
import { t } from "@/lib/i18n";
export default function NotFound() {
  const l = getLang();
  return <div className="py-24 text-center"><h1 className="text-6xl font-bold text-neonred" style={{ textShadow: "0 0 24px #ff1a1a" }}>404</h1>
    <p className="my-4">{t(l).notfound}</p><Link href="/" className="glass inline-block px-5 py-2">{t(l).home}</Link></div>;
}
