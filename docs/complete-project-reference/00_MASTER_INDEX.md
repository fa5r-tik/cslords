# CS Lords — Complete Engineering Reference (Master Index)

**Project:** CS Lords (`https://cslords.it`)  
**Organization:** Mix Host  
**Branch:** `feature/admin-dashboard-redesign`  
**Mode:** Read-Only Forensic Documentation

---

## 1. Repository & Architecture Summary (`VERIFIED IN SOURCE`)
- **Framework**: Next.js `^14.2.35` (App Router), React `18.3.1`, TypeScript `5.5.4`, Tailwind CSS `3.4.13` (`package.json`).
- **Database**: Supabase PostgreSQL via PostgREST (`lib/storage.ts`, `app/api/exams/score/route.ts`).
- **Authentication**: HS256 JWT (`jose`) in `httpOnly`, `sameSite: strict` cookie `admin_session` (`lib/auth.ts`, `middleware.ts`).
- **RBAC**: `owner` (full access + `/api/admin/users`) and `editor` (scoped by `years[]`, `subjects[]`, `folders[]` as `subject:folder`, and action flags).

## 2. Routes & Pages (`VERIFIED IN SOURCE`)
- **Public**: `/` (`app/page.tsx`), `/y/[year]` (`app/y/[year]/page.tsx`), `/y/[year]/[section]` (`app/y/[year]/[section]/page.tsx`), `/s/[subject]` (`app/s/[subject]/page.tsx`), `/s/[subject]/[folder]` (`app/s/[subject]/[folder]/page.tsx`), `/gpa` (`app/gpa/page.tsx`), `/exams` (`app/exams/page.tsx`), `/exams/[slug]` (`app/exams/[slug]/page.tsx`), `/staff` (`app/staff/page.tsx`), `/whatsapp` (`app/whatsapp/page.tsx`).
- **Admin**: `/admin/login` (`app/admin/login/page.tsx`), `/admin` (`app/admin/page.tsx`).
- **APIs**: `/api/admin/login`, `/api/admin/logout`, `/api/admin/logs`, `/api/admin/users`, `/api/admin/years`, `/api/admin/sections`, `/api/admin/subjects`, `/api/admin/folders`, `/api/admin/files`, `/api/admin/staff`, `/api/track`, `/api/go/[fileId]`, `/api/exams/score`.

## 3. Core Business Rules & Formulas (`VERIFIED IN SOURCE`)
- **GPA Calculator** (`components/GpaCalculator.tsx`):
  - `termGpa = termPoints / termGpaHours`
  - `cgpa = (prevGpaNum * gpaHoursNum + termPoints) / (gpaHoursNum + nonRetakeTermGpaHours)`
  - `totalPassed = earnedHoursNum + newPassedHours`
  - `Retake` caps grade points at `3.0` (`B`); `I` and `W` excluded; `P` adds to `newPassedHours` only.
- **Exam Bank** (`lib/exams/cpp-year1.json`, `components/ExamPlayer.tsx`): 3 models × 25 MCQs, `localStorage` one-time lock (`exam_done_${examSlug}_${model.id}`), leaderboard sorted by `score DESC, created_at ASC`.
- **Analytics** (`supabase/migrations/20261216_logging_upgrade.sql`, `lib/storage.ts`): `get_visit_analytics(5)` RPC for `total_visits`, `total_clicks`, `unique_ips`, `unique_visitors`, `online_now`.

## 4. Related Reference Documents
- [PROJECT_DOCUMENTATION.md](file:///c:/Users/abdul/Downloads/study-hub/PROJECT_DOCUMENTATION.md)
- [PROJECT_BLUEPRINT_UI_UX.md](file:///c:/Users/abdul/Downloads/study-hub/PROJECT_BLUEPRINT_UI_UX.md)
- [LOGGING_SYSTEM_UPGRADE_REPORT.md](file:///c:/Users/abdul/Downloads/study-hub/LOGGING_SYSTEM_UPGRADE_REPORT.md)
- [docs/final-audit/PROJECT_AUDIT.md](file:///c:/Users/abdul/Downloads/study-hub/docs/final-audit/PROJECT_AUDIT.md)
- [docs/redesign/ADMIN_DASHBOARD_REDESIGN_REPORT.md](file:///c:/Users/abdul/Downloads/study-hub/docs/redesign/ADMIN_DASHBOARD_REDESIGN_REPORT.md)
