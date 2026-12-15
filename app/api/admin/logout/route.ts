import { NextResponse } from "next/server";
import { audit, clientIp, COOKIE, getSession } from "@/lib/auth";

export async function POST(req: Request) {
  const s = await getSession();
  if (s) {
    await audit({
      action: "logout",
      username: s.username,
      ip: clientIp(req.headers),
      ua: req.headers.get("user-agent"),
    });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 0,
    path: "/",
  });
  return res;
}
