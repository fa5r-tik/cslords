import { NextResponse } from "next/server";
import { isSafeHttpUrl } from "@/lib/auth";
import { getContent } from "@/lib/content";
import { record } from "@/lib/track";

export async function GET(req: Request, { params }: { params: { fileId: string } }) {
  const mode = new URL(req.url).searchParams.get("mode");
  const { subjects } = await getContent();
  for (const s of subjects) {
    for (const f of s.folders) {
      const file = f.files.find((x) => x.id === params.fileId);
      if (file) {
        const target = mode === "view" ? file.url : file.download || file.url;
        if (!isSafeHttpUrl(target)) {
          return NextResponse.redirect(new URL("/404", req.url), 302);
        }
        const res = NextResponse.redirect(target, 302);
        // Only logs click and refreshes device cookie if user explicitly consented
        await record(
          req,
          { type: "file_click", path: `/s/${s.slug}/${f.slug}` },
          { subject: s.name, folder: f.name, file: file.name },
          res
        );
        return res;
      }
    }
  }
  return NextResponse.redirect(new URL("/404", req.url), 302);
}
