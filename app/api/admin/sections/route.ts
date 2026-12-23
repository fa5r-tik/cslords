import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, hasScope } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { DEFAULT_YEARS, getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  year: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  nameAr: z.string().trim().max(100).optional(),
});

const patchSchema = z.object({
  year: z.string().min(1),
  section: z.string().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  nameAr: z.string().trim().max(100).optional(),
  direction: z.enum(["up", "down"]).optional(),
});

const deleteSchema = z.object({
  year: z.string().min(1),
  section: z.string().min(1),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!perms.canAdd || !hasScope(perms, b.data.year)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];
  const year = c.years.find((y) => y.slug === b.data.year);
  if (!year) return NextResponse.json({ error: "Year not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "sections.add",
    endpoint: "/api/admin/sections",
    method: "POST",
    payload: b.data,
    summary: `إضافة قسم "${b.data.name}" في ${year.name}`,
  });
  if (queued) return queued;

  if (!year.sections) year.sections = [];
  const baseSlug = slugify(b.data.name) || "section";
  let slug = baseSlug;
  let counter = 2;
  while (year.sections.some((sec) => sec.slug === slug)) slug = `${baseSlug}-${counter++}`;

  const maxOrder = year.sections.reduce((m, sec) => Math.max(m, sec.order), 0);
  const section = {
    id: crypto.randomUUID(),
    slug,
    name: b.data.name,
    ...(b.data.nameAr ? { nameAr: b.data.nameAr } : {}),
    order: maxOrder + 1,
  };
  year.sections.push(section);
  await saveContent(c);
  await audit({ action: "sections.add", username: s.username, target: `${year.slug}/${section.slug}`, after: [section.name], ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ section });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!perms.canEdit || !hasScope(perms, b.data.year)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];
  const year = c.years.find((y) => y.slug === b.data.year);
  if (!year?.sections?.length) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  year.sections.sort((a, b) => a.order - b.order);
  const idx = year.sections.findIndex((sec) => sec.slug === b.data.section);
  if (idx === -1) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "sections.update",
    endpoint: "/api/admin/sections",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل قسم "${year.sections[idx].name}" في ${year.name}`,
  });
  if (queued) return queued;

  const details: string[] = [];
  let resultIdx = idx;
  if (b.data.name !== undefined) {
    if (b.data.name !== year.sections[idx].name) details.push(`Rename: ${year.sections[idx].name} -> ${b.data.name}`);
    year.sections[idx].name = b.data.name;
  }
  if (b.data.nameAr !== undefined) {
    year.sections[idx].nameAr = b.data.nameAr || undefined;
    details.push(`AR: ${b.data.nameAr || "(cleared)"}`);
  }

  if (b.data.direction) {
    const swapIdx = b.data.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < year.sections.length) {
      const movedName = year.sections[idx].name;
      [year.sections[idx], year.sections[swapIdx]] = [year.sections[swapIdx], year.sections[idx]];
      year.sections.forEach((sec, i) => { sec.order = i + 1; });
      resultIdx = swapIdx;
      details.push(`Move ${b.data.direction}: ${movedName}`);
    }
  }

  await saveContent(c);
  await audit({
    action: "sections.update",
    username: s.username,
    target: `${year.slug}/${b.data.section}`,
    after: details.length ? details : [year.sections[resultIdx].name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ section: year.sections[resultIdx] });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!perms.canDelete || !hasScope(perms, b.data.year)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];
  const year = c.years.find((y) => y.slug === b.data.year);
  if (!year?.sections?.length) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  const idx = year.sections.findIndex((sec) => sec.slug === b.data.section);
  if (idx === -1) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "sections.delete",
    endpoint: "/api/admin/sections",
    method: "DELETE",
    payload: b.data,
    summary: `حذف قسم "${year.sections[idx].name}" من ${year.name}`,
  });
  if (queued) return queued;

  const [removed] = year.sections.splice(idx, 1);
  // Unassign section from any subjects that were in it
  c.subjects.forEach((sub) => {
    if ((sub.year || "year-1") === year.slug && sub.section === removed.slug) {
      delete sub.section;
    }
  });

  await saveContent(c);
  await audit({ action: "sections.delete", username: s.username, target: `${year.slug}/${removed.slug}`, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ deleted: removed.slug });
}
