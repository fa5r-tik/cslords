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
    if (!r.skipAudit) {
      try {
        await audit({
          action: r.reason,
          username: b.data.username,
          target: "/api/admin/login",
          ip,
          ua,
        });
      } catch {}
    }
    const status = r.hardBlocked ? 403 : r.locked ? 429 : r.reason !== "failed-login" ? 400 : 401;
    const message = r.hardBlocked
      ? "Access denied. Your IP has been temporarily or permanently blocked."
      : r.locked
      ? "Too many attempts. Try again later."
      : r.reason !== "failed-login"
      ? "Invalid characters in username."
      : "Wrong username or password.";
    return NextResponse.json({ error: message }, { status });
  }
  try { await audit({ action: "login", username: r.user.username, ip, ua }); } catch {}
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await makeSession(r.user), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 8 * 3600, path: "/" });
  return res;
}
