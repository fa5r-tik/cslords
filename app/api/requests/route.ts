import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, isSafeHttpUrl } from "@/lib/auth";

const schema = z.object({
  type: z.enum([
    "Missing Material",
    "Broken Download Link",
    "Incorrect or Outdated Material",
    "Website Bug",
    "Incorrect Academic Information",
    "General Feedback",
    "Other",
  ]),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(3000),
  yearSlug: z.string().max(100).optional(),
  subjectSlug: z.string().max(100).optional(),
  resourceUrl: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const b = schema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Please fill in all required fields." }, { status: 400 });
  if (b.data.resourceUrl && b.data.resourceUrl.trim() && !isSafeHttpUrl(b.data.resourceUrl)) {
    return NextResponse.json({ error: "Resource URL must start with http:// or https://" }, { status: 400 });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const ip = clientIp(req.headers);
  const hdr = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  // DB-backed rate limit: max 1 submission per 30 seconds per IP
  const since = new Date(Date.now() - 30_000).toISOString();
  const recentCheck = await fetch(
    `${url}/rest/v1/material_requests?ip=eq.${encodeURIComponent(ip)}&created_at=gte.${encodeURIComponent(since)}&select=id`,
    { headers: hdr, cache: "no-store" }
  ).catch(() => null);
  if (recentCheck?.ok) {
    const recent = (await recentCheck.json()) as { id: string }[];
    if (recent.length > 0) {
      return NextResponse.json({ error: "Please wait 30 seconds before submitting again." }, { status: 429 });
    }
  }

  const r = await fetch(`${url}/rest/v1/material_requests`, {
    method: "POST",
    headers: { ...hdr, Prefer: "return=representation" },
    body: JSON.stringify({
      type: b.data.type,
      title: b.data.title,
      description: b.data.description,
      year_slug: b.data.yearSlug || null,
      subject_slug: b.data.subjectSlug || null,
      resource_url: b.data.resourceUrl || null,
      ip,
    }),
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to submit request." }, { status: 500 });
  const rows = (await r.json()) as { id: string }[];
  return NextResponse.json({ ok: true, id: rows[0]?.id });
}
