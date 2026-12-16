import { NextResponse } from "next/server";
import { audit, clientIp, type Permissions } from "./auth";
import { storage } from "./storage";

export type ApprovalRequest = {
  id: string;
  requestedBy: string;
  requestedById: string;
  action: string;
  endpoint: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  payload: Record<string, unknown>;
  summary: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
};

const FILE = "approvals.json";

export async function loadApprovals(): Promise<ApprovalRequest[]> {
  const db = await storage.read<{ approvals: ApprovalRequest[] }>(FILE, { approvals: [] });
  return db.approvals || [];
}

export async function saveApprovals(approvals: ApprovalRequest[]) {
  return storage.write(FILE, { approvals: approvals.slice(0, 200) });
}

export async function maybeQueueApproval(
  req: Request,
  session: { id: string; username: string; role: string },
  perms: Permissions,
  info: {
    action: string;
    endpoint: string;
    method: "POST" | "PUT" | "PATCH" | "DELETE";
    payload: Record<string, unknown>;
    summary: string;
  }
): Promise<NextResponse | null> {
  if (session.role === "owner" || !perms.requiresApproval) return null;

  const approvals = await loadApprovals();
  const entry: ApprovalRequest = {
    id: crypto.randomUUID(),
    requestedBy: session.username,
    requestedById: session.id,
    action: info.action,
    endpoint: info.endpoint,
    method: info.method,
    payload: info.payload,
    summary: info.summary,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  approvals.unshift(entry);
  await saveApprovals(approvals);

  await audit({
    action: `approval.queued:${info.action}`,
    username: session.username,
    target: info.summary,
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });

  return NextResponse.json(
    {
      ok: true,
      pendingApproval: true,
      message: "تم إرسال الطلب للمالك للموافقة عليه (Pending Owner Approval)",
    },
    { status: 202 }
  );
}
