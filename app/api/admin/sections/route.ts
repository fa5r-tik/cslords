import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession, hasScope } from "@/lib/auth";
import { getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  year: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  nameAr: z.string().trim().max(120).optional(),
  author: z.string().trim().max(120).optional(),
});

const patchSchema = z.object({
  year: z.string().min(1),
  section: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  nameAr: z.string().trim().max(120).optional(),
  author: z.string().trim().max(120).optional(),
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
  if (!c.sections) c.sections = [];

  const baseSlug = slugify(b.data.name) || "section";
  let slug = baseSlug;
  let counter = 2;
  while (c.sections.some((x) => x.year === b.data.year && x.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const maxOrder = c.sections.filter((x) => x.year === b.data.year).reduce((m, x) => Math.max(m, x.order), 0);
  const section = {
    id: crypto.randomUUID(),
    slug,
    name: b.data.name,
    ...(b.data.nameAr ? { nameAr: b.data.nameAr } : {}),
    ...(b.data.author ? { author: b.data.author } : {}),
    year: b.data.year,
    order: maxOrder + 1,
  };
  c.sections.push(section);
  await saveContent(c);
  await audit({ action: "sections.add", username: s.username, target: `${b.data.year}/${section.slug}`, after: [section.name], ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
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
  if (!c.sections) c.sections = [];
  const yearSecs = c.sections.filter((x) => x.year === b.data.year).sort((a, b) => a.order - b.order);
  const idx = yearSecs.findIndex((x) => x.slug === b.data.section);
  if (idx === -1) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  const sec = yearSecs[idx];
  if (b.data.name !== undefined) sec.name = b.data.name;
  if (b.data.nameAr !== undefined) sec.nameAr = b.data.nameAr || undefined;
  if (b.data.author !== undefined) sec.author = b.data.author || undefined;

  if (b.data.direction) {
    const swapIdx = b.data.direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < yearSecs.length) {
      const other = yearSecs[swapIdx];
      const tmp = sec.order;
      sec.order = other.order;
      other.order = tmp;
      if (sec.order === other.order) sec.order = b.data.direction === "up" ? tmp - 1 : tmp + 1;
    }
  }

  await saveContent(c);
  await audit({ action: "sections.update", username: s.username, target: `${b.data.year}/${b.data.section}`, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ section: sec });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (!perms.canDelete || !hasScope(perms, b.data.year)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const c = await getContent();
  if (!c.sections) c.sections = [];
  const idx = c.sections.findIndex((x) => x.year === b.data.year && x.slug === b.data.section);
  if (idx === -1) return NextResponse.json({ error: "Section not found" }, { status: 404 });

  const [removed] = c.sections.splice(idx, 1);
  // Clear section on subjects that were in this section
  c.subjects.forEach((sub) => {
    if ((sub.year || "year-1") === b.data.year && sub.section === removed.slug) {
      delete sub.section;
    }
  });

  await saveContent(c);
  await audit({ action: "sections.delete", username: s.username, target: `${b.data.year}/${removed.slug}`, after: [removed.name], ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  revalidatePath("/", "layout");
  return NextResponse.json({ deleted: removed.slug });
}
