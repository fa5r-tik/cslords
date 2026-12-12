import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const monthKey = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  const [auditLogs, visitLogs] = await Promise.all([
    storage.read<Record<string, unknown>[]>("audit-log.json", []),
    storage.read<Record<string, unknown>[]>(monthKey, []),
  ]);

  return NextResponse.json({
    auditLogs: auditLogs.slice(-100).reverse(),
    visitLogs: visitLogs.slice(-200).reverse(),
  });
}
