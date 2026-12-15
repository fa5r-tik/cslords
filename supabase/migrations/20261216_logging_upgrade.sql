-- Backward-compatible Logging System Upgrade Migration
-- Safe to run on production: does NOT drop tables or delete historical rows.

ALTER TABLE public.visit_logs
  ADD COLUMN IF NOT EXISTS visitor_id TEXT,
  ADD COLUMN IF NOT EXISTS session_id TEXT;

CREATE INDEX IF NOT EXISTS idx_visit_logs_visitor_ts
  ON public.visit_logs(visitor_id, ts DESC);

CREATE INDEX IF NOT EXISTS idx_visit_logs_type
  ON public.visit_logs(type);

CREATE OR REPLACE FUNCTION public.get_visit_analytics(window_minutes INT DEFAULT 5)
RETURNS JSON
LANGUAGE sql
STABLE
AS $$
  SELECT json_build_object(
    'total_visits', COUNT(*),
    'total_clicks', COUNT(*) FILTER (WHERE type = 'file_click'),
    'unique_ips', COUNT(DISTINCT ip) FILTER (WHERE ip IS NOT NULL AND ip <> ''),
    'unique_visitors', COUNT(DISTINCT COALESCE(NULLIF(visitor_id, ''), ip)),
    'online_now', COUNT(DISTINCT COALESCE(NULLIF(visitor_id, ''), ip))
      FILTER (WHERE ts >= NOW() - (window_minutes || ' minutes')::INTERVAL)
  )
  FROM public.visit_logs;
$$;
