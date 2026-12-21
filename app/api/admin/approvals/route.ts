import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, clientIp, getSession } from "@/lib/auth";
import { loadApprovals, saveApprovals } from "@/lib/approvals";
import { signInternalRequest } from "@/lib/geo";

const decisionSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
});

export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const approvals = await loadApprovals();
  return NextResponse.json({ approvals });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = decisionSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const approvals = await loadApprovals();
  const idx = approvals.findIndex((a) => a.id === b.data.id);
  if (idx === -1) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const item = approvals[idx];
  if (item.status !== "pending") {
    return NextResponse.json({ error: "Already reviewed" }, { status: 400 });
  }

  if (b.data.decision === "approve") {
    const origin = new URL(req.url).origin;
    const cookie = req.headers.get("cookie") || "";
    const internalSig = await signInternalRequest();
    const execRes = await fetch(`${origin}${item.endpoint}`, {
      method: item.method,
      headers: {
        "Content-Type": "application/json",
        cookie,
        "x-cslords-internal": internalSig,
      },
      body: JSON.stringify(item.payload),
    });

    if (!execRes.ok) {
      const err = await execRes.json().catch(() => ({ error: "Execution failed" }));
      return NextResponse.json({ error: err.error || "Execution failed" }, { status: execRes.status });
    }
  }

  approvals[idx] = {
    ...item,
    status: b.data.decision === "approve" ? "approved" : "rejected",
    reviewedBy: s.username,
    reviewedAt: new Date().toISOString(),
  };
  await saveApprovals(approvals);

  await audit({
    action: `approval.${b.data.decision}`,
    username: s.username,
    target: `${item.requestedBy}: ${item.summary}`,
    ip: clientIp(req.headers),
    ua: req.headers.get("user-agent"),
  });

  return NextResponse.json({ ok: true, approvals });
}
