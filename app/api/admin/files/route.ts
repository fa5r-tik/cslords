import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, hasScope } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { fileType, getContent, parseLink, saveContent } from "@/lib/content";

const singleSchema = z.object({
  subject: z.string(),
  folder: z.string(),
  name: z.string().trim().min(1).max(200),
  link: z.string().trim().min(1).max(2000),
  description: z.string().trim().max(500).optional(),
});

const bulkSchema = z.object({
  subject: z.string(),
  folder: z.string(),
  lines: z.string().max(20000),
});

const deleteSchema = z.object({
  subject: z.string(),
  folder: z.string(),
  fileId: z.string(),
});

const patchSchema = z.object({
  subject: z.string(),
  folder: z.string(),
  fileId: z.string(),
  name: z.string().trim().min(1).max(200).optional(),
  direction: z.enum(["up", "down"]).optional(),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canAdd) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const raw = await req.json().catch(() => null);
  if (raw && typeof raw === "object") {
    const label = "name" in raw && typeof raw.name === "string" ? raw.name : "bulk files";
    const queued = await maybeQueueApproval(req, s, perms, {
      action: "files.add",
      endpoint: "/api/admin/files",
      method: "POST",
      payload: raw as Record<string, unknown>,
      summary: `Add file(s): ${label} (${(raw as Record<string, unknown>).subject || ""}/${(raw as Record<string, unknown>).folder || ""})`,
    });
    if (queued) return queued;
  }

  // Single file add: { subject, folder, name, link, description? }
  const single = singleSchema.safeParse(raw);
  if (single.success) {
    const c = await getContent();
    const sub = c.subjects.find((x) => x.slug === single.data.subject);
    const folder = sub?.folders.find((x) => x.slug === single.data.folder);
    if (!sub || !folder) return NextResponse.json({ error: "Category not found" }, { status: 404 });
    if (!hasScope(perms, sub.year, sub.slug, folder.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const parsed = parseLink(single.data.link);
    if (!parsed) return NextResponse.json({ error: "Invalid URL (must start with http:// or https://)" }, { status: 400 });

    const file = {
      id: crypto.randomUUID(),
      name: single.data.name,
      url: parsed.url,
      ...(parsed.download ? { download: parsed.download } : {}),
      type: fileType(single.data.name),
      description: single.data.description || "",
      createdAt: new Date().toISOString(),
    };
    folder.files.push(file);
    await saveContent(c);
    await audit({
      action: "files.add",
      username: s.username,
      target: `${single.data.subject}/${single.data.folder}`,
      after: [single.data.name, parsed.url],
      ip: clientIp(req.headers),
      ua: req.headers.get("user-agent"),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({ added: [single.data.name], rejected: [], file });
  }

  // Bulk add: each line is "name | link"
  const b = bulkSchema.safeParse(raw);
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const c = await getContent();
  const sub = c.subjects.find((x) => x.slug === b.data.subject);
  const folder = sub?.folders.find((x) => x.slug === b.data.folder);
  if (!sub || !folder) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  if (!hasScope(perms, sub.year, sub.slug, folder.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const added: string[] = [];
  const rejected: string[] = [];
  for (const line of b.data.lines.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [name, link] = line.split("|").map((x) => x.trim());
    const d = link ? parseLink(link) : null;
    if (!name || !d) {
      rejected.push(line);
      continue;
    }
    folder.files.push({
      id: crypto.randomUUID(),
      name,
      url: d.url,
      ...(d.download ? { download: d.download } : {}),
      type: fileType(name),
      description: "",
      createdAt: new Date().toISOString(),
    });
    added.push(name);
  }
  if (added.length) {
    await saveContent(c);
    await audit({
      action: "files.bulk-add",
      username: s.username,
      target: `${b.data.subject}/${b.data.folder}`,
      after: added,
      ip: clientIp(req.headers),
      ua: req.headers.get("user-agent"),
    });
    revalidatePath("/", "layout");
  }
  return NextResponse.json({ added, rejected });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const sub = c.subjects.find((x) => x.slug === b.data.subject);
  const folder = sub?.folders.find((x) => x.slug === b.data.folder);
  if (!sub || !folder) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  if (!hasScope(perms, sub.year, sub.slug, folder.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const idx = folder.files.findIndex((f) => f.id === b.data.fileId);
  if (idx === -1) return NextResponse.json({ error: "File not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "files.delete",
    endpoint: "/api/admin/files",
    method: "DELETE",
    payload: b.data,
    summary: `حذف ملف "${folder.files[idx].name}" من ${sub.name} / ${folder.name}`,
  });
  if (queued) return queued;

  const [removed] = folder.files.splice(idx, 1);
  await saveContent(c);
  await audit({
    action: "files.delete",
    username: s.username,
    target: `${b.data.subject}/${b.data.folder}`,
    after: [removed.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ deleted: removed.id });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const sub = c.subjects.find((x) => x.slug === b.data.subject);
  const folder = sub?.folders.find((x) => x.slug === b.data.folder);
  if (!sub || !folder) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  if (!hasScope(perms, sub.year, sub.slug, folder.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const idx = folder.files.findIndex((f) => f.id === b.data.fileId);
  if (idx === -1) return NextResponse.json({ error: "File not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "files.update",
    endpoint: "/api/admin/files",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل ملف "${folder.files[idx].name}"${b.data.name ? ` إلى "${b.data.name}"` : ""}${b.data.direction ? ` (تحريك ${b.data.direction})` : ""} في ${sub.name} / ${folder.name}`,
  });
  if (queued) return queued;

  const oldName = folder.files[idx].name;
  const details: string[] = [];
  let resultIdx = idx;

  if (b.data.name !== undefined) {
    folder.files[idx].name = b.data.name;
    folder.files[idx].type = fileType(b.data.name);
    if (b.data.name !== oldName) {
      details.push(`Rename: ${oldName} -> ${b.data.name}`);
    }
  }

  if (b.data.direction) {
    const swapIdx = b.data.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < folder.files.length) {
      const movedName = folder.files[idx].name;
      [folder.files[idx], folder.files[swapIdx]] = [folder.files[swapIdx], folder.files[idx]];
      resultIdx = swapIdx;
      details.push(`Move ${b.data.direction}: ${movedName}`);
    }
  }

  await saveContent(c);
  await audit({
    action: "files.update",
    username: s.username,
    target: `${b.data.subject}/${b.data.folder}`,
    after: details.length ? details : [folder.files[resultIdx].name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ file: folder.files[resultIdx] });
}
