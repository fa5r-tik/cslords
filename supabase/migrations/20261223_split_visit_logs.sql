-- Split public.visit_logs into 3 dedicated, normalized tables by event type:
--   1) public.page_view_logs   (type = 'page_view')
--   2) public.folder_view_logs (type = 'folder_view')
--   3) public.file_click_logs  (type = 'file_click')
-- Migrates all historical rows atomically with row-count verification, updates
-- analytics & recent-logs RPCs, enforces strict service_role-only RLS, and
-- drops the legacy public.visit_logs table.

-- 1. Create the 3 dedicated log tables
CREATE TABLE IF NOT EXISTS public.page_view_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  path TEXT,
  ip TEXT,
  ua TEXT,
  visitor_id TEXT,
  session_id TEXT
);

CREATE TABLE IF NOT EXISTS public.folder_view_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  path TEXT,
  subject TEXT,
  folder TEXT,
  ip TEXT,
  ua TEXT,
  visitor_id TEXT,
  session_id TEXT
);

CREATE TABLE IF NOT EXISTS public.file_click_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  path TEXT,
  subject TEXT,
  folder TEXT,
  file TEXT,
  ip TEXT,
  ua TEXT,
  visitor_id TEXT,
  session_id TEXT
);

-- 2. Indexes tailored to analytics, lookups, and live chronological polling
CREATE INDEX IF NOT EXISTS idx_page_view_logs_ts
  ON public.page_view_logs (ts DESC);
CREATE INDEX IF NOT EXISTS idx_page_view_logs_path
  ON public.page_view_logs (path);

CREATE INDEX IF NOT EXISTS idx_folder_view_logs_ts
  ON public.folder_view_logs (ts DESC);
CREATE INDEX IF NOT EXISTS idx_folder_view_logs_path
  ON public.folder_view_logs (path);

CREATE INDEX IF NOT EXISTS idx_file_click_logs_ts
  ON public.file_click_logs (ts DESC);
CREATE INDEX IF NOT EXISTS idx_file_click_logs_path
  ON public.file_click_logs (path);
CREATE INDEX IF NOT EXISTS idx_file_click_logs_subject
  ON public.file_click_logs (subject);

-- 3. Enable RLS & restrict access strictly to service_role (matching project hardening)
ALTER TABLE public.page_view_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folder_view_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_click_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.page_view_logs, public.folder_view_logs, public.file_click_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.page_view_logs, public.folder_view_logs, public.file_click_logs TO service_role;

-- 4. Migrate all existing rows from public.visit_logs, verify parity, then drop visit_logs
DO $$
DECLARE
  v_src_total BIGINT;
  v_pv_copied BIGINT;
  v_fv_copied BIGINT;
  v_fc_copied BIGINT;
BEGIN
  IF to_regclass('public.visit_logs') IS NOT NULL THEN
    LOCK TABLE public.visit_logs IN SHARE ROW EXCLUSIVE MODE;

    SELECT COUNT(*) INTO v_src_total FROM public.visit_logs;

    INSERT INTO public.file_click_logs (id, ts, path, subject, folder, file, ip, ua, visitor_id, session_id)
    SELECT id, ts, path, subject, folder, file, ip, ua, visitor_id, session_id
    FROM public.visit_logs
    WHERE type = 'file_click'
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.folder_view_logs (id, ts, path, subject, folder, ip, ua, visitor_id, session_id)
    SELECT id, ts, path, subject, folder, ip, ua, visitor_id, session_id
    FROM public.visit_logs
    WHERE type = 'folder_view'
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.page_view_logs (id, ts, path, ip, ua, visitor_id, session_id)
    SELECT id, ts, path, ip, ua, visitor_id, session_id
    FROM public.visit_logs
    WHERE COALESCE(type, '') NOT IN ('folder_view', 'file_click')
    ON CONFLICT (id) DO NOTHING;

    SELECT COUNT(*) INTO v_pv_copied FROM public.page_view_logs;
    SELECT COUNT(*) INTO v_fv_copied FROM public.folder_view_logs;
    SELECT COUNT(*) INTO v_fc_copied FROM public.file_click_logs;

    IF (v_pv_copied + v_fv_copied + v_fc_copied) < v_src_total THEN
      RAISE EXCEPTION
        'visit_logs split parity check failed: source=%, destination=% (pv=%, fv=%, fc=%)',
        v_src_total,
        (v_pv_copied + v_fv_copied + v_fc_copied),
        v_pv_copied,
        v_fv_copied,
        v_fc_copied;
    END IF;

    DROP TABLE public.visit_logs;
  END IF;
