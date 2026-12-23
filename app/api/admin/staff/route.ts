import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { DEFAULT_STAFF_EMAILS, getContent, saveContent } from "@/lib/content";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  role: z.enum(["doctor", "ta"]),
});

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  role: z.enum(["doctor", "ta"]).optional(),
});

const deleteSchema = z.object({
  id: z.string().min(1),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canAdd) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "staff.add",
    endpoint: "/api/admin/staff",
    method: "POST",
    payload: b.data,
    summary: `إضافة عضو هيئة تدريس "${b.data.name}"`,
  });
  if (queued) return queued;

  const c = await getContent();
  if (!c.staffEmails?.length) c.staffEmails = [...DEFAULT_STAFF_EMAILS];
  const item = { id: crypto.randomUUID(), ...b.data };
  c.staffEmails.push(item);
  await saveContent(c);
  await audit({ action: "staff.add", username: s.username, target: item.name, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ item });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!c.staffEmails?.length) c.staffEmails = [...DEFAULT_STAFF_EMAILS];
  const item = c.staffEmails.find((x) => x.id === b.data.id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "staff.update",
    endpoint: "/api/admin/staff",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل بيانات "${item.name}"`,
  });
  if (queued) return queued;

  if (b.data.name !== undefined) item.name = b.data.name;
  if (b.data.email !== undefined) item.email = b.data.email;
  if (b.data.role !== undefined) item.role = b.data.role;
  await saveContent(c);
  await audit({ action: "staff.update", username: s.username, target: item.name, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ item });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!c.staffEmails?.length) c.staffEmails = [...DEFAULT_STAFF_EMAILS];
  const idx = c.staffEmails.findIndex((x) => x.id === b.data.id);
  if (idx === -1) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "staff.delete",
    endpoint: "/api/admin/staff",
    method: "DELETE",
    payload: b.data,
    summary: `حذف عضو هيئة تدريس "${c.staffEmails[idx].name}"`,
  });
  if (queued) return queued;

  const [removed] = c.staffEmails.splice(idx, 1);
  await saveContent(c);
  await audit({ action: "staff.delete", username: s.username, target: removed.name, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ deleted: removed.id });
}
