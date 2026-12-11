import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getSession } from "@/lib/auth";
import { getContent, getYears, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  year: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  nameAr: z.string().trim().max(120).optional(),
});

const deleteSchema = z.object({
  subject: z.string().min(1),
});

const patchSchema = z.object({
  subject: z.string().min(1),
  image: z.string().trim().max(2000),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!getYears(c).some((y) => y.slug === b.data.year)) {
    return NextResponse.json({ error: "Invalid year" }, { status: 400 });
  }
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
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const idx = c.subjects.findIndex((x) => x.slug === b.data.subject);
  if (idx === -1) return NextResponse.json({ error: "Subject not found" }, { status: 404 });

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
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });

  subject.image = b.data.image;
  await saveContent(c);
  await audit({
    action: "subjects.banner",
    username: s.username,
    target: subject.slug,
    after: [subject.image || "(cleared)"],
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });
  revalidatePath("/", "layout");
  return NextResponse.json({ subject });
}
