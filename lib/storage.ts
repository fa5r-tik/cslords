import fs from "fs/promises";
import path from "path";

export interface Adapter {
  read<T>(name: string, fallback: T): Promise<T>;
  write(name: string, data: unknown): Promise<void>;
}

const local: Adapter = {
  async read<T>(name: string, fallback: T) {
    try { return JSON.parse(await fs.readFile(path.join(process.cwd(), "data", name), "utf8")) as T; }
    catch { return fallback; }
  },
  async write(name, data) {
    await fs.writeFile(path.join(process.cwd(), "data", name), JSON.stringify(data, null, 2));
  },
};

const api = (name: string) =>
  `https://api.github.com/repos/${process.env.GITHUB_REPO}/contents/${process.env.GITHUB_DATA_PATH || "data"}/${name}`;
const hdr = (raw = false) => ({
  Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
});
const ref = () => `ref=${encodeURIComponent(process.env.GITHUB_BRANCH || "data")}`;

const github: Adapter = {
  async read<T>(name: string, fallback: T) {
    const r = await fetch(`${api(name)}?${ref()}`, { headers: hdr(true), cache: "no-store" });
    if (!r.ok) return fallback;
    return (await r.json()) as T;
  },
  async write(name, data) {
    const body = Buffer.from(JSON.stringify(data, null, 2)).toString("base64");
    for (let i = 0; i < 4; i++) {
      const head = await fetch(`${api(name)}?${ref()}`, { headers: hdr(), cache: "no-store" });
      const sha = head.ok ? (await head.json()).sha : undefined;
      const put = await fetch(api(name), {
        method: "PUT", headers: hdr(),
        body: JSON.stringify({ message: `data: update ${name}`, content: body, sha, branch: process.env.GITHUB_BRANCH || "data" }),
      });
      if (put.ok) return;
      if (put.status !== 409 && put.status !== 422) throw new Error(`GitHub write failed: ${put.status}`);
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
    throw new Error("GitHub write conflict after retries");
  },
};

const sbHdr = (prefer?: string): Record<string, string> => ({
  apikey: process.env.SUPABASE_KEY || "",
  Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});
const sbUrl = (p: string) => `${process.env.SUPABASE_URL}/rest/v1/${p}`;

async function sbGet<T>(p: string): Promise<T | null> {
  const r = await fetch(sbUrl(p), { headers: sbHdr(), cache: "no-store" });
  if (!r.ok) return null;
  return (await r.json()) as T;
}

async function sbPost(table: string, rows: unknown[], prefer = "resolution=merge-duplicates") {
  if (!rows.length) return;
  const r = await fetch(sbUrl(table), { method: "POST", headers: sbHdr(prefer), body: JSON.stringify(rows) });
  if (!r.ok) throw new Error(`Supabase ${table} write failed: ${r.status}`);
}

const supabase: Adapter = {
  async read<T>(name: string, fallback: T) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return fallback;
    if (name === "content.json") {
      const [years, sections, subjects, folders, files, staff] = await Promise.all([
        sbGet<any[]>("years?order=sort_order.asc"),
        sbGet<any[]>("sections?order=sort_order.asc"),
        sbGet<any[]>("subjects?order=sort_order.asc"),
        sbGet<any[]>("folders?order=sort_order.asc"),
        sbGet<any[]>("files?order=sort_order.asc"),
        sbGet<any[]>("staff_emails?select=*"),
      ]);
      if (!years || !subjects) return fallback;
      const mappedYears = years.map((y) => ({
        slug: y.slug,
        name: y.name,
        ...(y.name_ar ? { nameAr: y.name_ar } : {}),
        order: y.sort_order,
        sections: (sections || [])
          .filter((s) => s.year_slug === y.slug)
          .map((s) => ({ id: s.id, slug: s.slug, name: s.name, ...(s.name_ar ? { nameAr: s.name_ar } : {}), order: s.sort_order })),
      }));
      const mappedSubjects = subjects.map((sub) => ({
        id: sub.id,
        slug: sub.slug,
        name: sub.name,
        ...(sub.name_ar ? { nameAr: sub.name_ar } : {}),
        year: sub.year_slug,
        ...(sub.section_slug ? { section: sub.section_slug } : {}),
        image: sub.image || "",
        order: sub.sort_order,
        folders: (folders || [])
          .filter((f) => f.subject_id === sub.id)
          .map((f) => ({
            id: f.id,
            slug: f.slug,
            name: f.name,
            order: f.sort_order,
            files: (files || [])
              .filter((fl) => fl.folder_id === f.id)
              .map((fl) => ({
                id: fl.id,
                name: fl.name,
                url: fl.url,
                ...(fl.download ? { download: fl.download } : {}),
                type: fl.type,
                description: fl.description || "",
                createdAt: fl.created_at,
              })),
          })),
      }));
      return {
        years: mappedYears,
        subjects: mappedSubjects,
        ...(staff?.length ? { staffEmails: staff } : {}),
      } as T;
    }
    if (name === "users.json") {
      const rows = await sbGet<any[]>("admins?order=created_at.asc");
      if (!rows) return fallback;
      return {
        admins: rows.map((a) => ({
          id: a.id,
          username: a.username,
          passwordHash: a.password_hash,
          role: a.role,
          ...(a.permissions ? { permissions: a.permissions } : {}),
          createdAt: a.created_at,
          disabled: a.disabled,
        })),
      } as T;
    }
    if (name === "audit-log.json") {
      const rows = await sbGet<any[]>("audit_logs?order=ts.asc&limit=500");
      if (!rows) return fallback;
      return rows.map((x) => ({ ts: x.ts, action: x.action, username: x.username, target: x.target, after: x.after_data, ip: x.ip, ua: x.ua })) as T;
    }
    if (name.startsWith("visit-log-")) {
      const rows = await sbGet<any[]>("visit_logs?order=ts.asc&limit=1000");
      if (!rows) return fallback;
      return rows.map((x) => ({ ts: x.ts, type: x.type, path: x.path, subject: x.subject, folder: x.folder, file: x.file, ip: x.ip, ua: x.ua })) as T;
    }
    return fallback;
  },
  async write(name, data: any) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) throw new Error("Missing SUPABASE_URL or SUPABASE_KEY");
    if (name === "content.json") {
      const years = data.years || [];
      await fetch(sbUrl("years?slug=neq.__none__"), { method: "DELETE", headers: sbHdr() });
      await sbPost("years", years.map((y: any) => ({ slug: y.slug, name: y.name, name_ar: y.nameAr || null, sort_order: y.order || 0 })));
      const sections = years.flatMap((y: any) => (y.sections || []).map((s: any) => ({ id: s.id, year_slug: y.slug, slug: s.slug, name: s.name, name_ar: s.nameAr || null, sort_order: s.order || 0 })));
      await sbPost("sections", sections);
      const subjects = (data.subjects || []).map((s: any) => ({ id: s.id, slug: s.slug, year_slug: s.year || "year-1", section_slug: s.section || null, name: s.name, name_ar: s.nameAr || null, image: s.image || "", sort_order: s.order || 0 }));
      await sbPost("subjects", subjects);
      const folders = (data.subjects || []).flatMap((s: any) => (s.folders || []).map((f: any) => ({ id: f.id, subject_id: s.id, slug: f.slug, name: f.name, sort_order: f.order || 0 })));
      await sbPost("folders", folders);
      const files = (data.subjects || []).flatMap((s: any) => (s.folders || []).flatMap((f: any) => (f.files || []).map((fl: any, i: number) => ({ id: fl.id, folder_id: f.id, name: fl.name, url: fl.url, download: fl.download || null, type: fl.type || "other", description: fl.description || "", sort_order: i + 1, created_at: fl.createdAt || new Date().toISOString() }))));
      await sbPost("files", files);
      if (Array.isArray(data.staffEmails)) {
        await fetch(sbUrl("staff_emails?id=neq.__none__"), { method: "DELETE", headers: sbHdr() });
        await sbPost("staff_emails", data.staffEmails);
      }
      return;
    }
    if (name === "users.json") {
      await fetch(sbUrl("admins?id=neq.__none__"), { method: "DELETE", headers: sbHdr() });
      await sbPost("admins", (data.admins || []).map((a: any) => ({ id: a.id, username: a.username, password_hash: a.passwordHash, role: a.role, permissions: a.permissions || null, disabled: !!a.disabled, created_at: a.createdAt || new Date().toISOString() })));
      return;
    }
    if (name === "audit-log.json" && Array.isArray(data) && data.length) {
      const last = data[data.length - 1];
      await sbPost("audit_logs", [{ ts: last.ts || new Date().toISOString(), action: last.action || "action", username: last.username || null, target: last.target || null, after_data: last.after || null, ip: last.ip || null, ua: last.ua || null }], "return=minimal");
      return;
    }
  },
};

export const storage: Adapter =
  process.env.STORAGE_MODE === "supabase"
    ? supabase
    : process.env.STORAGE_MODE === "github"
    ? github
    : local;

// ---- Batched visit log, rotated monthly (visit-log-YYYY-MM.json) ----
const buf: unknown[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
export async function flushVisits() {
  if (flushing || !buf.length) return;
  flushing = true;
  const batch = buf.splice(0, buf.length);
  try {
    if (process.env.STORAGE_MODE === "supabase" && process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
      await sbPost(
        "visit_logs",
        batch.map((x: any) => ({ ts: x.ts || new Date().toISOString(), type: x.type || "page_view", path: x.path || null, subject: x.subject || null, folder: x.folder || null, file: x.file || null, ip: x.ip || null, ua: x.ua || null })),
        "return=minimal"
      );
    } else {
      const name = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
      const cur = await storage.read<unknown[]>(name, []);
      await storage.write(name, [...cur, ...batch]);
    }
  } catch { buf.unshift(...batch); } finally { flushing = false; }
}
export function logVisit(entry: Record<string, unknown>) {
  buf.push({ ts: new Date().toISOString(), ...entry });
  if (timer) { clearTimeout(timer); timer = null; }
  void flushVisits();
}
