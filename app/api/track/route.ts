import { NextResponse } from "next/server";
import { z } from "zod";
import { record } from "@/lib/track";
const schema = z.object({ path: z.string().max(300), referrer: z.string().max(500).optional(), screen: z.string().max(20).optional(), tz: z.string().max(60).optional() });
export async function POST(req: Request) {
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ ok: false }, { status: 400 });
  const segs = b.data.path.split("/").filter(Boolean);
  const type = segs[0] === "s" ? (segs.length > 2 ? "folder_view" : "page_view") : "page_view";
  await record(req, { type, path: b.data.path, referrer: b.data.referrer }, { screen: b.data.screen, tz: b.data.tz });
  return NextResponse.json({ ok: true });
}
