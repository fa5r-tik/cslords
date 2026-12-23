-- Visitor Identity, Explicit Consent, Retention & Self-Deletion Migration
-- IMPORTANT: Review carefully and take a DB backup before running in production.
-- Non-destructive toward pre-existing historical rows in page_view_logs / folder_view_logs / file_click_logs:
-- backfills expires_at = ts + INTERVAL '90 days' without deleting any historical rows during migration.

-- 1. Core Visitor Identity & Device Tables
CREATE TABLE IF NOT EXISTS public.visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT UNIQUE,
  google_email TEXT,
  google_name TEXT,
  google_verified_at TIMESTAMPTZ,
  consent_status TEXT NOT NULL DEFAULT 'accepted'
    CHECK (consent_status IN ('accepted', 'declined', 'withdrawn')),
  consent_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '180 days')
);

CREATE TABLE IF NOT EXISTS public.visitor_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  fingerprint_hash TEXT,
  probable_match_visitor_id UUID REFERENCES public.visitors(id) ON DELETE SET NULL,
  match_confidence TEXT NOT NULL DEFAULT 'confirmed_cookie'
    CHECK (match_confidence IN ('confirmed_cookie', 'confirmed_google', 'probable_fingerprint')),
  last_ip TEXT,
  last_ua TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '180 days')
);

CREATE TABLE IF NOT EXISTS public.visitor_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  device_id UUID NOT NULL REFERENCES public.visitor_devices(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('page_view', 'folder_view', 'file_click', 'google_link')),
  match_source TEXT NOT NULL DEFAULT 'new'
    CHECK (match_source IN ('cookie', 'google', 'probable_fingerprint', 'new')),
  ip TEXT,
  ua TEXT,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '90 days')
);

-- Persistent anti-replay store for Google One Tap nonces across serverless instances
CREATE TABLE IF NOT EXISTS public.used_oauth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '15 minutes')
);

-- Non-PII daily aggregate archive: preserves visit & file-click counts after 90-day raw row deletion
CREATE TABLE IF NOT EXISTS public.daily_aggregate_stats (
  day_date DATE NOT NULL,
  year_slug TEXT NOT NULL DEFAULT '_general_',
  page_views BIGINT NOT NULL DEFAULT 0,
  folder_views BIGINT NOT NULL DEFAULT 0,
  file_clicks BIGINT NOT NULL DEFAULT 0,
  total_events BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (day_date, year_slug)
);

-- 2. Extend existing split log tables with device linking & 90-day retention (non-destructive)
ALTER TABLE public.page_view_logs
  ADD COLUMN IF NOT EXISTS device_id UUID REFERENCES public.visitor_devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS identity_visitor_id UUID REFERENCES public.visitors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.page_view_logs
SET expires_at = ts + INTERVAL '90 days'
WHERE expires_at IS NULL;

ALTER TABLE public.page_view_logs
  ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '90 days'),
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE public.folder_view_logs
  ADD COLUMN IF NOT EXISTS device_id UUID REFERENCES public.visitor_devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS identity_visitor_id UUID REFERENCES public.visitors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.folder_view_logs
SET expires_at = ts + INTERVAL '90 days'
WHERE expires_at IS NULL;

ALTER TABLE public.folder_view_logs
  ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '90 days'),
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE public.file_click_logs
  ADD COLUMN IF NOT EXISTS device_id UUID REFERENCES public.visitor_devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS identity_visitor_id UUID REFERENCES public.visitors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.file_click_logs
SET expires_at = ts + INTERVAL '90 days'
WHERE expires_at IS NULL;

ALTER TABLE public.file_click_logs
  ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '90 days'),
  ALTER COLUMN expires_at SET NOT NULL;

-- 3. Indexes for FK lookups, fingerprint fallback detection, and retention cleanup
CREATE INDEX IF NOT EXISTS idx_visitors_expires_at
  ON public.visitors (expires_at);

CREATE INDEX IF NOT EXISTS idx_visitor_devices_visitor_id
  ON public.visitor_devices (visitor_id);
