-- CS Lords Team & Admins Showcase Table
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  name_ar TEXT,
  role_title TEXT NOT NULL DEFAULT 'Admin',
  role_title_ar TEXT,
  bio TEXT DEFAULT '',
  bio_ar TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  chat_url TEXT DEFAULT '',
  level_slug TEXT NOT NULL DEFAULT 'year-1',
  is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_members_level_order
  ON public.team_members(visible, is_owner DESC, level_slug, sort_order ASC);

ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.team_members TO service_role;

-- Seed initial cards from existing admins if table is empty
INSERT INTO public.team_members (name, name_ar, role_title, role_title_ar, bio, bio_ar, level_slug, is_owner, sort_order)
SELECT
  CASE WHEN a.role = 'owner' THEN 'CS Lords Owner' ELSE a.username END,
  CASE WHEN a.role = 'owner' THEN 'مؤسس ومالك CS Lords' ELSE a.username END,
  CASE WHEN a.role = 'owner' THEN 'Founder & Website Owner' ELSE 'Level Admin' END,
  CASE WHEN a.role = 'owner' THEN 'مؤسس ومالك الموقع و CS Lords' ELSE 'أدمن الدفعة' END,
  CASE WHEN a.role = 'owner' THEN 'Founder of CS Lords platform, overseeing all academic levels and student support.' ELSE 'Helping students organize and access study materials.' END,
  CASE WHEN a.role = 'owner' THEN 'مؤسس ومالك منصة CS Lords والمشرف العام على جميع الفرق الدراسية.' ELSE 'مسؤول تنظيم ومساعدة الطلاب في المواد الدراسية.' END,
  CASE WHEN a.role = 'owner' THEN 'owner' ELSE COALESCE(a.permissions->'years'->>0, 'year-1') END,
  (a.role = 'owner'),
  ROW_NUMBER() OVER (ORDER BY (a.role = 'owner') DESC, a.created_at ASC)
FROM public.admins a
WHERE NOT EXISTS (SELECT 1 FROM public.team_members);
