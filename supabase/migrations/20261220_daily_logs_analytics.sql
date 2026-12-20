-- Daily IP & Academic Year Breakdown Analytics Migration
-- Extends public.get_visit_analytics(window_minutes INT) with a 'daily' array
-- aggregated by Cairo calendar date ('Africa/Cairo'), including per-year IPs,
-- per-year file opener IPs, both/multi-year IPs, general-only IPs, and totals.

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
      (v.ts AT TIME ZONE 'Africa/Cairo')::date AS day_date,
      v.type,
      v.path,
      NULLIF(TRIM(v.ip), '') AS clean_ip,
      COALESCE(NULLIF(TRIM(v.visitor_id), ''), NULLIF(TRIM(v.ip), '')) AS cookie_vkey,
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
