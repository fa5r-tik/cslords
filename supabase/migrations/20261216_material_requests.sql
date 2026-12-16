-- Student Feedback & Material Requests Table Migration
-- Safe to run on production: does NOT modify or drop existing tables.

CREATE TABLE IF NOT EXISTS public.material_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  year_slug TEXT,
  subject_slug TEXT,
  resource_url TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'under_review', 'in_progress', 'resolved', 'rejected')),
  internal_notes TEXT DEFAULT '',
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_material_requests_status
  ON public.material_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_material_requests_ip_ts
  ON public.material_requests(ip, created_at DESC);
