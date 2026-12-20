-- Database Privilege Hardening, Performance Indexes, and Security Attack Analytics RPC
-- Preserves all historical audit_logs rows and enforces least-privilege for anon/authenticated/PUBLIC.

-- 1. Revoke direct table/sequence/function grants from PUBLIC, anon, and authenticated
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;

-- 2. Security & Performance Indexes (rate-limiting + audit queries + missing FK index)
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_ts
  ON public.audit_logs(action, ts DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ip_ts
  ON public.audit_logs(ip, ts DESC);

CREATE INDEX IF NOT EXISTS idx_student_lecture_progress_file_id
  ON public.student_lecture_progress(file_id);

-- 3. Persistent Security & Attack Analytics Function (keeps all historical attack rows)
CREATE OR REPLACE FUNCTION public.get_security_analytics()
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH sec_raw AS (
    SELECT
      id,
      ts,
      action,
      COALESCE(username, '') AS username,
      target,
      after_data,
      COALESCE(NULLIF(TRIM(ip), ''), 'unknown') AS clean_ip,
      NULLIF(TRIM(ua), '') AS clean_ua,
      (
        action = 'sqli-attempt'
        OR (
          action = 'failed-login'
          AND COALESCE(username, '') ~* '([''";=()<>\\]|--|/\*|\*/|\m(elt|union|select|sleep|benchmark|waitfor|extractvalue)\M)'
        )
      ) AS is_sqli,
      (
        action = 'xss-attempt'
        OR (
          action = 'failed-login'
          AND COALESCE(username, '') ~* '(<\s*script|onerror\s*=|onload\s*=|javascript:)'
        )
      ) AS is_xss,
      (action IN ('rate-limited', 'locked-login')) AS is_blocked
    FROM public.audit_logs
    WHERE action IN ('failed-login', 'sqli-attempt', 'xss-attempt', 'rate-limited', 'security-alert', 'locked-login')
       OR COALESCE(username, '') ~* '([''";]|--|/\*|\m(elt|union\s+select|sleep|benchmark)\M)'
  ),
  sec_classified AS (
    SELECT
      *,
      CASE
        WHEN is_sqli THEN 'sqli-attempt'
        WHEN is_xss THEN 'xss-attempt'
        WHEN is_blocked THEN 'rate-limited'
        ELSE action
      END AS effective_action,
      row_number() OVER (PARTITION BY clean_ip ORDER BY ts DESC) AS rn
    FROM sec_raw
  ),
  totals AS (
    SELECT
      COUNT(*) AS total_events,
      COUNT(DISTINCT clean_ip) AS attacker_ips,
      COUNT(*) FILTER (WHERE is_sqli) AS sqli_attempts,
      COUNT(*) FILTER (WHERE is_xss) AS xss_attempts,
      COUNT(*) FILTER (WHERE is_blocked) AS blocked_attempts,
      COUNT(*) FILTER (WHERE NOT is_sqli AND NOT is_xss AND NOT is_blocked) AS failed_logins,
      MAX(ts) AS latest_ts
    FROM sec_classified
  ),
  ip_agg AS (
    SELECT
      clean_ip AS ip,
      COUNT(*) AS total_attempts,
      COUNT(*) FILTER (WHERE is_sqli) AS sqli_count,
      COUNT(*) FILTER (WHERE is_xss) AS xss_count,
      COUNT(*) FILTER (WHERE is_blocked) AS blocked_count,
      COUNT(*) FILTER (WHERE NOT is_sqli AND NOT is_xss AND NOT is_blocked) AS failed_count,
      MIN(ts) AS first_ts,
      MAX(ts) AS last_ts,
      COALESCE(ARRAY_AGG(DISTINCT clean_ua) FILTER (WHERE clean_ua IS NOT NULL), ARRAY[]::TEXT[]) AS user_agents,
      json_agg(
        json_build_object(
          'ts', ts,
          'action', effective_action,
          'raw_action', action,
          'username', username,
          'target', target,
          'ua', clean_ua
        )
        ORDER BY ts DESC
      ) FILTER (WHERE rn <= 400) AS events
    FROM sec_classified
    GROUP BY clean_ip
    ORDER BY MAX(ts) DESC, COUNT(*) DESC
    LIMIT 50
  )
  SELECT json_build_object(
    'totals', json_build_object(
      'total_events', t.total_events,
      'attacker_ips', t.attacker_ips,
      'sqli_attempts', t.sqli_attempts,
      'xss_attempts', t.xss_attempts,
      'blocked_attempts', t.blocked_attempts,
      'failed_logins', t.failed_logins,
      'latest_ts', t.latest_ts
    ),
    'by_ip', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'ip', ia.ip,
            'total_attempts', ia.total_attempts,
            'sqli_count', ia.sqli_count,
            'xss_count', ia.xss_count,
            'blocked_count', ia.blocked_count,
            'failed_count', ia.failed_count,
            'first_ts', ia.first_ts,
            'last_ts', ia.last_ts,
            'user_agents', ia.user_agents,
            'events', COALESCE(ia.events, '[]'::json)
          )
          ORDER BY ia.last_ts DESC, ia.total_attempts DESC
        )
        FROM ip_agg ia
      ),
      '[]'::json
    )
  )
  FROM totals t;
$$;

REVOKE ALL ON FUNCTION public.get_security_analytics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_security_analytics() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_visit_analytics(INT) TO service_role;
