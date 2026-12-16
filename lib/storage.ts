export interface Adapter {
  read<T>(name: string, fallback: T): Promise<T>;
  write(name: string, data: unknown): Promise<void>;
}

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

export const storage: Adapter = {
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
    if (name === "approvals.json") {
      const rows = await sbGet<any[]>("audit_logs?action=eq.__approvals_store__&order=ts.desc&limit=1");
      return (rows?.[0]?.after_data || fallback) as T;
    }
    if (name === "audit-log.json") {
      const rows = await sbGet<any[]>("audit_logs?action=neq.__approvals_store__&order=ts.desc&limit=200");
      if (!rows) return fallback;
      return rows.reverse().map((x) => ({ ts: x.ts, action: x.action, username: x.username, target: x.target, after: x.after_data, ip: x.ip, ua: x.ua })) as T;
    }
    if (name.startsWith("visit-log-")) {
      const rows = await sbGet<any[]>("visit_logs?order=ts.desc&limit=200");
      if (!rows) return fallback;
      return rows.reverse().map((x) => ({ ts: x.ts, type: x.type, path: x.path, subject: x.subject, folder: x.folder, file: x.file, ip: x.ip, ua: x.ua })) as T;
    }
    return fallback;
  },
  async write(name, data: any) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) throw new Error("Missing SUPABASE_URL or SUPABASE_KEY");
    if (name === "content.json") {
      const years = data.years || [];
      await sbPost("years", years.map((y: any) => ({ slug: y.slug, name: y.name, name_ar: y.nameAr || null, sort_order: y.order || 0 })));
      if (years.length) {
        const keep = years.map((y: any) => `"${String(y.slug).replace(/"/g, "")}"`).join(",");
        await fetch(sbUrl(`years?slug=not.in.(${encodeURIComponent(keep)})`), { method: "DELETE", headers: sbHdr() });
      }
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
      await fetch(sbUrl("admins?id=not.is.null"), { method: "DELETE", headers: sbHdr() });
      await sbPost("admins", (data.admins || []).map((a: any) => ({ id: a.id, username: a.username, password_hash: a.passwordHash, role: a.role, permissions: a.permissions || null, disabled: !!a.disabled, created_at: a.createdAt || new Date().toISOString() })));
      return;
    }
    if (name === "audit-log.json" && Array.isArray(data) && data.length) {
      const last = data[data.length - 1];
      await sbPost("audit_logs", [{ ts: last.ts || new Date().toISOString(), action: last.action || "action", username: last.username || null, target: last.target || null, after_data: last.after || null, ip: last.ip || null, ua: last.ua || null }], "return=minimal");
      return;
    }
    if (name === "approvals.json") {
      await fetch(sbUrl("audit_logs?action=eq.__approvals_store__"), { method: "DELETE", headers: sbHdr() });
      await sbPost("audit_logs", [{ ts: new Date().toISOString(), action: "__approvals_store__", username: "system", target: "approvals", after_data: data }], "return=minimal");
      return;
    }
  },
};

export type VisitAnalytics = {
  totalVisits: number;
  totalClicks: number;
  uniqueIps: number;
  uniqueVisitors: number;
  onlineNow: number;
};

export async function getVisitAnalytics(windowMinutes = 5): Promise<VisitAnalytics | null> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return null;
  try {
    const r = await fetch(sbUrl("rpc/get_visit_analytics"), {
      method: "POST",
      headers: sbHdr(),
      body: JSON.stringify({ window_minutes: windowMinutes }),
      cache: "no-store",
    });
    if (r.ok) {
      const d = await r.json();
      if (d && typeof d.total_visits === "number") {
        return {
          totalVisits: d.total_visits,
          totalClicks: d.total_clicks ?? 0,
          uniqueIps: d.unique_ips ?? 0,
          uniqueVisitors: d.unique_visitors ?? d.unique_ips ?? 0,
          onlineNow: d.online_now ?? 0,
        };
      }
    }
  } catch (err) {
    console.error("getVisitAnalytics RPC error:", err);
  }
  return null;
}

export async function getVisitCounts(): Promise<{ totalVisits: number; totalClicks: number } | null> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return null;
  const countOf = async (q: string) => {
    const r = await fetch(sbUrl(`visit_logs?select=id${q}`), {
      method: "HEAD",
      headers: sbHdr("count=exact"),
      cache: "no-store",
    });
    if (!r.ok) return null;
    const range = r.headers.get("content-range") || "";
    if (!range.includes("/")) return null;
    const total = Number(range.split("/")[1]);
    return Number.isFinite(total) ? total : null;
  };
  const [totalVisits, totalClicks] = await Promise.all([countOf(""), countOf("&type=eq.file_click")]);
  if (totalVisits === null || totalClicks === null) return null;
  return { totalVisits, totalClicks };
}

export async function isDatabaseHealthy(): Promise<boolean> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return false;
  try {
    const r = await fetch(sbUrl("years?select=slug&limit=1"), { headers: sbHdr(), cache: "no-store" });
    return r.ok;
  } catch {
    return false;
  }
}

export async function logVisit(entry: Record<string, unknown>) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return;
  const row: Record<string, unknown> = {
    ts: new Date().toISOString(),
    type: entry.type || "page_view",
    path: entry.path || null,
    subject: entry.subject || null,
    folder: entry.folder || null,
    file: entry.file || null,
    ip: entry.ip || null,
    ua: entry.ua || null,
    visitor_id: entry.visitorId || null,
    session_id: entry.sessionId || null,
  };
  try {
    await sbPost("visit_logs", [row], "return=minimal");
  } catch (err) {
    // Fallback if visitor_id/session_id columns are not migrated yet
    try {
      const { visitor_id: _v, session_id: _s, ...legacyRow } = row;
      await sbPost("visit_logs", [legacyRow], "return=minimal");
    } catch (innerErr) {
      console.error("logVisit failed:", innerErr || err);
    }
  }
}
