import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, hasScope } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";
import { getContent, getYears, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  year: z.string().min(1),
  section: z.string().optional(),
  name: z.string().trim().min(1).max(120),
  nameAr: z.string().trim().max(120).optional(),
});

const deleteSchema = z.object({
  subject: z.string().min(1),
});

const patchSchema = z.object({
  subject: z.string().min(1),
  image: z.string().trim().max(2000).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  nameAr: z.string().trim().max(120).optional(),
  year: z.string().min(1).optional(),
  section: z.string().nullable().optional(),
  direction: z.enum(["up", "down"]).optional(),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!perms.canManageSubjects || !perms.canAdd || !hasScope(perms, b.data.year)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const c = await getContent();
  if (!getYears(c).some((y) => y.slug === b.data.year)) {
    return NextResponse.json({ error: "Invalid year" }, { status: 400 });
  }

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "subjects.add",
    endpoint: "/api/admin/subjects",
    method: "POST",
    payload: b.data,
    summary: `إضافة مادة "${b.data.name}" في ${b.data.year}`,
  });
  if (queued) return queued;

  const baseSlug = slugify(b.data.name) || "subject";
  let slug = baseSlug;
  let counter = 2;
  while (c.subjects.some((x) => x.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const maxOrder = c.subjects.reduce((m, x) => Math.max(m, x.order), 0);
  const subject = {
    id: crypto.randomUUID(),
    slug,
    name: b.data.name,
    ...(b.data.nameAr ? { nameAr: b.data.nameAr } : {}),
    year: b.data.year,
    ...(b.data.section ? { section: b.data.section } : {}),
    image: "",
    order: maxOrder + 1,
    folders: [
      { id: crypto.randomUUID(), slug: "lecture", name: "Lecture", order: 1, files: [] },
      { id: crypto.randomUUID(), slug: "lab", name: "Lab", order: 2, files: [] },
    ],
  };

  c.subjects.push(subject);
  await saveContent(c);
  await audit({
    action: "subjects.add",
    username: s.username,
    target: b.data.year,
    after: [subject.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ subject });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (!perms.canManageSubjects || !perms.canDelete) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const idx = c.subjects.findIndex((x) => x.slug === b.data.subject);
  if (idx === -1) return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  if (!hasScope(perms, c.subjects[idx].year, c.subjects[idx].slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "subjects.delete",
    endpoint: "/api/admin/subjects",
    method: "DELETE",
    payload: b.data,
    summary: `حذف مادة "${c.subjects[idx].name}"`,
  });
  if (queued) return queued;

  const [removed] = c.subjects.splice(idx, 1);
  await saveContent(c);
  await audit({
    action: "subjects.delete",
    username: s.username,
    target: removed.year || "year-1",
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

  if (b.data.image) {
    try {
      const u = new URL(b.data.image);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return NextResponse.json({ error: "Invalid image URL" }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid image URL" }, { status: 400 });
    }
  }

  const c = await getContent();
  c.subjects.sort((a, b) => a.order - b.order);
  const idx = c.subjects.findIndex((x) => x.slug === b.data.subject);
  if (idx === -1) return NextResponse.json({ error: "Subject not found" }, { status: 404 });

  const subject = c.subjects[idx];
  if (!hasScope(perms, subject.year, subject.slug)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "subjects.update",
    endpoint: "/api/admin/subjects",
    method: "PATCH",
    payload: b.data,
    summary: `تعديل مادة "${subject.name}"`,
  });
  if (queued) return queued;

  const details: string[] = [];
  if (b.data.image !== undefined && b.data.image !== subject.image) {
    subject.image = b.data.image;
    details.push(b.data.image ? "Updated banner" : "Cleared banner");
  }
  if (b.data.name !== undefined) {
    if (b.data.name !== subject.name) details.push(`Rename: ${subject.name} -> ${b.data.name}`);
    subject.name = b.data.name;
  }
  if (b.data.nameAr !== undefined) {
    subject.nameAr = b.data.nameAr || undefined;
    details.push(`AR: ${b.data.nameAr || "(cleared)"}`);
  }
  if (b.data.year !== undefined) {
    if (b.data.year !== subject.year) details.push(`Year: ${b.data.year}`);
    subject.year = b.data.year;
  }
  if (b.data.section !== undefined) {
    if (b.data.section) {
      subject.section = b.data.section;
      details.push(`Section: ${b.data.section}`);
    } else {
      delete subject.section;
      details.push("Cleared section");
    }
  }

  if (b.data.direction) {
    const yearSubs = c.subjects.filter((x) => (x.year || "year-1") === (subject.year || "year-1"));
    const yIdx = yearSubs.findIndex((x) => x.slug === subject.slug);
    const swapYIdx = b.data.direction === "up" ? yIdx - 1 : yIdx + 1;
    if (swapYIdx >= 0 && swapYIdx < yearSubs.length) {
      const other = yearSubs[swapYIdx];
      const tmp = subject.order;
      subject.order = other.order;
      other.order = tmp;
      if (subject.order === other.order) {
        subject.order = b.data.direction === "up" ? tmp - 1 : tmp + 1;
      }
      details.push(`Move ${b.data.direction}: ${subject.name}`);
    }
  }

  await saveContent(c);
  await audit({
    action: "subjects.update",
    username: s.username,
    target: subject.slug,
    after: details.length ? details : [subject.name],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ subject });
}
