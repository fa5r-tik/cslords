import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

const STUDENT_COOKIE = "cslords_student";
const uuidSchema = z.string().uuid();

function getSecretKey() {
  return new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!");
}

export async function signStudentToken(studentId: string): Promise<string> {
  return new SignJWT({ role: "student" })
    .setSubject(studentId)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(getSecretKey());
}

export async function verifyStudentToken(token?: string | null): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const sub = uuidSchema.safeParse(payload.sub);
    return sub.success ? sub.data : null;
  } catch {
    return null;
  }
}

export async function getVerifiedStudentId(): Promise<string | null> {
  const token = cookies().get(STUDENT_COOKIE)?.value;
  return verifyStudentToken(token);
}

export async function getOrCreateStudentIdentity(): Promise<{ studentId: string; newCookieToken?: string }> {
  const existing = await getVerifiedStudentId();
  if (existing) return { studentId: existing };
  const studentId = crypto.randomUUID();
  const newCookieToken = await signStudentToken(studentId);
  return { studentId, newCookieToken };
}

export function attachStudentCookie(res: NextResponse, token?: string) {
  if (!token) return res;
  res.cookies.set(STUDENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return res;
}
