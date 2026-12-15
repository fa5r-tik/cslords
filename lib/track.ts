import { UAParser } from "ua-parser-js";
import { cookies } from "next/headers";
import { clientIp } from "./auth";
import { logVisit } from "./storage";

const BOT = /bot|crawl|spider|slurp|preview|headless|curl|wget/i;
export function record(req: Request, event: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT.test(ua) || cookies().get("admin_session")) return;
  const p = new UAParser(ua).getResult();
  const jar = cookies();
  const vid = jar.get("vid")?.value || crypto.randomUUID();
  const sid = jar.get("sid")?.value || crypto.randomUUID();
  if (!jar.get("vid")) jar.set("vid", vid, { maxAge: 31536000, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  if (!jar.get("sid")) jar.set("sid", sid, { maxAge: 1800, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  return logVisit({
    ...event, ...extra, visitorId: vid, sessionId: sid, ip: clientIp(req.headers),
    country: req.headers.get("x-vercel-ip-country"), city: req.headers.get("x-vercel-ip-city"),
    browser: p.browser.name, os: p.os.name, device: p.device.type || "desktop",
    lang: req.headers.get("accept-language")?.split(",")[0],
  });
}
