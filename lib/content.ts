import { unstable_cache, revalidateTag } from "next/cache";
import { storage } from "./storage";
import { DEFAULT_STAFF_EMAILS, DEFAULT_YEARS, type Content, type StaffEmail, type YearItem } from "./years";
export type { FileItem, Folder, Subject, YearSection, YearItem, StaffEmail, Content } from "./years";
export { YEARS, DEFAULT_YEARS, DEFAULT_STAFF_EMAILS, getYear } from "./years";

export const getStaffEmails = (c: Content): StaffEmail[] =>
  c.staffEmails?.length ? c.staffEmails : DEFAULT_STAFF_EMAILS;

export const getYears = (c: Content): YearItem[] =>
  [...(c.years?.length ? c.years : DEFAULT_YEARS)].sort((a, b) => a.order - b.order);

const getCachedContent = unstable_cache(
  async () => storage.read<Content>("content.json", { subjects: [] }),
  ["study-hub-content"],
  { revalidate: 60, tags: ["content"] }
);

export const getContent = () => getCachedContent();

export const saveContent = async (c: Content) => {
  const res = await storage.write("content.json", c);
  try {
    revalidateTag("content");
  } catch {
    // Ignore if called outside Next.js request context
  }
  return res;
};

export function parseDrive(raw: string): { url: string; download: string } | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.hostname !== "drive.google.com" && u.hostname !== "docs.google.com") return null;
  const m = u.pathname.match(/\/d\/([\w-]+)/) || [null, u.searchParams.get("id")];
  const id = m[1];
  if (!id) return null;
  return { url: `https://drive.google.com/file/d/${id}/view`, download: `https://drive.google.com/uc?export=download&id=${id}` };
}
export function parseLink(raw: string): { url: string; download?: string } | null {
  const drive = parseDrive(raw);
  if (drive) return drive;
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  return { url: u.toString() };
}
export function fileType(name: string) {
  const e = name.split(".").pop()?.toLowerCase() || "";
  if (e === "pdf") return "pdf";
  if (["doc", "docx"].includes(e)) return "docx";
  if (["ppt", "pptx"].includes(e)) return "pptx";
  if (["zip", "rar", "7z"].includes(e)) return "zip";
  if (["mp4", "mkv", "mov", "webm"].includes(e)) return "video";
  return "other";
}
export const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-|-$/g, "");
