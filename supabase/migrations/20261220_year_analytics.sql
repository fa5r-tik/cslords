-- Per-Year & File Visitor Analytics Upgrade
-- Backward-compatible update to public.get_visit_analytics(window_minutes INT)
-- Adds deduplicated per-year, all-years, and general visitor/file-click stats.

CREATE INDEX IF NOT EXISTS idx_visit_logs_path
  ON public.visit_logs(path);

CREATE INDEX IF NOT EXISTS idx_visit_logs_subject
  ON public.visit_logs(subject);

CREATE OR REPLACE FUNCTION public.get_visit_analytics(window_minutes INT DEFAULT 5)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH base AS (
    SELECT
      v.ts,
      v.type,
      v.path,
      NULLIF(TRIM(v.ip), '') AS clean_ip,
      COALESCE(NULLIF(TRIM(v.visitor_id), ''), NULLIF(TRIM(v.ip), '')) AS vkey,
      COALESCE(
        s_slug.year_slug,
        s_name.year_slug,
        y_dir.slug
      ) AS year_slug
    FROM public.visit_logs v
    LEFT JOIN public.years y_dir
      ON v.path LIKE '/y/%'
     AND y_dir.slug = split_part(trim(LEADING '/' FROM v.path), '/', 2)
    LEFT JOIN public.subjects s_slug
      ON v.path LIKE '/s/%'
     AND s_slug.slug = split_part(trim(LEADING '/' FROM v.path), '/', 2)
    LEFT JOIN public.subjects s_name
      ON s_slug.id IS NULL
     AND v.subject IS NOT NULL
     AND lower(s_name.name) = lower(v.subject)
  ),
  overall AS (
    SELECT
      COUNT(*) AS total_visits,
      COUNT(*) FILTER (WHERE type = 'file_click') AS total_clicks,
      COUNT(DISTINCT clean_ip) AS unique_ips,
      COUNT(DISTINCT vkey) AS unique_visitors,
      COUNT(DISTINCT vkey) FILTER (
        WHERE ts >= NOW() - make_interval(mins => GREATEST(1, COALESCE(window_minutes, 5)))
      ) AS online_now,
      COUNT(DISTINCT vkey) FILTER (WHERE year_slug IS NOT NULL) AS all_years_visitors,
      COUNT(DISTINCT vkey) FILTER (
        WHERE year_slug IS NOT NULL AND (type = 'file_click' OR path LIKE '/s/%')
      ) AS all_years_content_visitors,
      COUNT(DISTINCT vkey) FILTER (
        WHERE year_slug IS NOT NULL AND type = 'file_click'
      ) AS all_years_file_visitors,
      COUNT(*) FILTER (WHERE year_slug IS NOT NULL AND type = 'file_click') AS all_years_file_clicks,
      COUNT(*) FILTER (WHERE year_slug IS NOT NULL) AS all_years_events,
      COUNT(DISTINCT vkey) FILTER (WHERE year_slug IS NULL) AS general_visitors,
      COUNT(*) FILTER (WHERE year_slug IS NULL) AS general_events
    FROM base
  ),
  years_agg AS (
    SELECT
      y.slug AS year_slug,
      y.name,
      y.name_ar,
      y.sort_order,
      COUNT(b.type) AS total_events,
      COUNT(DISTINCT b.vkey) AS unique_visitors,
      COUNT(DISTINCT b.vkey) FILTER (
        WHERE b.type = 'file_click' OR b.path LIKE '/s/%'
      ) AS content_visitors,
      COUNT(DISTINCT b.vkey) FILTER (WHERE b.type = 'file_click') AS file_visitors,
      COUNT(b.type) FILTER (WHERE b.type = 'file_click') AS file_clicks
    FROM public.years y
    LEFT JOIN base b ON b.year_slug = y.slug
    GROUP BY y.slug, y.name, y.name_ar, y.sort_order
    ORDER BY y.sort_order ASC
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
      'content_visitors', o.all_years_content_visitors,
      'file_visitors', o.all_years_file_visitors,
      'file_clicks', o.all_years_file_clicks,
      'total_events', o.all_years_events
    ),
    'general', json_build_object(
      'unique_visitors', o.general_visitors,
      'total_events', o.general_events
    )
  )
  FROM overall o;
$$;

REVOKE ALL ON FUNCTION public.get_visit_analytics(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_visit_analytics(INT) TO service_role;
