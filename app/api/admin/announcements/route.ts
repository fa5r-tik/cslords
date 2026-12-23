import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, isSafeHttpUrl } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";

const createSchema = z.object({
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(2).max(5000),
  category: z.string().trim().min(1).max(60).default("General"),
  priority: z.enum(["normal", "important", "urgent"]).default("normal"),
  published: z.boolean().default(true),
  pinned: z.boolean().default(false),
  targetYear: z.string().optional(),
  targetSubject: z.string().optional(),
  actionUrl: z.string().trim().max(1000).optional(),
  expiresAt: z.string().optional(),
});

const patchSchema = createSchema.partial().extend({ id: z.string().min(1) });
const deleteSchema = z.object({ id: z.string().min(1) });

const sbHdr = (prefer?: string): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !perms.canManageAnnouncements && !perms.canEdit && !perms.canAdd && !perms.canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = process.env.SUPABASE_URL;
  if (!url) return NextResponse.json({ announcements: [] });
  const r = await fetch(`${url}/rest/v1/announcements?order=pinned.desc,created_at.desc&limit=100`, {
    headers: sbHdr(),
    cache: "no-store",
  });
  if (!r.ok) return NextResponse.json({ announcements: [] });
  return NextResponse.json({ announcements: await r.json() });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !perms.canManageAnnouncements) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (b.data.actionUrl && !isSafeHttpUrl(b.data.actionUrl)) {
    return NextResponse.json({ error: "Action URL must start with http:// or https://" }, { status: 400 });
  }

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "announcements.add",
    endpoint: "/api/admin/announcements",
    method: "POST",
    payload: b.data,
    summary: `Publish announcement: ${b.data.title}`,
  });
  if (queued) return queued;

  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/announcements`, {
    method: "POST",
    headers: sbHdr("return=representation"),
    body: JSON.stringify({
      title: b.data.title,
      content: b.data.content,
      category: b.data.category,
      priority: b.data.priority,
      published: b.data.published,
      pinned: b.data.pinned,
      target_year: b.data.targetYear || null,
      target_subject: b.data.targetSubject || null,
      action_url: b.data.actionUrl || null,
      expires_at: b.data.expiresAt || null,
      created_by: s.username,
    }),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to create announcement" }, { status: 500 });
  await audit({ action: "announcements.add", username: s.username, target: b.data.title, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (b.data.actionUrl && !isSafeHttpUrl(b.data.actionUrl)) {
    return NextResponse.json({ error: "Action URL must start with http:// or https://" }, { status: 400 });
  }

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "announcements.update",
    endpoint: "/api/admin/announcements",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل إعلان (${b.data.title || b.data.id})`,
  });
  if (queued) return queued;

  const { id, ...rest } = b.data;
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/announcements?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: sbHdr(),
    body: JSON.stringify({ ...rest, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to update announcement" }, { status: 500 });
  await audit({ action: "announcements.update", username: s.username, target: id, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "announcements.delete",
    endpoint: "/api/admin/announcements",
    method: "DELETE",
    payload: b.data,
    summary: `حذف إعلان (${b.data.id})`,
  });
  if (queued) return queued;

  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/announcements?id=eq.${encodeURIComponent(b.data.id)}`, {
    method: "DELETE",
    headers: sbHdr(),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to delete announcement" }, { status: 500 });
  await audit({ action: "announcements.delete", username: s.username, target: b.data.id, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  return NextResponse.json({ ok: true });
}
