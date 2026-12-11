import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getSession } from "@/lib/auth";
import { getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  subject: z.string().min(1),
  name: z.string().trim().min(1).max(100),
});

const deleteSchema = z.object({
  subject: z.string().min(1),
  folder: z.string().min(1),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });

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
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  const subject = c.subjects.find((x) => x.slug === b.data.subject);
  if (!subject) return NextResponse.json({ error: "Subject not found" }, { status: 404 });

  const idx = subject.folders.findIndex((f) => f.slug === b.data.folder);
  if (idx === -1) return NextResponse.json({ error: "Category not found" }, { status: 404 });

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
