import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const open = pathname === "/admin/login" || pathname === "/api/admin/login";
  const isApi = pathname.startsWith("/api/");
  // CSRF: same-origin check on mutating requests (safe parsing prevents malformed Origin crash)
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        const expectedHost = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host");
        if (new URL(origin).host !== expectedHost) {
          return new NextResponse("Bad origin", { status: 403 });
        }
      } catch {
        return new NextResponse("Bad origin", { status: 403 });
      }
    }
  }
  if (open) return NextResponse.next();
  const t = req.cookies.get("admin_session")?.value;
  try {
    if (!t) throw new Error();
    await jwtVerify(t, new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-please-32chars!!"));
    return NextResponse.next();
  } catch {
    return isApi ? NextResponse.json({ error: "Unauthorized" }, { status: 401 }) : NextResponse.redirect(new URL("/admin/login", req.url));
  }
}
export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
