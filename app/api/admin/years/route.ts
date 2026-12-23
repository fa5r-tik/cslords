import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { DEFAULT_YEARS, getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  nameAr: z.string().trim().max(100).optional(),
});

const deleteSchema = z.object({
  year: z.string().min(1),
});

const patchSchema = z.object({
  year: z.string().min(1),
  name: z.string().trim().min(1).max(100).optional(),
  nameAr: z.string().trim().max(100).optional(),
  direction: z.enum(["up", "down"]).optional(),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canManageYears || !perms.canAdd) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "years.add",
    endpoint: "/api/admin/years",
    method: "POST",
    payload: b.data,
    summary: `إضافة سنة دراسية "${b.data.name}"`,
  });
  if (queued) return queued;

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];

  const baseSlug = slugify(b.data.name) || "year";
  let slug = baseSlug;
  let counter = 2;
  while (c.years.some((y) => y.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const maxOrder = c.years.reduce((m, y) => Math.max(m, y.order), 0);
  const year = {
    slug,
    name: b.data.name,
    ...(b.data.nameAr ? { nameAr: b.data.nameAr } : {}),
    order: maxOrder + 1,
  };
  c.years.push(year);
  try {
    await saveContent(c);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to save" }, { status: 500 });
  }
  await audit({
    action: "years.add",
    username: s.username,
    target: year.slug,
    after: [year.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ year });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canManageYears || !perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];

  const idx = c.years.findIndex((y) => y.slug === b.data.year);
  if (idx === -1) return NextResponse.json({ error: "Year not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "years.delete",
    endpoint: "/api/admin/years",
    method: "DELETE",
    payload: b.data,
    summary: `حذف سنة دراسية "${c.years[idx].name}"`,
  });
  if (queued) return queued;

  const [removed] = c.years.splice(idx, 1);
  try {
    await saveContent(c);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to save" }, { status: 500 });
  }
  await audit({
    action: "years.delete",
    username: s.username,
    target: removed.slug,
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
  if (!perms.canManageYears || !perms.canEdit) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];
  c.years.sort((a, b) => a.order - b.order);

  const idx = c.years.findIndex((y) => y.slug === b.data.year);
  if (idx === -1) return NextResponse.json({ error: "Year not found" }, { status: 404 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "years.update",
    endpoint: "/api/admin/years",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل سنة دراسية "${c.years[idx].name}"`,
  });
  if (queued) return queued;

  const details: string[] = [];
  let resultIdx = idx;
  if (b.data.name !== undefined) {
    if (b.data.name !== c.years[idx].name) details.push(`Rename: ${c.years[idx].name} -> ${b.data.name}`);
    c.years[idx].name = b.data.name;
  }
  if (b.data.nameAr !== undefined) {
    c.years[idx].nameAr = b.data.nameAr || undefined;
    details.push(`AR: ${b.data.nameAr || "(cleared)"}`);
  }

  if (b.data.direction) {
    const swapIdx = b.data.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < c.years.length) {
      const movedName = c.years[idx].name;
      [c.years[idx], c.years[swapIdx]] = [c.years[swapIdx], c.years[idx]];
      c.years.forEach((y, i) => { y.order = i + 1; });
      resultIdx = swapIdx;
      details.push(`Move ${b.data.direction}: ${movedName}`);
    }
  }

  try {
    await saveContent(c);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to save" }, { status: 500 });
  }
  await audit({
    action: "years.update",
    username: s.username,
    target: b.data.year,
    after: details.length ? details : [c.years[resultIdx].name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ year: c.years[resultIdx] });
}
