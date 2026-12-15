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

const supabase: Adapter = {
  async read<T>(name: string, fallback: T) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;
    if (!url || !key) return fallback;
    const r = await fetch(`${url}/rest/v1/app_store?key=eq.${encodeURIComponent(name)}&select=data`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    if (!r.ok) return fallback;
    const rows = (await r.json()) as { data: T }[];
    return rows.length ? rows[0].data : fallback;
  },
  async write(name, data) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_KEY;
    if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_KEY");
    const r = await fetch(`${url}/rest/v1/app_store?on_conflict=key`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({ key: name, data, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error(`Supabase write failed: ${r.status}`);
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
  const name = `visit-log-${new Date().toISOString().slice(0, 7)}.json`;
  try {
    const cur = await storage.read<unknown[]>(name, []);
    await storage.write(name, [...cur, ...batch]);
  } catch { buf.unshift(...batch); } finally { flushing = false; }
}
export function logVisit(entry: Record<string, unknown>) {
  buf.push({ ts: new Date().toISOString(), ...entry });
  if (timer) { clearTimeout(timer); timer = null; }
  void flushVisits();
}
