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

async function readRecentVisitLogs(limit = 200): Promise<Record<string, unknown>[] | null> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 200, 1), 500);
  try {
    const r = await fetch(sbUrl("rpc/get_recent_visit_logs"), {
      method: "POST",
      headers: sbHdr(),
      body: JSON.stringify({ row_limit: safeLimit }),
      cache: "no-store",
    });
    if (r.ok) {
      const rows = (await r.json()) as Record<string, unknown>[];
      if (Array.isArray(rows)) {
        return rows.reverse().map((x) => ({
          ts: x.ts,
          type: x.type,
          path: x.path,
          subject: x.subject ?? null,
          folder: x.folder ?? null,
          file: x.file ?? null,
          ip: x.ip ?? null,
          ua: x.ua ?? null,
        }));
      }
    }
  } catch (err) {
    console.error("get_recent_visit_logs RPC error:", err);
  }

  const [pvRows, fvRows, fcRows] = await Promise.all([
    sbGet<any[]>(`page_view_logs?select=ts,path,ip,ua&order=ts.desc&limit=${safeLimit}`),
    sbGet<any[]>(`folder_view_logs?select=ts,path,subject,folder,ip,ua&order=ts.desc&limit=${safeLimit}`),
    sbGet<any[]>(`file_click_logs?select=ts,path,subject,folder,file,ip,ua&order=ts.desc&limit=${safeLimit}`),
  ]);
  if (!pvRows && !fvRows && !fcRows) return null;

  const merged = [
    ...(pvRows || []).map((x) => ({ ts: x.ts, type: "page_view", path: x.path, subject: null, folder: null, file: null, ip: x.ip ?? null, ua: x.ua ?? null })),
    ...(fvRows || []).map((x) => ({ ts: x.ts, type: "folder_view", path: x.path, subject: x.subject ?? null, folder: x.folder ?? null, file: null, ip: x.ip ?? null, ua: x.ua ?? null })),
    ...(fcRows || []).map((x) => ({ ts: x.ts, type: "file_click", path: x.path, subject: x.subject ?? null, folder: x.folder ?? null, file: x.file ?? null, ip: x.ip ?? null, ua: x.ua ?? null })),
  ];
  merged.sort((a, b) => new Date(String(b.ts || 0)).getTime() - new Date(String(a.ts || 0)).getTime());
  return merged.slice(0, safeLimit).reverse();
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
      const rows = await sbGet<any[]>(
        "audit_logs?action=not.in.(__approvals_store__,failed-login,sqli-attempt,xss-attempt,rate-limited,security-alert,locked-login,ip-blocked,geo-blocked)&order=ts.desc&limit=200"
      );
      if (!rows) return fallback;
      return rows.reverse().map((x) => ({ ts: x.ts, action: x.action, username: x.username, target: x.target, after: x.after_data, ip: x.ip, ua: x.ua })) as T;
    }
    if (name.startsWith("visit-log-")) {
      const rows = await readRecentVisitLogs(200);
      return (rows ?? fallback) as T;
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

export type YearVisitStats = {
  yearSlug: string;
  name: string;
  nameAr?: string | null;
  totalEvents: number;
  uniqueVisitors: number;
  exclusiveVisitors: number;
  sharedVisitors: number;
  contentVisitors: number;
  fileVisitors: number;
  fileClicks: number;
};

export type AllYearsVisitStats = {
  uniqueVisitors: number;
  multiYearVisitors: number;
  multiYearFileVisitors: number;
  contentVisitors: number;
  fileVisitors: number;
  fileClicks: number;
  totalEvents: number;
};

export type GeneralVisitStats = {
  uniqueVisitors: number;
  totalEvents: number;
};

export type DailyVisitStats = {
  date: string;
  uniqueIps: number;
  multiYearIps: number;
  generalOnlyIps: number;
  fileIps: number;
  totalVisits: number;
  fileClicks: number;
  byYear: Record<string, number>;
  byYearFiles: Record<string, number>;
};

export type VisitAnalytics = {
  totalVisits: number;
  totalClicks: number;
  uniqueIps: number;
  uniqueVisitors: number;
  onlineNow: number;
  byYear: YearVisitStats[];
  allYears: AllYearsVisitStats;
  general: GeneralVisitStats;
  daily: DailyVisitStats[];
};

const toNum = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

const toNumRecord = (obj: unknown): Record<string, number> => {
  if (!obj || typeof obj !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    out[k] = toNum(v);
  }
  return out;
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
        const rawYears = Array.isArray(d.by_year) ? d.by_year : [];
        const byYear: YearVisitStats[] = rawYears.map((y: Record<string, unknown>) => ({
          yearSlug: String(y.year_slug || ""),
          name: String(y.name || y.year_slug || ""),
          nameAr: y.name_ar ? String(y.name_ar) : null,
          totalEvents: toNum(y.total_events),
          uniqueVisitors: toNum(y.unique_visitors),
          exclusiveVisitors: toNum(y.exclusive_visitors),
          sharedVisitors: toNum(y.shared_visitors),
          contentVisitors: toNum(y.content_visitors),
          fileVisitors: toNum(y.file_visitors),
          fileClicks: toNum(y.file_clicks),
        }));
        const rawDaily = Array.isArray(d.daily) ? d.daily : [];
        const daily: DailyVisitStats[] = rawDaily.map((day: Record<string, unknown>) => ({
          date: String(day.date || ""),
          uniqueIps: toNum(day.unique_ips),
          multiYearIps: toNum(day.multi_year_ips),
          generalOnlyIps: toNum(day.general_only_ips),
          fileIps: toNum(day.file_ips),
          totalVisits: toNum(day.total_visits),
          fileClicks: toNum(day.file_clicks),
          byYear: toNumRecord(day.by_year),
          byYearFiles: toNumRecord(day.by_year_files),
        }));
        const ay = (d.all_years || {}) as Record<string, unknown>;
        const gen = (d.general || {}) as Record<string, unknown>;
        return {
          totalVisits: d.total_visits,
          totalClicks: d.total_clicks ?? 0,
          uniqueIps: d.unique_ips ?? 0,
          uniqueVisitors: d.unique_visitors ?? d.unique_ips ?? 0,
          onlineNow: d.online_now ?? 0,
          byYear,
          allYears: {
            uniqueVisitors: toNum(ay.unique_visitors),
            multiYearVisitors: toNum(ay.multi_year_visitors),
            multiYearFileVisitors: toNum(ay.multi_year_file_visitors),
            contentVisitors: toNum(ay.content_visitors),
            fileVisitors: toNum(ay.file_visitors),
            fileClicks: toNum(ay.file_clicks),
            totalEvents: toNum(ay.total_events),
          },
          general: {
            uniqueVisitors: toNum(gen.unique_visitors),
            totalEvents: toNum(gen.total_events),
          },
          daily,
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
  const countTable = async (table: string) => {
    const r = await fetch(sbUrl(`${table}?select=id`), {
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
  const [pageViews, folderViews, fileClicks] = await Promise.all([
    countTable("page_view_logs"),
    countTable("folder_view_logs"),
    countTable("file_click_logs"),
  ]);
  if (pageViews === null || folderViews === null || fileClicks === null) return null;
  return { totalVisits: pageViews + folderViews + fileClicks, totalClicks: fileClicks };
}

export type SecurityEventItem = {
  ts: string;
  action: string;
  rawAction: string;
  username: string;
  target: string | null;
  ua: string | null;
};

export type BlockedIpItem = {
  ip: string;
  reason: string;
  blockedBy: string;
  strikeCount: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SecurityIpGroup = {
  ip: string;
  totalAttempts: number;
  sqliCount: number;
  xssCount: number;
  blockedCount: number;
  failedCount: number;
  firstTs: string;
  lastTs: string;
  isBlockedNow: boolean;
  userAgents: string[];
  events: SecurityEventItem[];
};

export type SecurityAnalytics = {
  totals: {
    totalEvents: number;
    attackerIps: number;
    sqliAttempts: number;
    xssAttempts: number;
    blockedAttempts: number;
    failedLogins: number;
    activeBlocks: number;
    latestTs: string | null;
  };
  blockedIps: BlockedIpItem[];
  byIp: SecurityIpGroup[];
};

export const EMPTY_SECURITY_ANALYTICS: SecurityAnalytics = {
  totals: {
    totalEvents: 0,
    attackerIps: 0,
    sqliAttempts: 0,
    xssAttempts: 0,
    blockedAttempts: 0,
    failedLogins: 0,
    activeBlocks: 0,
    latestTs: null,
  },
  blockedIps: [],
  byIp: [],
};

export async function getSecurityAnalytics(): Promise<SecurityAnalytics> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return EMPTY_SECURITY_ANALYTICS;
  try {
    const r = await fetch(sbUrl("rpc/get_security_analytics"), {
      method: "POST",
      headers: sbHdr(),
      body: JSON.stringify({}),
      cache: "no-store",
    });
    if (r.ok) {
      const d = await r.json();
      if (d && d.totals) {
        const t = d.totals as Record<string, unknown>;
        const rawBlocks = Array.isArray(d.blocked_ips) ? d.blocked_ips : [];
        const rawByIp = Array.isArray(d.by_ip) ? d.by_ip : [];
        return {
          totals: {
            totalEvents: toNum(t.total_events),
            attackerIps: toNum(t.attacker_ips),
            sqliAttempts: toNum(t.sqli_attempts),
            xssAttempts: toNum(t.xss_attempts),
            blockedAttempts: toNum(t.blocked_attempts),
            failedLogins: toNum(t.failed_logins),
            activeBlocks: toNum(t.active_blocks ?? rawBlocks.length),
            latestTs: t.latest_ts ? String(t.latest_ts) : null,
          },
          blockedIps: rawBlocks.map((b: Record<string, unknown>) => ({
            ip: String(b.ip || ""),
            reason: String(b.reason || ""),
            blockedBy: String(b.blocked_by || "auto"),
            strikeCount: toNum(b.strike_count),
            expiresAt: b.expires_at ? String(b.expires_at) : null,
            createdAt: String(b.created_at || ""),
            updatedAt: String(b.updated_at || ""),
          })),
          byIp: rawByIp.map((g: Record<string, unknown>) => ({
            ip: String(g.ip || "unknown"),
            totalAttempts: toNum(g.total_attempts),
            sqliCount: toNum(g.sqli_count),
            xssCount: toNum(g.xss_count),
            blockedCount: toNum(g.blocked_count),
            failedCount: toNum(g.failed_count),
            firstTs: String(g.first_ts || ""),
            lastTs: String(g.last_ts || ""),
            isBlockedNow: Boolean(g.is_blocked_now),
            userAgents: Array.isArray(g.user_agents) ? g.user_agents.map(String) : [],
            events: Array.isArray(g.events)
              ? g.events.map((e: Record<string, unknown>) => ({
                  ts: String(e.ts || ""),
                  action: String(e.action || "failed-login"),
                  rawAction: String(e.raw_action || e.action || "failed-login"),
                  username: String(e.username || ""),
                  target: e.target ? String(e.target) : null,
                  ua: e.ua ? String(e.ua) : null,
                }))
              : [],
          })),
        };
      }
    }
  } catch (err) {
    console.error("getSecurityAnalytics RPC error:", err);
  }
  return EMPTY_SECURITY_ANALYTICS;
}

export type FileActivityItem = {
  id: number;
  ts: string;
  action: string;
  username: string;
  target: string | null;
  after: string[];
  ip: string | null;
  ua: string | null;
};

export type FileActivityLogs = {
  totals: {
    totalEvents: number;
    fileAdds: number;
    filesAddedItems: number;
    fileUpdates: number;
    fileDeletes: number;
    contentChanges: number;
    approvals: number;
    latestTs: string | null;
  };
  logs: FileActivityItem[];
};

export const EMPTY_FILE_ACTIVITY: FileActivityLogs = {
  totals: {
    totalEvents: 0,
    fileAdds: 0,
    filesAddedItems: 0,
    fileUpdates: 0,
    fileDeletes: 0,
    contentChanges: 0,
    approvals: 0,
    latestTs: null,
  },
  logs: [],
};

export async function getFileActivityLogs(): Promise<FileActivityLogs> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_KEY) return EMPTY_FILE_ACTIVITY;
  try {
    const r = await fetch(sbUrl("rpc/get_file_activity_logs"), {
      method: "POST",
      headers: sbHdr(),
      body: JSON.stringify({}),
      cache: "no-store",
    });
    if (r.ok) {
      const d = await r.json();
      if (d && d.totals) {
        const t = d.totals as Record<string, unknown>;
        const rawLogs = Array.isArray(d.logs) ? d.logs : [];
        return {
          totals: {
            totalEvents: toNum(t.total_events),
            fileAdds: toNum(t.file_adds),
            filesAddedItems: toNum(t.files_added_items),
            fileUpdates: toNum(t.file_updates),
            fileDeletes: toNum(t.file_deletes),
            contentChanges: toNum(t.content_changes),
            approvals: toNum(t.approvals),
            latestTs: t.latest_ts ? String(t.latest_ts) : null,
          },
          logs: rawLogs.map((l: Record<string, unknown>) => ({
            id: toNum(l.id),
            ts: String(l.ts || ""),
            action: String(l.action || ""),
            username: String(l.username || "unknown"),
            target: l.target ? String(l.target) : null,
            after: Array.isArray(l.after)
              ? l.after.map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
              : l.after && typeof l.after === "string"
              ? [l.after]
              : [],
            ip: l.ip ? String(l.ip) : null,
            ua: l.ua ? String(l.ua) : null,
          })),
        };
      }
    }
  } catch (err) {
    console.error("getFileActivityLogs RPC error:", err);
  }
  return EMPTY_FILE_ACTIVITY;
}

/** Shared server-side analytics builder for Overview & Live Analytics (uses RPC first, with IP-based log fallback). */
export async function getDashboardStats(
  visitLogs: Record<string, unknown>[],
  yearsMeta: Array<{ slug: string; name: string; nameAr?: string }> = [],
  subjectsMeta: Array<{ slug: string; name: string; year?: string }> = []
): Promise<VisitAnalytics> {
  const rpcAnalytics = await getVisitAnalytics(5);
  if (rpcAnalytics) return rpcAnalytics;
  const exactCounts = await getVisitCounts();

  const cleanIps = visitLogs.map((v) => String(v.ip || "").trim()).filter(Boolean);
  const uniqueIps = new Set(cleanIps).size;
  const fiveMinAgo = Date.now() - 5 * 60 * 1000;
  const onlineNow = new Set(
    visitLogs.filter((v) => v.ts && new Date(String(v.ts)).getTime() >= fiveMinAgo).map((v) => String(v.ip || "").trim()).filter(Boolean)
  ).size;

  const yearSet = new Set(yearsMeta.map((y) => y.slug));
  const slugToYear = new Map<string, string>();
  const nameToYear = new Map<string, string>();
  for (const s of subjectsMeta) {
    const y = s.year || "year-1";
    slugToYear.set(s.slug, y);
    nameToYear.set(s.name.toLowerCase(), y);
  }

  const perYear = new Map<
    string,
    { events: number; clicks: number; ips: Set<string>; contentIps: Set<string>; fileIps: Set<string> }
  >();
  for (const y of yearsMeta) {
    perYear.set(y.slug, { events: 0, clicks: 0, ips: new Set(), contentIps: new Set(), fileIps: new Set() });
  }
  const ipToYears = new Map<string, Set<string>>();
  const ipToFileYears = new Map<string, Set<string>>();
  const allY = { events: 0, clicks: 0, ips: new Set<string>(), contentIps: new Set<string>(), fileIps: new Set<string>() };
  const gen = { events: 0, ips: new Set<string>() };

  const cairoDateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });
  const dailyMap = new Map<
    string,
    {
      visits: number;
      clicks: number;
      ips: Map<string, { years: Set<string>; fileYears: Set<string>; hasFile: boolean }>;
    }
  >();

  for (const entry of visitLogs) {
    const p = String(entry.path || "");
    const type = String(entry.type || "");
    const subj = String(entry.subject || "");
    const ip = String(entry.ip || "").trim();
    const segs = p.split("/").filter(Boolean);
    let ySlug: string | undefined;
    if (segs[0] === "s" && segs[1]) ySlug = slugToYear.get(segs[1]);
    else if (segs[0] === "y" && segs[1] && yearSet.has(segs[1])) ySlug = segs[1];
    if (!ySlug && subj) ySlug = nameToYear.get(subj.toLowerCase());
    const validYearSlug = ySlug && yearSet.has(ySlug) ? ySlug : undefined;

    if (validYearSlug) {
      let bucket = perYear.get(validYearSlug);
      if (!bucket) {
        bucket = { events: 0, clicks: 0, ips: new Set(), contentIps: new Set(), fileIps: new Set() };
        perYear.set(validYearSlug, bucket);
      }
      bucket.events += 1;
      allY.events += 1;
      if (ip) {
        bucket.ips.add(ip);
        allY.ips.add(ip);
        const ySet = ipToYears.get(ip) || new Set<string>();
        ySet.add(validYearSlug);
        ipToYears.set(ip, ySet);
      }
      const isContent = type === "file_click" || p.startsWith("/s/");
      if (isContent && ip) {
        bucket.contentIps.add(ip);
        allY.contentIps.add(ip);
      }
      if (type === "file_click") {
        bucket.clicks += 1;
        allY.clicks += 1;
        if (ip) {
          bucket.fileIps.add(ip);
          allY.fileIps.add(ip);
          const fySet = ipToFileYears.get(ip) || new Set<string>();
          fySet.add(validYearSlug);
          ipToFileYears.set(ip, fySet);
        }
      }
    } else {
      gen.events += 1;
      if (ip) gen.ips.add(ip);
    }

    if (ip && entry.ts) {
      const d = new Date(String(entry.ts));
      if (!Number.isNaN(d.getTime())) {
        const dayKey = cairoDateFmt.format(d);
        let dEntry = dailyMap.get(dayKey);
        if (!dEntry) {
          dEntry = { visits: 0, clicks: 0, ips: new Map() };
          dailyMap.set(dayKey, dEntry);
        }
        dEntry.visits += 1;
        if (type === "file_click") dEntry.clicks += 1;
        let ipState = dEntry.ips.get(ip);
        if (!ipState) {
          ipState = { years: new Set(), fileYears: new Set(), hasFile: false };
          dEntry.ips.set(ip, ipState);
        }
        if (validYearSlug) ipState.years.add(validYearSlug);
        if (type === "file_click") {
          ipState.hasFile = true;
          if (validYearSlug) ipState.fileYears.add(validYearSlug);
        }
      }
    }
  }

  let multiYearVisitors = 0;
  ipToYears.forEach((ys) => {
    if (ys.size >= 2) multiYearVisitors += 1;
  });
  let multiYearFileVisitors = 0;
  ipToFileYears.forEach((ys) => {
    if (ys.size >= 2) multiYearFileVisitors += 1;
  });

  const daily: DailyVisitStats[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 90)
    .map(([date, d]) => {
      let multiYearIps = 0;
      let generalOnlyIps = 0;
      let fileIps = 0;
      const byYearCounts: Record<string, number> = {};
      const byYearFileCounts: Record<string, number> = {};
      d.ips.forEach((st) => {
        if (st.years.size >= 2) multiYearIps += 1;
        if (st.years.size === 0) generalOnlyIps += 1;
        if (st.hasFile) fileIps += 1;
        st.years.forEach((ys) => {
          byYearCounts[ys] = (byYearCounts[ys] || 0) + 1;
        });
        st.fileYears.forEach((ys) => {
          byYearFileCounts[ys] = (byYearFileCounts[ys] || 0) + 1;
        });
      });
      return {
        date,
        uniqueIps: d.ips.size,
        multiYearIps,
        generalOnlyIps,
        fileIps,
        totalVisits: d.visits,
        fileClicks: d.clicks,
        byYear: byYearCounts,
        byYearFiles: byYearFileCounts,
      };
    });

  return {
    totalVisits: exactCounts?.totalVisits ?? visitLogs.length,
    totalClicks: exactCounts?.totalClicks ?? visitLogs.filter((v) => v.type === "file_click").length,
    uniqueIps,
    uniqueVisitors: uniqueIps,
    onlineNow,
    byYear: yearsMeta.map((y) => {
      const b = perYear.get(y.slug);
      let exclusive = 0;
      let shared = 0;
      b?.ips.forEach((ip) => {
        if ((ipToYears.get(ip)?.size ?? 0) >= 2) shared += 1;
        else exclusive += 1;
      });
      return {
        yearSlug: y.slug,
        name: y.name,
        nameAr: y.nameAr || null,
        totalEvents: b?.events ?? 0,
        uniqueVisitors: b?.ips.size ?? 0,
        exclusiveVisitors: exclusive,
        sharedVisitors: shared,
        contentVisitors: b?.contentIps.size ?? 0,
        fileVisitors: b?.fileIps.size ?? 0,
        fileClicks: b?.clicks ?? 0,
      };
    }),
    allYears: {
      uniqueVisitors: allY.ips.size,
      multiYearVisitors,
      multiYearFileVisitors,
      contentVisitors: allY.contentIps.size,
      fileVisitors: allY.fileIps.size,
      fileClicks: allY.clicks,
      totalEvents: allY.events,
    },
    general: {
      uniqueVisitors: gen.ips.size,
      totalEvents: gen.events,
    },
    daily,
  };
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
  const type = String(entry.type || "page_view");
  const base = {
    ts: new Date().toISOString(),
    path: entry.path || null,
    ip: entry.ip || null,
    ua: entry.ua || null,
    visitor_id: entry.visitorId || null,
    session_id: entry.sessionId || null,
  };
  try {
    if (type === "file_click") {
      await sbPost(
        "file_click_logs",
        [{ ...base, subject: entry.subject || null, folder: entry.folder || null, file: entry.file || null }],
        "return=minimal"
      );
    } else if (type === "folder_view") {
      await sbPost(
        "folder_view_logs",
        [{ ...base, subject: entry.subject || null, folder: entry.folder || null }],
        "return=minimal"
      );
    } else {
      await sbPost("page_view_logs", [base], "return=minimal");
    }
  } catch (err) {
    console.error("logVisit failed:", err);
  }
}
