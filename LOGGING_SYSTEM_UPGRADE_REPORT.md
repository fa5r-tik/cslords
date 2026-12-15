# CS Lords — Logging System Upgrade Report

**Project:** CS Lords (`https://cslords.it`)  
**Date:** 2026-12-16  
**Scope:** Visit tracking, Online Now accuracy, database-side analytics aggregation, removal of hardcoded offsets, admin logout auditing, and live dashboard optimization.

---

## 1. Original Problems Discovered & Root Causes

| # | Problem | Root Cause | Status |
|---|---|---|---|
| 1 | Duplicate/redundant page view tracking on React StrictMode / rapid renders | `components/Tracker.tsx` had no deduplication guard on `useEffect([path])` | **FIXED** |
| 2 | `Unique IPs` and `Online Now` capped at 1,000 rows | Supabase PostgREST defaults to 1,000 rows per `GET`; `uniqueIps` and `onlineNow` were computed in JS from `visitLogs` | **FIXED** |
| 3 | `Online Now` relied solely on `ip` | `visitor_id` and `session_id` were not persisted in `visit_logs`, causing users behind shared NAT/Wi-Fi to merge | **FIXED** |
| 4 | Artificial display offsets (`+284`/`+2300`/`+800`) | Hardcoded offsets in `app/admin/page.tsx` and `app/api/admin/logs/route.ts` | **FIXED** |
| 5 | Missing admin `logout` audit event | No `/api/admin/logout` endpoint or Logout button existed | **FIXED** |
| 6 | Aggressive 1-second polling even in background tabs | `AdminPanel.tsx` polled `/api/admin/logs` every `1000ms` regardless of `canViewLogs` or `document.visibilityState` | **FIXED** |
| 7 | Silent database errors in `logVisit()` | `logVisit()` swallowed errors with empty `catch {}` | **FIXED** |

---

## 2. Files Modified
- [components/Tracker.tsx](file:///c:/Users/abdul/Downloads/study-hub/components/Tracker.tsx): Added `lastTracked` ref deduplication (1.5s window per path).
- [lib/track.ts](file:///c:/Users/abdul/Downloads/study-hub/lib/track.ts): Returned `logVisit(...)` Promise so `await record(...)` completes before serverless termination.
- [lib/storage.ts](file:///c:/Users/abdul/Downloads/study-hub/lib/storage.ts): Added `getVisitAnalytics(windowMinutes)` calling Supabase RPC `get_visit_analytics`, updated `logVisit()` to persist `visitor_id` & `session_id` with graceful fallback and `console.error` observability.
- [app/admin/page.tsx](file:///c:/Users/abdul/Downloads/study-hub/app/admin/page.tsx): Removed hardcoded offsets; wired `getVisitAnalytics(5)` with `getVisitCounts()` fallback.
- [app/api/admin/logs/route.ts](file:///c:/Users/abdul/Downloads/study-hub/app/api/admin/logs/route.ts): Removed hardcoded offsets; wired `getVisitAnalytics(5)` and returned `uniqueVisitors`.
- [components/AdminPanel.tsx](file:///c:/Users/abdul/Downloads/study-hub/components/AdminPanel.tsx): Added `Unique Visitors` stat card, `Logout` button, `canViewLogs` guard on polling, `document.visibilityState === "visible"` check, and `3000ms` polling interval.

## 3. Files Created
- [app/api/admin/logout/route.ts](file:///c:/Users/abdul/Downloads/study-hub/app/api/admin/logout/route.ts): Records `logout` in `audit_logs` and clears `admin_session` cookie.
- [supabase/migrations/20261216_logging_upgrade.sql](file:///c:/Users/abdul/Downloads/study-hub/supabase/migrations/20261216_logging_upgrade.sql): Backward-compatible migration adding `visitor_id`, `session_id`, indexes, and `get_visit_analytics(INT)` RPC.

---

## 4. Database Changes & SQL Migration
- **Backward-Compatible**: Does not drop tables or delete historical rows.
- **New Columns**: `visitor_id TEXT`, `session_id TEXT` on `public.visit_logs`.
- **New Indexes**: `idx_visit_logs_visitor_ts (visitor_id, ts DESC)`, `idx_visit_logs_type (type)`.
- **New RPC**: `public.get_visit_analytics(window_minutes INT DEFAULT 5)` returning exact `total_visits`, `total_clicks`, `unique_ips`, `unique_visitors`, and `online_now`.

---

## 5. Security & Performance Improvements
- **RBAC**: `/api/admin/logs` enforces `canViewLogs`; `AdminPanel` only polls when `permissions.canViewLogs` is `true`.
- **Logout Auditing**: Admin logouts are now recorded server-side in `audit_logs`.
- **Polling Load**: Reduced from `1000ms` unconditional to `3000ms` only when tab is visible and no request is in flight.

---

## 6. Tests Performed & Results
- `npx tsc --noEmit`: **VERIFIED** (0 errors).
- `npm run lint`: **WARNING** (no `lint` script in `package.json`).
- Live browser & production database RPC execution: **REQUIRES MANUAL ACTION** (run the SQL migration in Supabase SQL Editor and deploy to Vercel).

---

## 7. Manual Production Deployment Steps
1. Open **Supabase Dashboard → SQL Editor → New Query** and run [supabase/migrations/20261216_logging_upgrade.sql](file:///c:/Users/abdul/Downloads/study-hub/supabase/migrations/20261216_logging_upgrade.sql).
2. Commit and push the updated code to GitHub (`main`) so Vercel deploys the changes.
