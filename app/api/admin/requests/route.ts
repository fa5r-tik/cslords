import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["new", "under_review", "in_progress", "resolved", "rejected"]).optional(),
  internalNotes: z.string().max(2000).optional(),
});

const deleteSchema = z.object({ id: z.string().min(1) });

const sbHdr = (): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
});

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !perms.canManageRequests && !perms.canEdit && !perms.canDelete && !perms.canAdd) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = process.env.SUPABASE_URL;
  if (!url) return NextResponse.json({ requests: [] });
  const r = await fetch(`${url}/rest/v1/material_requests?order=created_at.desc&limit=100`, {
    headers: sbHdr(),
    cache: "no-store",
  });
  if (!r.ok) return NextResponse.json({ requests: [] });
  return NextResponse.json({ requests: await r.json() });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "requests.update",
    endpoint: "/api/admin/requests",
    method: "PATCH",
    payload: b.data,
    summary: `تحديث طلب (${b.data.id})${b.data.status ? ` إلى ${b.data.status}` : ""}`,
  });
  if (queued) return queued;

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (b.data.status !== undefined) update.status = b.data.status;
  if (b.data.internalNotes !== undefined) update.internal_notes = b.data.internalNotes;

  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/material_requests?id=eq.${encodeURIComponent(b.data.id)}`, {
    method: "PATCH",
    headers: sbHdr(),
    body: JSON.stringify(update),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to update request" }, { status: 500 });
  await audit({ action: "requests.update", username: s.username, target: b.data.id, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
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
    action: "requests.delete",
    endpoint: "/api/admin/requests",
    method: "DELETE",
    payload: b.data,
    summary: `حذف طلب (${b.data.id})`,
  });
  if (queued) return queued;

  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/material_requests?id=eq.${encodeURIComponent(b.data.id)}`, {
    method: "DELETE",
    headers: sbHdr(),
  });
  if (!r.ok) return NextResponse.json({ error: "Failed to delete request" }, { status: 500 });
  await audit({ action: "requests.delete", username: s.username, target: b.data.id, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  return NextResponse.json({ ok: true });
}
