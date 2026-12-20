export type TeamMember = {
  id: string;
  name: string;
  name_ar: string | null;
  role_title: string;
  role_title_ar: string | null;
  bio: string;
  bio_ar: string;
  avatar_url: string;
  chat_url: string;
  level_slug: string;
  is_owner: boolean;
  sort_order: number;
  visible: boolean;
  created_at: string;
  updated_at: string;
};

export function sanitizeDisplayUrl(raw?: string | null, allowRelative = false): string {
  const s = (raw || "").trim();
  if (!s) return "";
  if (allowRelative && s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    return "";
  } catch {
    return "";
  }
}

export function normalizeChatUrl(raw?: string | null): string {
  const s = (raw || "").trim();
  if (!s) return "";
  if (/^javascript:/i.test(s) || /^data:/i.test(s)) return "";

  if (/^https?:\/\//i.test(s)) {
    return sanitizeDisplayUrl(s, false);
  }
  if (/^(wa\.me|api\.whatsapp\.com|t\.me)\//i.test(s)) {
    return sanitizeDisplayUrl(`https://${s}`, false);
  }

  // Phone number handling (supports 01xxxxxxxxx -> 201xxxxxxxxx, +20..., or international digits)
  const strippedPhone = s.replace(/[\s\-().]/g, "");
  if (/^\+?\d{7,15}$/.test(strippedPhone)) {
    let digits = strippedPhone.replace(/^\+/, "");
    if (/^01[0125]\d{8}$/.test(digits)) {
      digits = `2${digits}`;
    } else if (/^00\d{7,15}$/.test(digits)) {
      digits = digits.slice(2);
    }
    return `https://wa.me/${digits}`;
  }

  // WhatsApp username / handle (e.g. @username or 3li.fa5r)
  const handle = s.replace(/^@+/, "").replace(/\s+/g, "");
  if (/^[a-zA-Z0-9._-]{2,64}$/.test(handle)) {
    return `https://wa.me/${encodeURIComponent(handle)}`;
  }

  return "";
}

export async function getTeamMembers(includeHidden = false): Promise<TeamMember[]> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return [];

  const filter = includeHidden ? "" : "&visible=eq.true";
  try {
    const r = await fetch(
      `${url}/rest/v1/team_members?select=id,name,name_ar,role_title,role_title_ar,bio,bio_ar,avatar_url,chat_url,level_slug,is_owner,sort_order,visible,created_at,updated_at${filter}&order=is_owner.desc,sort_order.asc,created_at.asc`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      }
    );
    if (!r.ok) return [];
    return (await r.json()) as TeamMember[];
  } catch {
    return [];
  }
}
