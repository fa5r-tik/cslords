-- Include geo-blocked events cleanly in get_security_analytics()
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
      (action IN ('rate-limited', 'locked-login', 'ip-blocked', 'geo-blocked')) AS is_blocked
    FROM public.audit_logs
    WHERE action IN ('failed-login', 'sqli-attempt', 'xss-attempt', 'rate-limited', 'security-alert', 'locked-login', 'ip-blocked', 'geo-blocked')
       OR COALESCE(username, '') ~* '([''";]|--|/\*|\m(elt|union\s+select|sleep|benchmark)\M)'
  ),
  sec_classified AS (
    SELECT
      *,
      CASE
        WHEN is_sqli THEN 'sqli-attempt'
        WHEN is_xss THEN 'xss-attempt'
        WHEN action = 'geo-blocked' THEN 'geo-blocked'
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
  active_blocks AS (
    SELECT ip, reason, blocked_by, strike_count, expires_at, created_at, updated_at
    FROM public.blocked_ips
    WHERE active = TRUE
      AND (expires_at IS NULL OR expires_at > NOW())
    ORDER BY updated_at DESC
  ),
  ip_agg AS (
    SELECT
      sc.clean_ip AS ip,
      COUNT(*) AS total_attempts,
      COUNT(*) FILTER (WHERE sc.is_sqli) AS sqli_count,
      COUNT(*) FILTER (WHERE sc.is_xss) AS xss_count,
      COUNT(*) FILTER (WHERE sc.is_blocked) AS blocked_count,
      COUNT(*) FILTER (WHERE NOT sc.is_sqli AND NOT sc.is_xss AND NOT sc.is_blocked) AS failed_count,
      MIN(sc.ts) AS first_ts,
      MAX(sc.ts) AS last_ts,
      COALESCE(ARRAY_AGG(DISTINCT sc.clean_ua) FILTER (WHERE sc.clean_ua IS NOT NULL), ARRAY[]::TEXT[]) AS user_agents,
      EXISTS(SELECT 1 FROM active_blocks ab WHERE ab.ip = sc.clean_ip) AS is_blocked_now,
      json_agg(
        json_build_object(
          'ts', sc.ts,
          'action', sc.effective_action,
          'raw_action', sc.action,
          'username', sc.username,
          'target', sc.target,
          'ua', sc.clean_ua
        )
        ORDER BY sc.ts DESC
      ) FILTER (WHERE sc.rn <= 400) AS events
    FROM sec_classified sc
    GROUP BY sc.clean_ip
    ORDER BY MAX(sc.ts) DESC, COUNT(*) DESC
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
      'active_blocks', (SELECT COUNT(*) FROM active_blocks),
      'latest_ts', t.latest_ts
    ),
    'blocked_ips', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'ip', ab.ip,
            'reason', ab.reason,
            'blocked_by', ab.blocked_by,
            'strike_count', ab.strike_count,
            'expires_at', ab.expires_at,
            'created_at', ab.created_at,
            'updated_at', ab.updated_at
          )
          ORDER BY ab.updated_at DESC
        )
        FROM active_blocks ab
      ),
      '[]'::json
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
            'is_blocked_now', ia.is_blocked_now,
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
