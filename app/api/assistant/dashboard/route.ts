import { NextResponse } from "next/server";
import { buildStudentOverview } from "@/lib/assistant-store";
import { getGeminiConfig } from "@/lib/ai/gemini";
import { attachStudentCookie, getOrCreateStudentIdentity } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const { studentId, newCookieToken } = await getOrCreateStudentIdentity();
  const [overview, ai] = await Promise.all([
    buildStudentOverview(studentId),
    Promise.resolve(getGeminiConfig()),
  ]);

  return attachStudentCookie(
    NextResponse.json({
      overview,
      aiAvailable: ai.configured,
      model: ai.model,
    }),
    newCookieToken
  );
}
