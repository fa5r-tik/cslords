import { NextResponse } from "next/server";
import { getContent } from "@/lib/content";
import { record } from "@/lib/track";
export async function GET(req: Request, { params }: { params: { fileId: string } }) {
  const { subjects } = await getContent();
  for (const s of subjects) for (const f of s.folders) {
    const file = f.files.find((x) => x.id === params.fileId);
    if (file) {
      await record(req, { type: "file_click", path: `/s/${s.slug}/${f.slug}` }, { subject: s.name, folder: f.name, file: file.name });
      return NextResponse.redirect(file.download || file.url, 302);
    }
  }
  return NextResponse.redirect(new URL("/404", req.url), 302);
}