CREATE INDEX IF NOT EXISTS idx_visitor_devices_probable_visitor_id
  ON public.visitor_devices (probable_match_visitor_id)
  WHERE probable_match_visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_devices_fingerprint_hash
  ON public.visitor_devices (fingerprint_hash)
  WHERE fingerprint_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_visitor_devices_expires_at
  ON public.visitor_devices (expires_at);

CREATE INDEX IF NOT EXISTS idx_visitor_visits_visitor_ts
  ON public.visitor_visits (visitor_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_visits_device_ts
  ON public.visitor_visits (device_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_visitor_visits_expires_at
  ON public.visitor_visits (expires_at);

CREATE INDEX IF NOT EXISTS idx_used_oauth_nonces_expires_at
  ON public.used_oauth_nonces (expires_at);

CREATE INDEX IF NOT EXISTS idx_page_view_logs_device_id
  ON public.page_view_logs (device_id) WHERE device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_page_view_logs_identity_visitor_id
  ON public.page_view_logs (identity_visitor_id) WHERE identity_visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_page_view_logs_expires_at
  ON public.page_view_logs (expires_at);

CREATE INDEX IF NOT EXISTS idx_folder_view_logs_device_id
  ON public.folder_view_logs (device_id) WHERE device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_folder_view_logs_identity_visitor_id
  ON public.folder_view_logs (identity_visitor_id) WHERE identity_visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_folder_view_logs_expires_at
  ON public.folder_view_logs (expires_at);

CREATE INDEX IF NOT EXISTS idx_file_click_logs_device_id
  ON public.file_click_logs (device_id) WHERE device_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_file_click_logs_identity_visitor_id
  ON public.file_click_logs (identity_visitor_id) WHERE identity_visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_file_click_logs_expires_at
  ON public.file_click_logs (expires_at);

-- 4. Strict RLS & service_role-only privileges
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.used_oauth_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_aggregate_stats ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.visitors, public.visitor_devices, public.visitor_visits, public.used_oauth_nonces, public.daily_aggregate_stats FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.visitors, public.visitor_devices, public.visitor_visits, public.used_oauth_nonces, public.daily_aggregate_stats TO service_role;

-- 5. Update public.get_visit_analytics(INT) combining live raw logs + archived non-PII aggregates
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
      COALESCE(pv.device_id::text, NULLIF(TRIM(pv.visitor_id), ''), NULLIF(TRIM(pv.ip), '')) AS cookie_vkey,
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
      COALESCE(fv.device_id::text, NULLIF(TRIM(fv.visitor_id), ''), NULLIF(TRIM(fv.ip), '')) AS cookie_vkey,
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
      COALESCE(fc.device_id::text, NULLIF(TRIM(fc.visitor_id), ''), NULLIF(TRIM(fc.ip), '')) AS cookie_vkey,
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
  archive_totals AS (
    SELECT
      COALESCE(SUM(total_events), 0)::BIGINT AS total_events,
      COALESCE(SUM(file_clicks), 0)::BIGINT AS file_clicks,
      COALESCE(SUM(total_events) FILTER (WHERE year_slug <> '_general_'), 0)::BIGINT AS all_years_events,
      COALESCE(SUM(file_clicks) FILTER (WHERE year_slug <> '_general_'), 0)::BIGINT AS all_years_file_clicks,
      COALESCE(SUM(total_events) FILTER (WHERE year_slug = '_general_'), 0)::BIGINT AS general_events
    FROM public.daily_aggregate_stats
  ),
  archive_year_totals AS (
    SELECT
      year_slug,
      COALESCE(SUM(total_events), 0)::BIGINT AS total_events,
      COALESCE(SUM(file_clicks), 0)::BIGINT AS file_clicks
    FROM public.daily_aggregate_stats
    WHERE year_slug <> '_general_'
    GROUP BY year_slug
  ),
  archive_daily AS (
    SELECT
      day_date,
      COALESCE(SUM(total_events), 0)::BIGINT AS total_visits,
      COALESCE(SUM(file_clicks), 0)::BIGINT AS file_clicks
    FROM public.daily_aggregate_stats
    GROUP BY day_date
  ),
  anon_year_stats AS (
    SELECT
      year_slug,
      COUNT(*)::BIGINT AS total_events,
      COUNT(*) FILTER (WHERE type = 'file_click')::BIGINT AS file_clicks
    FROM base
    WHERE clean_ip IS NULL AND year_slug IS NOT NULL
    GROUP BY year_slug
  ),
  anon_daily AS (
    SELECT
      day_date,
      COUNT(*)::BIGINT AS total_visits,
      COUNT(*) FILTER (WHERE type = 'file_click')::BIGINT AS file_clicks
    FROM base
    WHERE clean_ip IS NULL
    GROUP BY day_date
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
      COALESCE(SUM(iys.total_events), 0) + COALESCE(MAX(ayt.total_events), 0) + COALESCE(MAX(anyr.total_events), 0) AS total_events,
      COUNT(DISTINCT iys.clean_ip) AS unique_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE idg.year_count = 1) AS exclusive_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE idg.year_count >= 2) AS shared_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE iys.has_content) AS content_visitors,
      COUNT(DISTINCT iys.clean_ip) FILTER (WHERE iys.has_file) AS file_visitors,
      COALESCE(SUM(iys.file_clicks), 0) + COALESCE(MAX(ayt.file_clicks), 0) + COALESCE(MAX(anyr.file_clicks), 0) AS file_clicks
    FROM public.years y
    LEFT JOIN ip_year_stats iys ON iys.year_slug = y.slug
    LEFT JOIN ip_degree idg ON idg.clean_ip = iys.clean_ip
    LEFT JOIN archive_year_totals ayt ON ayt.year_slug = y.slug
    LEFT JOIN anon_year_stats anyr ON anyr.year_slug = y.slug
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
      COALESCE(di.day_date, ad.day_date, andy.day_date) AS day_date,
      COUNT(di.clean_ip) AS unique_ips,
      COUNT(di.clean_ip) FILTER (WHERE COALESCE(array_length(di.year_slugs, 1), 0) >= 2) AS multi_year_ips,
      COUNT(di.clean_ip) FILTER (WHERE COALESCE(array_length(di.year_slugs, 1), 0) = 0) AS general_only_ips,
      COUNT(di.clean_ip) FILTER (WHERE di.has_file) AS file_ips,
      COALESCE(SUM(di.ip_events), 0) + COALESCE(MAX(ad.total_visits), 0) + COALESCE(MAX(andy.total_visits), 0) AS total_visits,
      COALESCE(SUM(di.ip_file_clicks), 0) + COALESCE(MAX(ad.file_clicks), 0) + COALESCE(MAX(andy.file_clicks), 0) AS file_clicks
    FROM daily_ip di
    FULL OUTER JOIN archive_daily ad ON ad.day_date = di.day_date
    FULL OUTER JOIN anon_daily andy ON andy.day_date = COALESCE(di.day_date, ad.day_date)
    GROUP BY COALESCE(di.day_date, ad.day_date, andy.day_date)
    ORDER BY COALESCE(di.day_date, ad.day_date, andy.day_date) DESC
    LIMIT 90
  )
  SELECT json_build_object(
    'total_visits', o.total_visits + arc.total_events,
    'total_clicks', o.total_clicks + arc.file_clicks,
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
      'file_clicks', o.all_years_file_clicks + arc.all_years_file_clicks,
      'total_events', o.all_years_events + arc.all_years_events
    ),
    'general', json_build_object(
      'unique_visitors', o.general_visitors,
      'total_events', o.general_events + arc.general_events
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
  FROM overall o CROSS JOIN overlap_summary ov CROSS JOIN archive_totals arc;
$$;

REVOKE ALL ON FUNCTION public.get_visit_analytics(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_visit_analytics(INT) TO service_role;

-- 6. Retention Cleanup RPC: archives non-PII counts into daily_aggregate_stats, then purges expired raw rows
CREATE OR REPLACE FUNCTION public.cleanup_expired_visitor_data()
RETURNS JSON
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_archived BIGINT := 0;
  v_pv BIGINT := 0;
  v_fv BIGINT := 0;
  v_fc BIGINT := 0;
  v_vv BIGINT := 0;
  v_dev BIGINT := 0;
  v_vis BIGINT := 0;
  v_nonces BIGINT := 0;
BEGIN
  WITH expired_raw AS (
    SELECT
      (pv.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      COALESCE(s_slug.year_slug, y_dir.slug, '_general_') AS year_slug,
      'page_view'::text AS event_type
    FROM public.page_view_logs pv
    LEFT JOIN public.years y_dir
      ON pv.path LIKE '/y/%'
     AND y_dir.slug = split_part(trim(LEADING '/' FROM pv.path), '/', 2)
    LEFT JOIN public.subjects s_slug
      ON pv.path LIKE '/s/%'
     AND s_slug.slug = split_part(trim(LEADING '/' FROM pv.path), '/', 2)
    WHERE pv.expires_at <= now()

    UNION ALL

    SELECT
      (fv.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      COALESCE(s_slug.year_slug, s_name.year_slug, y_dir.slug, '_general_') AS year_slug,
      'folder_view'::text AS event_type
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
    WHERE fv.expires_at <= now()

    UNION ALL

    SELECT
      (fc.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      COALESCE(s_slug.year_slug, s_name.year_slug, y_dir.slug, '_general_') AS year_slug,
      'file_click'::text AS event_type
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
    WHERE fc.expires_at <= now()
  ),
  rollup AS (
    SELECT
      day_date,
      year_slug,
      COUNT(*) FILTER (WHERE event_type = 'page_view') AS pv_cnt,
      COUNT(*) FILTER (WHERE event_type = 'folder_view') AS fv_cnt,
      COUNT(*) FILTER (WHERE event_type = 'file_click') AS fc_cnt,
      COUNT(*) AS total_cnt
    FROM expired_raw
    GROUP BY day_date, year_slug
  )
  INSERT INTO public.daily_aggregate_stats (day_date, year_slug, page_views, folder_views, file_clicks, total_events, updated_at)
  SELECT day_date, year_slug, pv_cnt, fv_cnt, fc_cnt, total_cnt, now()
  FROM rollup
  ON CONFLICT (day_date, year_slug) DO UPDATE SET
    page_views = public.daily_aggregate_stats.page_views + EXCLUDED.page_views,
    folder_views = public.daily_aggregate_stats.folder_views + EXCLUDED.folder_views,
    file_clicks = public.daily_aggregate_stats.file_clicks + EXCLUDED.file_clicks,
    total_events = public.daily_aggregate_stats.total_events + EXCLUDED.total_events,
    updated_at = now();
  GET DIAGNOSTICS v_archived = ROW_COUNT;

  DELETE FROM public.page_view_logs WHERE expires_at <= now();
  GET DIAGNOSTICS v_pv = ROW_COUNT;

  DELETE FROM public.folder_view_logs WHERE expires_at <= now();
  GET DIAGNOSTICS v_fv = ROW_COUNT;

  DELETE FROM public.file_click_logs WHERE expires_at <= now();
  GET DIAGNOSTICS v_fc = ROW_COUNT;

  DELETE FROM public.visitor_visits WHERE expires_at <= now();
  GET DIAGNOSTICS v_vv = ROW_COUNT;

  DELETE FROM public.visitor_devices WHERE expires_at <= now();
  GET DIAGNOSTICS v_dev = ROW_COUNT;

  DELETE FROM public.visitors
  WHERE expires_at <= now()
     OR (
       google_sub IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.visitor_devices d WHERE d.visitor_id = visitors.id
       )
     );
  GET DIAGNOSTICS v_vis = ROW_COUNT;

  DELETE FROM public.used_oauth_nonces WHERE expires_at <= now();
  GET DIAGNOSTICS v_nonces = ROW_COUNT;

  RETURN json_build_object(
    'archive_buckets_upserted', v_archived,
    'page_view_logs_deleted', v_pv,
    'folder_view_logs_deleted', v_fv,
    'file_click_logs_deleted', v_fc,
    'visitor_visits_deleted', v_vv,
    'visitor_devices_deleted', v_dev,
    'visitors_deleted', v_vis,
    'nonces_deleted', v_nonces,
    'ran_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_visitor_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_visitor_data() TO service_role;

-- 7. User Self-Deletion RPC: deletes caller's data across ALL log & identity tables
CREATE OR REPLACE FUNCTION public.delete_visitor_identity_data(
  p_device_id UUID DEFAULT NULL,
  p_legacy_vid TEXT DEFAULT NULL,
  p_legacy_sid TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_visitor_id UUID := NULL;
  v_pv BIGINT := 0;
  v_fv BIGINT := 0;
  v_fc BIGINT := 0;
  v_vv BIGINT := 0;
  v_dev BIGINT := 0;
  v_vis BIGINT := 0;
BEGIN
  IF p_device_id IS NOT NULL THEN
    SELECT visitor_id INTO v_visitor_id FROM public.visitor_devices WHERE id = p_device_id;
  END IF;

  DELETE FROM public.page_view_logs
  WHERE (p_device_id IS NOT NULL AND device_id = p_device_id)
     OR (p_legacy_vid IS NOT NULL AND p_legacy_vid <> '' AND visitor_id = p_legacy_vid)
     OR (p_legacy_sid IS NOT NULL AND p_legacy_sid <> '' AND session_id = p_legacy_sid);
  GET DIAGNOSTICS v_pv = ROW_COUNT;

  DELETE FROM public.folder_view_logs
  WHERE (p_device_id IS NOT NULL AND device_id = p_device_id)
     OR (p_legacy_vid IS NOT NULL AND p_legacy_vid <> '' AND visitor_id = p_legacy_vid)
     OR (p_legacy_sid IS NOT NULL AND p_legacy_sid <> '' AND session_id = p_legacy_sid);
  GET DIAGNOSTICS v_fv = ROW_COUNT;

  DELETE FROM public.file_click_logs
  WHERE (p_device_id IS NOT NULL AND device_id = p_device_id)
     OR (p_legacy_vid IS NOT NULL AND p_legacy_vid <> '' AND visitor_id = p_legacy_vid)
     OR (p_legacy_sid IS NOT NULL AND p_legacy_sid <> '' AND session_id = p_legacy_sid);
  GET DIAGNOSTICS v_fc = ROW_COUNT;

  IF p_device_id IS NOT NULL THEN
    DELETE FROM public.visitor_visits WHERE device_id = p_device_id;
    GET DIAGNOSTICS v_vv = ROW_COUNT;

    DELETE FROM public.visitor_devices WHERE id = p_device_id;
    GET DIAGNOSTICS v_dev = ROW_COUNT;
  END IF;

  IF v_visitor_id IS NOT NULL THEN
    DELETE FROM public.visitors
    WHERE id = v_visitor_id
      AND NOT EXISTS (SELECT 1 FROM public.visitor_devices d WHERE d.visitor_id = v_visitor_id);
    GET DIAGNOSTICS v_vis = ROW_COUNT;
  END IF;

  RETURN json_build_object(
    'page_view_logs_deleted', v_pv,
    'folder_view_logs_deleted', v_fv,
    'file_click_logs_deleted', v_fc,
    'visitor_visits_deleted', v_vv,
    'visitor_devices_deleted', v_dev,
    'visitors_deleted', v_vis
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_visitor_identity_data(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_visitor_identity_data(UUID, TEXT, TEXT) TO service_role;

-- 8. Admin Analytics RPC for Unique / Returning Visitors & Devices
CREATE OR REPLACE FUNCTION public.get_visitor_identity_analytics()
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH visitor_stats AS (
    SELECT
      v.id,
      (COUNT(v.google_sub) > 0) AS has_google,
      v.google_email,
      v.google_name,
      v.consent_status,
      v.first_seen_at,
      v.last_seen_at,
      v.expires_at,
      COUNT(DISTINCT d.id) AS device_count,
      COUNT(DISTINCT vv.id) AS visit_count,
      COUNT(DISTINCT NULLIF(TRIM(vv.ip), '')) FILTER (WHERE NULLIF(TRIM(vv.ip), '') IS NOT NULL) AS distinct_ips,
      COALESCE(
        ARRAY_AGG(DISTINCT NULLIF(TRIM(vv.ip), '')) FILTER (WHERE NULLIF(TRIM(vv.ip), '') IS NOT NULL),
        ARRAY[]::TEXT[]
      ) AS ip_list,
      BOOL_OR(d.probable_match_visitor_id IS NOT NULL) AS has_probable_fp,
      BOOL_OR(vv.match_source = 'cookie' OR vv.match_source = 'google') AS has_confirmed_return,
      COALESCE(
        (
          SELECT json_agg(
            json_build_object(
              'device_id', d2.id,
              'match_confidence', d2.match_confidence,
              'probable_match_visitor_id', d2.probable_match_visitor_id,
              'last_ip', d2.last_ip,
              'last_ua', d2.last_ua,
              'first_seen_at', d2.first_seen_at,
              'last_seen_at', d2.last_seen_at,
              'expires_at', d2.expires_at
            )
            ORDER BY d2.last_seen_at DESC
          )
          FROM public.visitor_devices d2
          WHERE d2.visitor_id = v.id
        ),
        '[]'::json
      ) AS devices
    FROM public.visitors v
    LEFT JOIN public.visitor_devices d ON d.visitor_id = v.id
    LEFT JOIN public.visitor_visits vv ON vv.visitor_id = v.id
    GROUP BY v.id
  ),
  totals AS (
    SELECT
      COUNT(*) AS unique_visitors,
      COUNT(*) FILTER (WHERE visit_count >= 2 OR device_count >= 2 OR distinct_ips >= 2) AS returning_visitors,
      COUNT(*) FILTER (WHERE distinct_ips >= 2) AS ip_changed_returning_visitors,
      COUNT(*) FILTER (WHERE has_confirmed_return OR device_count >= 2) AS confirmed_returning_visitors,
      COUNT(*) FILTER (WHERE has_google) AS google_linked_visitors,
      COUNT(*) FILTER (WHERE has_probable_fp) AS probable_fp_visitors,
      COALESCE(SUM(device_count), 0) AS total_devices,
      COALESCE(SUM(visit_count), 0) AS total_tracked_visits
    FROM visitor_stats
  )
  SELECT json_build_object(
    'totals', json_build_object(
      'unique_visitors', t.unique_visitors,
      'returning_visitors', t.returning_visitors,
      'ip_changed_returning_visitors', t.ip_changed_returning_visitors,
      'confirmed_returning_visitors', t.confirmed_returning_visitors,
      'google_linked_visitors', t.google_linked_visitors,
      'probable_fp_visitors', t.probable_fp_visitors,
      'total_devices', t.total_devices,
      'total_tracked_visits', t.total_tracked_visits
    ),
    'visitors', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', vs.id,
            'has_google', vs.has_google,
            'google_email', vs.google_email,
            'google_name', vs.google_name,
            'consent_status', vs.consent_status,
            'first_seen_at', vs.first_seen_at,
            'last_seen_at', vs.last_seen_at,
            'expires_at', vs.expires_at,
            'device_count', vs.device_count,
            'visit_count', vs.visit_count,
            'distinct_ips', vs.distinct_ips,
            'ip_list', vs.ip_list,
            'has_probable_fp', vs.has_probable_fp,
            'devices', vs.devices
          )
          ORDER BY vs.last_seen_at DESC
        )
        FROM (SELECT * FROM visitor_stats ORDER BY last_seen_at DESC LIMIT 100) vs
      ),
      '[]'::json
    )
  )
  FROM totals t;
$$;

REVOKE ALL ON FUNCTION public.get_visitor_identity_analytics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_visitor_identity_analytics() TO service_role;