END
$$;

-- 5. Update public.get_visit_analytics(INT) to aggregate across the 3 tables
CREATE OR REPLACE FUNCTION public.get_visit_analytics(window_minutes INT DEFAULT 5)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH base AS (
    SELECT
      pv.ts,
      (pv.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      'page_view'::text AS type,
      pv.path,
      NULLIF(TRIM(pv.ip), '') AS clean_ip,
      COALESCE(NULLIF(TRIM(pv.visitor_id), ''), NULLIF(TRIM(pv.ip), '')) AS cookie_vkey,
      COALESCE(s_slug.year_slug, y_dir.slug) AS year_slug
    FROM public.page_view_logs pv
    LEFT JOIN public.years y_dir
      ON pv.path LIKE '/y/%'
     AND y_dir.slug = split_part(trim(LEADING '/' FROM pv.path), '/', 2)
    LEFT JOIN public.subjects s_slug
      ON pv.path LIKE '/s/%'
     AND s_slug.slug = split_part(trim(LEADING '/' FROM pv.path), '/', 2)

    UNION ALL

    SELECT
      fv.ts,
      (fv.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      'folder_view'::text AS type,
      fv.path,
      NULLIF(TRIM(fv.ip), '') AS clean_ip,
      COALESCE(NULLIF(TRIM(fv.visitor_id), ''), NULLIF(TRIM(fv.ip), '')) AS cookie_vkey,
      COALESCE(s_slug.year_slug, s_name.year_slug, y_dir.slug) AS year_slug
    FROM public.folder_view_logs fv
    LEFT JOIN public.years y_dir
      ON fv.path LIKE '/y/%'
     AND y_dir.slug = split_part(trim(LEADING '/' FROM fv.path), '/', 2)
    LEFT JOIN public.subjects s_slug
      ON fv.path LIKE '/s/%'
     AND s_slug.slug = split_part(trim(LEADING '/' FROM fv.path), '/', 2)
    LEFT JOIN public.subjects s_name
      ON s_slug.id IS NULL
     AND fv.subject IS NOT NULL
     AND lower(s_name.name) = lower(fv.subject)

    UNION ALL

    SELECT
      fc.ts,
      (fc.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      'file_click'::text AS type,
      fc.path,
      NULLIF(TRIM(fc.ip), '') AS clean_ip,
      COALESCE(NULLIF(TRIM(fc.visitor_id), ''), NULLIF(TRIM(fc.ip), '')) AS cookie_vkey,
      COALESCE(s_slug.year_slug, s_name.year_slug, y_dir.slug) AS year_slug
    FROM public.file_click_logs fc
    LEFT JOIN public.years y_dir
      ON fc.path LIKE '/y/%'
     AND y_dir.slug = split_part(trim(LEADING '/' FROM fc.path), '/', 2)
    LEFT JOIN public.subjects s_slug
      ON fc.path LIKE '/s/%'
     AND s_slug.slug = split_part(trim(LEADING '/' FROM fc.path), '/', 2)
    LEFT JOIN public.subjects s_name
      ON s_slug.id IS NULL
     AND fc.subject IS NOT NULL
     AND lower(s_name.name) = lower(fc.subject)
  ),
  ip_year_stats AS (
    SELECT
      clean_ip,
      year_slug,
      COUNT(*) AS total_events,
      COUNT(*) FILTER (WHERE type = 'file_click') AS file_clicks,
      bool_or(type = 'file_click') AS has_file,
      bool_or(type = 'file_click' OR path LIKE '/s/%') AS has_content
    FROM base
    WHERE clean_ip IS NOT NULL AND year_slug IS NOT NULL
    GROUP BY clean_ip, year_slug
  ),
  ip_degree AS (
    SELECT
      clean_ip,
      COUNT(*) AS year_count,
      COUNT(*) FILTER (WHERE has_file) AS file_year_count
    FROM ip_year_stats
    GROUP BY clean_ip
  ),
  overall AS (
    SELECT
      COUNT(*) AS total_visits,
      COUNT(*) FILTER (WHERE type = 'file_click') AS total_clicks,
      COUNT(DISTINCT clean_ip) AS unique_ips,
      COUNT(DISTINCT cookie_vkey) AS unique_visitors,
      COUNT(DISTINCT cookie_vkey) FILTER (
        WHERE ts >= NOW() - make_interval(mins => GREATEST(1, COALESCE(window_minutes, 5)))
      ) AS online_now,
      COUNT(DISTINCT clean_ip) FILTER (WHERE year_slug IS NOT NULL) AS all_years_visitors,
      COUNT(DISTINCT clean_ip) FILTER (
        WHERE year_slug IS NOT NULL AND (type = 'file_click' OR path LIKE '/s/%')
      ) AS all_years_content_visitors,
      COUNT(DISTINCT clean_ip) FILTER (
        WHERE year_slug IS NOT NULL AND type = 'file_click'
      ) AS all_years_file_visitors,
      COUNT(*) FILTER (WHERE year_slug IS NOT NULL AND type = 'file_click') AS all_years_file_clicks,
      COUNT(*) FILTER (WHERE year_slug IS NOT NULL) AS all_years_events,
      COUNT(DISTINCT clean_ip) FILTER (WHERE year_slug IS NULL) AS general_visitors,
      COUNT(*) FILTER (WHERE year_slug IS NULL) AS general_events
    FROM base
  ),
  overlap_summary AS (
    SELECT
      COUNT(*) FILTER (WHERE year_count >= 2) AS multi_year_visitors,
      COUNT(*) FILTER (WHERE file_year_count >= 2) AS multi_year_file_visitors
    FROM ip_degree
  ),
  years_agg AS (
    SELECT
      y.slug AS year_slug,
      y.name,
      y.name_ar,
      y.sort_order,
      COALESCE(SUM(iys.total_events), 0) AS total_events,
      COUNT(DISTINCT iys.clean_ip) AS unique_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE idg.year_count = 1) AS exclusive_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE idg.year_count >= 2) AS shared_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE iys.has_content) AS content_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE iys.has_file) AS file_visitors,
      COALESCE(SUM(iys.file_clicks), 0) AS file_clicks
    FROM public.years y
    LEFT JOIN ip_year_stats iys ON iys.year_slug = y.slug
    LEFT JOIN ip_degree idg ON idg.clean_ip = iys.clean_ip
    GROUP BY y.slug, y.name, y.name_ar, y.sort_order
    ORDER BY y.sort_order ASC
  ),
  daily_ip AS (
    SELECT
      day_date,
      clean_ip,
      COUNT(*) AS ip_events,
      COUNT(*) FILTER (WHERE type = 'file_click') AS ip_file_clicks,
      bool_or(type = 'file_click') AS has_file,
      ARRAY_AGG(DISTINCT year_slug) FILTER (WHERE year_slug IS NOT NULL) AS year_slugs,
      ARRAY_AGG(DISTINCT year_slug) FILTER (WHERE year_slug IS NOT NULL AND type = 'file_click') AS file_year_slugs
    FROM base
    WHERE clean_ip IS NOT NULL
    GROUP BY day_date, clean_ip
  ),
  daily_year_counts AS (
    SELECT
      di.day_date,
      ys AS year_slug,
      COUNT(*) AS y_ips
    FROM daily_ip di
    CROSS JOIN LATERAL unnest(di.year_slugs) AS ys
    GROUP BY di.day_date, ys
  ),
  daily_year_file_counts AS (
    SELECT
      di.day_date,
      ys AS year_slug,
      COUNT(*) AS y_file_ips
    FROM daily_ip di
    CROSS JOIN LATERAL unnest(di.file_year_slugs) AS ys
    GROUP BY di.day_date, ys
  ),
  daily_year_json AS (
    SELECT
      dyc.day_date,
      json_object_agg(dyc.year_slug, dyc.y_ips) AS year_counts,
      COALESCE(
        (SELECT json_object_agg(dyfc.year_slug, dyfc.y_file_ips) FROM daily_year_file_counts dyfc WHERE dyfc.day_date = dyc.day_date),
        '{}'::json
      ) AS year_file_counts
    FROM daily_year_counts dyc
    GROUP BY dyc.day_date
  ),
  daily_summary AS (
    SELECT
      di.day_date,
      COUNT(*) AS unique_ips,
      COUNT(*) FILTER (WHERE COALESCE(array_length(di.year_slugs, 1), 0) >= 2) AS multi_year_ips,
      COUNT(*) FILTER (WHERE COALESCE(array_length(di.year_slugs, 1), 0) = 0) AS general_only_ips,
      COUNT(*) FILTER (WHERE di.has_file) AS file_ips,
      SUM(di.ip_events) AS total_visits,
      SUM(di.ip_file_clicks) AS file_clicks
    FROM daily_ip di
    GROUP BY di.day_date
    ORDER BY di.day_date DESC
    LIMIT 90
  )
  SELECT json_build_object(
    'total_visits', o.total_visits,
    'total_clicks', o.total_clicks,
    'unique_ips', o.unique_ips,
    'unique_visitors', o.unique_visitors,
    'online_now', o.online_now,
    'by_year', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'year_slug', ya.year_slug,
            'name', ya.name,
            'name_ar', ya.name_ar,
            'total_events', ya.total_events,
            'unique_visitors', ya.unique_visitors,
            'exclusive_visitors', ya.exclusive_visitors,
            'shared_visitors', ya.shared_visitors,
            'content_visitors', ya.content_visitors,
            'file_visitors', ya.file_visitors,
            'file_clicks', ya.file_clicks
          )
          ORDER BY ya.sort_order ASC
        )
        FROM years_agg ya
      ),
      '[]'::json
    ),
    'all_years', json_build_object(
      'unique_visitors', o.all_years_visitors,
      'multi_year_visitors', ov.multi_year_visitors,
      'multi_year_file_visitors', ov.multi_year_file_visitors,
      'content_visitors', o.all_years_content_visitors,
      'file_visitors', o.all_years_file_visitors,
      'file_clicks', o.all_years_file_clicks,
      'total_events', o.all_years_events
    ),
    'general', json_build_object(
      'unique_visitors', o.general_visitors,
      'total_events', o.general_events
    ),
    'daily', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'date', s.day_date,
            'unique_ips', s.unique_ips,
            'multi_year_ips', s.multi_year_ips,
            'general_only_ips', s.general_only_ips,
            'file_ips', s.file_ips,
            'total_visits', s.total_visits,
            'file_clicks', s.file_clicks,
            'by_year', COALESCE(yj.year_counts, '{}'::json),
            'by_year_files', COALESCE(yj.year_file_counts, '{}'::json)
          )
          ORDER BY s.day_date DESC
        )
        FROM daily_summary s
        LEFT JOIN daily_year_json yj ON yj.day_date = s.day_date
      ),
      '[]'::json
    )
  )
  FROM overall o CROSS JOIN overlap_summary ov;
