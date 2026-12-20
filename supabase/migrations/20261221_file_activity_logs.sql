-- File & Content Activity Logs Analytics Function
-- Returns exact totals + up to 400 detailed file, folder, subject, year, section, and approval events.

CREATE OR REPLACE FUNCTION public.get_file_activity_logs()
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH file_events AS (
    SELECT
      id,
      ts,
      action,
      COALESCE(username, 'unknown') AS username,
      target,
      after_data,
      ip,
      ua
    FROM public.audit_logs
    WHERE action LIKE 'files.%'
       OR action LIKE 'folders.%'
       OR action LIKE 'subjects.%'
       OR action LIKE 'years.%'
       OR action LIKE 'sections.%'
       OR action LIKE 'approval.%'
  ),
  totals AS (
    SELECT
      COUNT(*) AS total_events,
      COUNT(*) FILTER (WHERE action IN ('files.add', 'files.bulk-add')) AS file_adds,
      COALESCE(SUM(
        CASE
          WHEN action = 'files.bulk-add' AND after_data IS NOT NULL AND jsonb_typeof(after_data) = 'array'
            THEN jsonb_array_length(after_data)
          WHEN action = 'files.add' THEN 1
          ELSE 0
        END
      ), 0) AS files_added_items,
      COUNT(*) FILTER (WHERE action = 'files.update') AS file_updates,
      COUNT(*) FILTER (WHERE action = 'files.delete') AS file_deletes,
      COUNT(*) FILTER (
        WHERE action LIKE 'folders.%'
           OR action LIKE 'subjects.%'
           OR action LIKE 'years.%'
           OR action LIKE 'sections.%'
      ) AS content_changes,
      COUNT(*) FILTER (WHERE action LIKE 'approval.%') AS approvals,
      MAX(ts) AS latest_ts
    FROM file_events
  ),
  recent AS (
    SELECT *
    FROM file_events
    ORDER BY ts DESC, id DESC
    LIMIT 400
  )
  SELECT json_build_object(
    'totals', json_build_object(
      'total_events', t.total_events,
      'file_adds', t.file_adds,
      'files_added_items', t.files_added_items,
      'file_updates', t.file_updates,
      'file_deletes', t.file_deletes,
      'content_changes', t.content_changes,
      'approvals', t.approvals,
      'latest_ts', t.latest_ts
    ),
    'logs', COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', r.id,
            'ts', r.ts,
            'action', r.action,
            'username', r.username,
            'target', r.target,
            'after', r.after_data,
            'ip', r.ip,
            'ua', r.ua
          )
          ORDER BY r.ts DESC, r.id DESC
        )
        FROM recent r
      ),
      '[]'::json
    )
  )
  FROM totals t;
$$;

REVOKE ALL ON FUNCTION public.get_file_activity_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_file_activity_logs() TO service_role;
