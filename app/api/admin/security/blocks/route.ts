import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, getPermissions, getSession } from "@/lib/auth";
import { maybeQueueApproval } from "@/lib/approvals";

export const dynamic = "force-dynamic";

const banSchema = z.object({
  ip: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[0-9a-fA-F:.]+$/, "Invalid IP address format"),
  reason: z.string().trim().max(300).optional(),
  durationMinutes: z.number().int().min(5).max(525600).nullable().optional(),
});

const unbanSchema = z.object({
  ip: z.string().trim().min(3).max(64),
});

const sbHdr = (prefer?: string): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !perms.canViewLogs) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = process.env.SUPABASE_URL;
  if (!url) return NextResponse.json({ blocks: [] });
  const r = await fetch(`${url}/rest/v1/blocked_ips?active=eq.true&order=updated_at.desc`, {
    headers: sbHdr(),
    cache: "no-store",
  });
  if (!r.ok) return NextResponse.json({ blocks: [] });
  const rows = (await r.json()) as Array<{ expires_at?: string | null }>;
  const now = Date.now();
  return NextResponse.json({
    blocks: rows.filter((b) => !b.expires_at || new Date(b.expires_at).getTime() > now),
  });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !(perms.canViewLogs && perms.canEdit)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const b = banSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid IP address" }, { status: 400 });

  const requesterIp = clientIp(req.headers);
  if (b.data.ip === "127.0.0.1" || b.data.ip === "::1" || (requesterIp !== "unknown" && b.data.ip === requesterIp)) {
    return NextResponse.json({ error: "Cannot block localhost or your current IP" }, { status: 400 });
  }

  const url = process.env.SUPABASE_URL;
  if (!url) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "security.ban-ip",
    endpoint: "/api/admin/security/blocks",
    method: "POST",
    payload: b.data,
    summary: `حظر IP (${b.data.ip})${b.data.reason ? ` — ${b.data.reason}` : ""}`,
  });
  if (queued) return queued;

  const expiresAt =
    typeof b.data.durationMinutes === "number"
      ? new Date(Date.now() + b.data.durationMinutes * 60_000).toISOString()
      : null;

  const r = await fetch(`${url}/rest/v1/blocked_ips`, {
    method: "POST",
    headers: sbHdr("resolution=merge-duplicates,return=representation"),
    body: JSON.stringify([
      {
        ip: b.data.ip,
        reason: b.data.reason || "Blocked manually from security panel",
        blocked_by: s.username,
        active: true,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
    ]),
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to block IP" }, { status: 500 });

  await audit({
    action: "security.ban-ip",
    username: s.username,
    target: b.data.ip,
    after: [b.data.reason || "Manual block", expiresAt ? `Until ${expiresAt}` : "Permanent"],
    ip: requesterIp,
    ua: req.headers.get("user-agent"),
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const perms = await getPermissions(s);
  if (s.role !== "owner" && !(perms.canViewLogs && perms.canEdit)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const b = unbanSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid IP address" }, { status: 400 });

  const url = process.env.SUPABASE_URL;
  if (!url) return NextResponse.json({ error: "Database not configured" }, { status: 500 });

  const queued = await maybeQueueApproval(req, s, perms, {
    action: "security.unban-ip",
    endpoint: "/api/admin/security/blocks",
    method: "DELETE",
    payload: b.data,
    summary: `فك حظر IP (${b.data.ip})`,
  });
  if (queued) return queued;

  const r = await fetch(`${url}/rest/v1/blocked_ips?ip=eq.${encodeURIComponent(b.data.ip)}`, {
    method: "PATCH",
    headers: sbHdr(),
    body: JSON.stringify({ active: false, updated_at: new Date().toISOString() }),
  });

  if (!r.ok) return NextResponse.json({ error: "Failed to unban IP" }, { status: 500 });

  await audit({
    action: "security.unban-ip",
    username: s.username,
    target: b.data.ip,
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });

  return NextResponse.json({ ok: true });
}
