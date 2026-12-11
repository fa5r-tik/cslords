import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, COOKIE, login, makeSession } from "@/lib/auth";
const schema = z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(200) });
export async function POST(req: Request) {
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const ip = clientIp(req.headers), ua = req.headers.get("user-agent");
  const r = await login(b.data.username, b.data.password, ip);
  if (!r.ok) {
    try { await audit({ action: "failed-login", username: b.data.username, ip, ua }); } catch {}
    return NextResponse.json({ error: r.locked ? "Too many attempts. Try again in 15 minutes." : "Wrong username or password." }, { status: r.locked ? 429 : 401 });
  }
  try { await audit({ action: "login", username: r.user.username, ip, ua }); } catch {}
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await makeSession(r.user), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 8 * 3600, path: "/" });
  return res;
}
