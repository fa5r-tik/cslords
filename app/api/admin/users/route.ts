import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { audit, clientIp, getSession, type Admin } from "@/lib/auth";
import { storage } from "@/lib/storage";

const permsSchema = z.object({
  years: z.array(z.string()).default(["*"]),
  subjects: z.array(z.string()).default(["*"]),
  folders: z.array(z.string()).default(["*"]),
  canAdd: z.boolean().default(true),
  canEdit: z.boolean().default(true),
  canDelete: z.boolean().default(false),
  canManageYears: z.boolean().default(false),
  canManageSubjects: z.boolean().default(false),
  canViewLogs: z.boolean().default(false),
  canManageAnnouncements: z.boolean().default(false),
  canManageStaff: z.boolean().default(false),
  canManageRequests: z.boolean().default(false),
  canViewLeaderboard: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
});

const createSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(4).max(200),
  permissions: permsSchema,
});

const patchSchema = z.object({
  id: z.string().min(1),
  username: z.string().trim().min(2).max(64).optional(),
  disabled: z.boolean().optional(),
  password: z.string().min(4).max(200).refine((v) => v.trim().length >= 4).optional(),
  permissions: permsSchema.optional(),
});

const deleteSchema = z.object({
  id: z.string().min(1),
});

export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = await storage.read<{ admins: Admin[] }>("users.json", { admins: [] });
  return NextResponse.json({
    users: db.admins.map(({ passwordHash: _, ...rest }) => rest),
  });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = createSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const db = await storage.read<{ admins: Admin[] }>("users.json", { admins: [] });
  if (db.admins.some((a) => a.username.toLowerCase() === b.data.username.toLowerCase())) {
    return NextResponse.json({ error: "Username already exists" }, { status: 409 });
  }

  const user: Admin = {
    id: crypto.randomUUID(),
    username: b.data.username,
    passwordHash: await bcrypt.hash(b.data.password, 12),
    role: "editor",
    permissions: b.data.permissions,
    createdAt: new Date().toISOString(),
    disabled: false,
  };
  db.admins.push(user);
  await storage.write("users.json", db);
  await audit({ action: "users.add", username: s.username, target: user.username, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });

  const { passwordHash: _, ...safeUser } = user;
  return NextResponse.json({ user: safeUser });
}

export async function PATCH(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = patchSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const db = await storage.read<{ admins: Admin[] }>("users.json", { admins: [] });
  const user = db.admins.find((a) => a.id === b.data.id);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (user.role === "owner") return NextResponse.json({ error: "Cannot modify owner" }, { status: 400 });

  const oldUsername = user.username;
  if (b.data.username && b.data.username !== user.username) {
    if (db.admins.some((a) => a.id !== user.id && a.username.toLowerCase() === b.data.username!.toLowerCase())) {
      return NextResponse.json({ error: "Username already exists" }, { status: 409 });
    }
    user.username = b.data.username;
  }
  if (b.data.disabled !== undefined) user.disabled = b.data.disabled;
  if (b.data.permissions) user.permissions = b.data.permissions;
  if (b.data.password) user.passwordHash = await bcrypt.hash(b.data.password, 12);

  await storage.write("users.json", db);
  const auditAction =
    b.data.password && !b.data.permissions && b.data.disabled === undefined && !b.data.username
      ? "users.password"
      : "users.update";
  const auditTarget = oldUsername !== user.username ? `${oldUsername} -> ${user.username}` : user.username;
  await audit({ action: auditAction, username: s.username, target: auditTarget, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });

  const { passwordHash: _, ...safeUser } = user;
  return NextResponse.json({ user: safeUser });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const db = await storage.read<{ admins: Admin[] }>("users.json", { admins: [] });
  const idx = db.admins.findIndex((a) => a.id === b.data.id);
  if (idx === -1) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (db.admins[idx].role === "owner") return NextResponse.json({ error: "Cannot delete owner" }, { status: 400 });

  const [removed] = db.admins.splice(idx, 1);
  await storage.write("users.json", db);
  await audit({ action: "users.delete", username: s.username, target: removed.username, ip: clientIp(req.headers), ua: req.headers.get("user-agent") });
  return NextResponse.json({ deleted: removed.id });
}
