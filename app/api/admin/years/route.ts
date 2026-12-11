import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, getSession } from "@/lib/auth";
import { DEFAULT_YEARS, getContent, saveContent, slugify } from "@/lib/content";

const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  nameAr: z.string().trim().max(100).optional(),
});

const deleteSchema = z.object({
  year: z.string().min(1),
});

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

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
  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const c = await getContent();
  if (!c.years?.length) c.years = [...DEFAULT_YEARS];

  const idx = c.years.findIndex((y) => y.slug === b.data.year);
  if (idx === -1) return NextResponse.json({ error: "Year not found" }, { status: 404 });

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
