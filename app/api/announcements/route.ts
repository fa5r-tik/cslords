import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return NextResponse.json({ announcements: [] });

  try {
    const r = await fetch(
      `${url}/rest/v1/announcements?published=eq.true&order=pinned.desc,created_at.desc&limit=50`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      }
    );
    if (!r.ok) return NextResponse.json({ announcements: [] });
    const rows = (await r.json()) as { expires_at?: string | null }[];
    const now = Date.now();
    const valid = rows.filter((a) => !a.expires_at || new Date(a.expires_at).getTime() > now);
    return NextResponse.json({ announcements: valid });
  } catch {
    return NextResponse.json({ announcements: [] });
  }
}
