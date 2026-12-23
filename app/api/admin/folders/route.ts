import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, hasScope } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  subject: z.string().min(1),
  name: z.string().trim().min(1).max(100),
});

const deleteSchema = z.object({
  subject: z.string().min(1),
  folder: z.string().min(1),
});

const patchSchema = z.object({
  subject: z.string().min(1),
  folder: z.string().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  direction: z.enum(["up", "down"]).optional(),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canAdd) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  if (!hasScope(perms, subject.year, subject.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "folders.add",
    endpoint: "/api/admin/folders",
    method: "POST",
    payload: b.data,
    summary: `إضافة قسم "${b.data.name}" في ${subject.name}`,
  });
  if (queued) return queued;

  const baseSlug = slugify(b.data.name) || "category";
  let slug = baseSlug;
  let counter = 2;
  while (subject.folders.some((f) => f.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const maxOrder = subject.folders.reduce((m, f) => Math.max(m, f.order), 0);
  const folder = {
    id: crypto.randomUUID(),
    slug,
    name: b.data.name,
    order: maxOrder + 1,
    files: [],
  };
  subject.folders.push(folder);
  await saveContent(c);
  await audit({
    action: "folders.add",
    username: s.username,
    target: b.data.subject,
    after: [folder.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ folder });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  if (!hasScope(perms, subject.year, subject.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const idx = subject.folders.findIndex((f) => f.slug === b.data.folder);
  if (idx === -1) return NextResponse.json({ error: "Category not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "folders.delete",
    endpoint: "/api/admin/folders",
    method: "DELETE",
    payload: b.data,
    summary: `حذف قسم "${subject.folders[idx].name}" من ${subject.name}`,
  });
  if (queued) return queued;

  const [removed] = subject.folders.splice(idx, 1);
  await saveContent(c);
  await audit({
    action: "folders.delete",
    username: s.username,
    target: b.data.subject,
    after: [removed.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ deleted: removed.slug });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  if (!hasScope(perms, subject.year, subject.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  subject.folders.sort((a, b) => a.order - b.order);
  const idx = subject.folders.findIndex((f) => f.slug === b.data.folder);
  if (idx === -1) return NextResponse.json({ error: "Category not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "folders.update",
    endpoint: "/api/admin/folders",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل قسم "${subject.folders[idx].name}"${b.data.name ? ` إلى "${b.data.name}"` : ""}${b.data.direction ? ` (تحريك ${b.data.direction})` : ""} في ${subject.name}`,
  });
  if (queued) return queued;

  const oldName = subject.folders[idx].name;
  const details: string[] = [];
  let resultIdx = idx;

  if (b.data.name !== undefined) {
    subject.folders[idx].name = b.data.name;
    if (b.data.name !== oldName) details.push(`Rename: ${oldName} -> ${b.data.name}`);
  }

  if (b.data.direction) {
    const swapIdx = b.data.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < subject.folders.length) {
      const movedName = subject.folders[idx].name;
      [subject.folders[idx], subject.folders[swapIdx]] = [subject.folders[swapIdx], subject.folders[idx]];
      subject.folders.forEach((f, i) => { f.order = i + 1; });
      resultIdx = swapIdx;
      details.push(`Move ${b.data.direction}: ${movedName}`);
    }
  }

  await saveContent(c);
  await audit({
    action: "folders.update",
    username: s.username,
    target: `${b.data.subject}/${b.data.folder}`,
    after: details.length ? details : [subject.folders[resultIdx].name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ folder: subject.folders[resultIdx] });
}
