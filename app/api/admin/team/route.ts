import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, getSession } from "@/lib/auth";
import { getTeamMembers, normalizeChatUrl, sanitizeDisplayUrl } from "@/lib/team";

export const dynamic = "force-dynamic";

const memberSchema = z.object({
  name: z.string().trim().min(1).max(100),
  nameAr: z.string().trim().max(100).optional().nullable(),
  roleTitle: z.string().trim().min(1).max(100).default("Level Admin"),
  roleTitleAr: z.string().trim().max(100).optional().nullable(),
  bio: z.string().trim().max(500).optional().default(""),
  bioAr: z.string().trim().max(500).optional().default(""),
  avatarUrl: z.string().trim().max(500).optional().default(""),
  chatUrl: z.string().trim().max(500).optional().default(""),
  levelSlug: z.string().trim().min(1).max(60).default("year-1"),
  isOwner: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional().default(0),
  visible: z.boolean().optional().default(true),
});

const patchSchema = memberSchema.partial().extend({
  id: z.string().uuid(),
});

function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const members = await getTeamMembers(true);
  return NextResponse.json({ members });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = memberSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid team member data" }, { status: 400 });

  const c = cfg();
  if (!c) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const isOwner = !!b.data.isOwner || b.data.levelSlug === "owner";
  const defaultBio = isOwner
    ? "Founder of CS Lords platform, overseeing all academic levels and student support."
    : "Student Support • Admin here to help students with study materials & questions.";
  const defaultBioAr = isOwner
    ? "مؤسس ومالك منصة CS Lords والمشرف العام على جميع الفرق الدراسية."
    : "دعم الطلاب (Student Support) • أدمن لمساعدة الطلاب في المواد الدراسية والاستفسارات.";
  const payload = {
    name: b.data.name,
    name_ar: b.data.nameAr || null,
    role_title: b.data.roleTitle,
    role_title_ar: b.data.roleTitleAr || null,
    bio: b.data.bio || defaultBio,
    bio_ar: b.data.bioAr || defaultBioAr,
    avatar_url: sanitizeDisplayUrl(b.data.avatarUrl, true),
    chat_url: normalizeChatUrl(b.data.chatUrl),
    level_slug: isOwner ? "owner" : b.data.levelSlug,
    is_owner: isOwner,
    sort_order: b.data.sortOrder,
    visible: b.data.visible,
  };

  const r = await fetch(`${c.url}/rest/v1/team_members`, {
    method: "POST",
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to save team member" }, { status: 500 });
  const rows = await r.json();
  await audit({ action: "team.add", username: s.username, target: b.data.name, ip: clientIp(req.headers) });
  return NextResponse.json({ member: rows[0] });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid update data" }, { status: 400 });

  const c = cfg();
  if (!c) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const d = b.data;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.nameAr !== undefined) patch.name_ar = d.nameAr || null;
  if (d.roleTitle !== undefined) patch.role_title = d.roleTitle;
  if (d.roleTitleAr !== undefined) patch.role_title_ar = d.roleTitleAr || null;
  if (d.bio !== undefined) patch.bio = d.bio;
  if (d.bioAr !== undefined) patch.bio_ar = d.bioAr;
  if (d.avatarUrl !== undefined) patch.avatar_url = sanitizeDisplayUrl(d.avatarUrl, true);
  if (d.chatUrl !== undefined) patch.chat_url = normalizeChatUrl(d.chatUrl);
  if (d.isOwner !== undefined) patch.is_owner = d.isOwner;
  if (d.levelSlug !== undefined) patch.level_slug = d.isOwner ? "owner" : d.levelSlug;
  if (d.sortOrder !== undefined) patch.sort_order = d.sortOrder;
  if (d.visible !== undefined) patch.visible = d.visible;

  const r = await fetch(`${c.url}/rest/v1/team_members?id=eq.${encodeURIComponent(d.id)}`, {
    method: "PATCH",
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(patch),
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to update team member" }, { status: 500 });
  const rows = await r.json();
  if (!rows.length) return NextResponse.json({ error: "Member not found" }, { status: 404 });
  await audit({ action: "team.update", username: s.username, target: rows[0].name, ip: clientIp(req.headers) });
  return NextResponse.json({ member: rows[0] });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });
  }

  const c = cfg();
  if (!c) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const r = await fetch(`${c.url}/rest/v1/team_members?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { apikey: c.key, Authorization: `Bearer ${c.key}` },
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to delete member" }, { status: 500 });
  await audit({ action: "team.delete", username: s.username, target: id, ip: clientIp(req.headers) });
  return NextResponse.json({ ok: true });
}