$$;

REVOKE ALL ON FUNCTION public.get_visit_analytics(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_visit_analytics(INT) TO service_role;

-- 6. Fast indexed top-N combined reader across the 3 tables for live dashboard logs
CREATE OR REPLACE FUNCTION public.get_recent_visit_logs(row_limit INT DEFAULT 200)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH combined AS (
    (
      SELECT ts, 'page_view'::text AS type, path, NULL::text AS subject, NULL::text AS folder, NULL::text AS file, ip, ua
      FROM public.page_view_logs
      ORDER BY ts DESC
      LIMIT LEAST(GREATEST(COALESCE(row_limit, 200), 1), 500)
    )
    UNION ALL
    (
      SELECT ts, 'folder_view'::text AS type, path, subject, folder, NULL::text AS file, ip, ua
      FROM public.folder_view_logs
      ORDER BY ts DESC
      LIMIT LEAST(GREATEST(COALESCE(row_limit, 200), 1), 500)
    )
    UNION ALL
    (
      SELECT ts, 'file_click'::text AS type, path, subject, folder, file, ip, ua
      FROM public.file_click_logs
      ORDER BY ts DESC
      LIMIT LEAST(GREATEST(COALESCE(row_limit, 200), 1), 500)
    )
  ),
  latest AS (
    SELECT ts, type, path, subject, folder, file, ip, ua
    FROM combined
    ORDER BY ts DESC
    LIMIT LEAST(GREATEST(COALESCE(row_limit, 200), 1), 500)
  )
  SELECT COALESCE(
    json_agg(
      json_build_object(
        'ts', l.ts,
        'type', l.type,
        'path', l.path,
        'subject', l.subject,
        'folder', l.folder,
        'file', l.file,
        'ip', l.ip,
        'ua', l.ua
      )
      ORDER BY l.ts DESC
    ),
    '[]'::json
  )
  FROM latest l;
$$;

REVOKE ALL ON FUNCTION public.get_recent_visit_logs(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recent_visit_logs(INT) TO service_role;
