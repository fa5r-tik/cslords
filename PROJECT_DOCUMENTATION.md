# CS Lords — Complete Project Documentation

**Project:** CS Lords (`study-hub`)  
**Production Domain:** `https://cslords.it`  
**Developer / Organization:** Mix Host  
**Documentation Scope:** Codebase, architecture, Supabase relational database, authentication & RBAC, complete logging system, API reference, and deployment.

---

## 1. Executive Summary

**CS Lords** is a Next.js 14 (App Router) web platform built for Computer Science & Information Technology students (Ahram Canadian University community). It provides:
- **Organized Study Materials**: Academic Years → optional Sections (e.g., Official / Student Summaries) → Subjects → Categories (`Lecture`, `Tutorial`, `Lab`, etc.) → Files (direct links & Google Drive links).
- **ACU 2023 Bylaw GPA Calculator** (`/gpa`): Semester & Cumulative GPA calculator with `GPA Hours` vs `Earned Hours` separation, `Retake` capping (`3.0` / `B`), `P`/`I`/`W` handling, and `localStorage` persistence.
- **Interactive Exam Question Bank** (`/exams`, `/exams/cpp-year1`): 3 models × 25 MCQs (75 questions), student name gate, one-time submission lock (`localStorage`), explanation review mode, and Supabase-backed leaderboard.
- **Doctors & TAs Directory** (`/staff`): Searchable staff directory with direct Microsoft Teams chat links (`https://teams.microsoft.com/l/chat/0/0?users=...`).
- **WhatsApp Groups Selector** (`/whatsapp`): Year-based WhatsApp group links.
- **Admin Dashboard** (`/admin`): Tabbed management interface (`Content`, `Staff Emails`, `Live Logs`, `Exam Leaderboard`, `Users & Permissions`) with granular per-year, per-subject, and per-category (`subject:folder`) RBAC, plus 1-second live-polling analytics.

---

## 2. Technology Stack

| Layer | Technology / Library | Version (from `package.json`) |
|---|---|---|
| Framework | Next.js (App Router) | `^14.2.35` |
| UI Library | React / React DOM | `18.3.1` |
| Language | TypeScript | `5.5.4` |
| Styling | Tailwind CSS | `3.4.13` |
| Validation | Zod | `3.23.8` |
| Auth / JWT | `jose` (HS256 JWT) | `5.9.6` |
| Password Hashing | `bcryptjs` | `2.4.3` |
| User-Agent Parsing | `ua-parser-js` | `1.0.39` |
| Database | Supabase (PostgreSQL via PostgREST) | Managed |
| Hosting | Vercel | `vercel.json` |

---

## 3. Project Structure

- `app/layout.tsx`: Root layout, Google Fonts (`Cairo`, `Inter`), metadata & favicon, `DisclaimerBanner`, `Background`, `Tracker`, header (`Cs Lords`, `GPA Calculator`, `LangToggle`), footer (Mix Host links), and floating buttons (`Doctors & TAs`, `cs lords whatsapp group`).
- `app/page.tsx`: Home page — displays Academic Year cards (`/y/[year]`).
- `app/y/[year]/page.tsx`: Displays Sections (if configured on the year) or Subjects directly via `SubjectGrid`.
- `app/y/[year]/[section]/page.tsx`: Displays Subjects belonging to a specific Year Section.
- `app/s/[subject]/page.tsx`: Displays Categories (folders) inside a Subject.
- `app/s/[subject]/[folder]/page.tsx`: Displays Files inside a Category; clicking a file hits `/api/go/[fileId]`.
- `app/gpa/page.tsx` & `components/GpaCalculator.tsx`: ACU 2023 Bylaw GPA Calculator.
- `app/exams/page.tsx`, `app/exams/[slug]/page.tsx`, `components/ExamPlayer.tsx`, `lib/exams/`: Exam Question Bank & player.
- `app/staff/page.tsx` & `components/StaffList.tsx`: Doctors & TAs email directory.
- `app/whatsapp/page.tsx`: Academic year WhatsApp group selector.
- `app/admin/login/page.tsx` & `app/admin/page.tsx`: Admin login and server-rendered dashboard.
- `components/AdminPanel.tsx`: Main client dashboard (`Content`, `Staff Emails`, `Live Logs`, `Exam Leaderboard`, `Users & Permissions`).
- `components/UsersManager.tsx`: Owner-only user creation, permission editing (`ScopePicker`), disable/enable, and deletion.
- `components/DisclaimerBanner.tsx`: Arabic unofficial-site banner (hidden on `/admin*`).
- `components/Tracker.tsx`: Client-side route-change tracker (`POST /api/track`).
- `lib/storage.ts`: Supabase PostgREST adapter (`storage.read`, `storage.write`, `getVisitCounts`, `logVisit`).
- `lib/auth.ts`: JWT session (`makeSession`, `getSession`), `login`, `getPermissions`, `hasScope`, `audit`, `clientIp`.
- `lib/content.ts` & `lib/years.ts`: Content types, `getYears`, `getStaffEmails`, `parseDrive`, `parseLink`, `fileType`, `slugify`.
- `lib/track.ts`: `record()` helper for visit/click tracking.
- `middleware.ts`: Protects `/admin/:path*` and `/api/admin/:path*` with JWT verification and same-origin CSRF check.

---

## 4. Application Architecture

- **Rendering**: Public pages (`app/page.tsx`, `app/y/...`, `app/s/...`, `app/staff/page.tsx`, `app/admin/page.tsx`) use `export const dynamic = "force-dynamic"` so database updates appear immediately without stale ISR cache.
- **Client-Server Communication**: Client components (`AdminPanel`, `UsersManager`, `ExamPlayer`, `Tracker`) call Next.js Route Handlers (`/api/...`) using `fetch`.
- **Database Access**: All Supabase PostgREST calls happen strictly on the server (`lib/storage.ts` and `app/api/exams/score/route.ts`) using `process.env.SUPABASE_URL` and `process.env.SUPABASE_KEY`.

---

## 5. Database Architecture (Supabase PostgreSQL)

All data is stored in normalized relational tables in the `public` schema:

| Table | Primary Key | Key Columns & Relationships |
|---|---|---|
| `years` | `slug` (`TEXT`) | `name`, `name_ar`, `sort_order` |
| `sections` | `id` (`UUID`) | `year_slug` → `years(slug) ON DELETE CASCADE`, `slug`, `name`, `name_ar`, `sort_order`, `UNIQUE(year_slug, slug)` |
| `subjects` | `id` (`TEXT`) | `slug` (`UNIQUE`), `year_slug` → `years(slug) ON DELETE CASCADE`, `section_slug`, `name`, `name_ar`, `image`, `sort_order` |
| `folders` | `id` (`TEXT`) | `subject_id` → `subjects(id) ON DELETE CASCADE`, `slug`, `name`, `sort_order`, `UNIQUE(subject_id, slug)` |
| `files` | `id` (`TEXT`) | `folder_id` → `folders(id) ON DELETE CASCADE`, `name`, `url`, `download`, `type`, `description`, `sort_order`, `created_at` |
| `staff_emails` | `id` (`UUID`) | `name`, `email`, `role` (`'doctor' \| 'ta'`) |
| `admins` | `id` (`UUID`) | `username` (`UNIQUE`), `password_hash`, `role` (`'owner' \| 'editor'`), `permissions` (`JSONB`), `disabled`, `created_at` |
| `audit_logs` | `id` (`BIGSERIAL`) | `ts`, `action`, `username`, `target`, `after_data` (`JSONB`), `ip`, `ua` |
| `visit_logs` | `id` (`BIGSERIAL`) | `ts`, `type`, `path`, `subject`, `folder`, `file`, `ip`, `ua` |
| `exam_scores` | `id` (`UUID`) | `exam_slug`, `model_id`, `student_name`, `score`, `total`, `created_at` *(requires manual SQL creation if not yet executed)* |

**Indexes**:
- `idx_visit_logs_ts ON visit_logs(ts DESC)`
- `idx_visit_logs_ip ON visit_logs(ip)`
- `idx_audit_logs_ts ON audit_logs(ts DESC)`
- `idx_exam_scores_lookup ON exam_scores(exam_slug, model_id, score DESC, created_at ASC)`

**RLS Policies**: **NOT VERIFIED** from codebase (no RLS SQL migrations exist in the repo; server-side REST calls rely on `SUPABASE_KEY`).

---

## 6. Authentication & Authorization

- **Session**: HS256 JWT (`jose`) signed with `SESSION_SECRET`, stored in `httpOnly`, `sameSite: "strict"`, `secure` (in production) cookie `admin_session` (8h expiry).
- **Brute-Force Protection**: In-memory `fails` Map in `lib/auth.ts` locks an `ip|username` pair for 15 minutes after 5 failed attempts.
- **Middleware (`middleware.ts`)**: Verifies `admin_session` on `/admin/:path*` and `/api/admin/:path*` (except `/admin/login` and `/api/admin/login`), and enforces same-origin `Origin` vs `Host` check on mutating requests.
- **Roles & Granular Permissions**:
  - `owner`: Full access (`FULL_PERMISSIONS`) + exclusive access to `/api/admin/users`.
  - `editor`: Scoped by `years[]`, `subjects[]`, `folders[]` (`subjectSlug:folderSlug`), and boolean flags (`canAdd`, `canEdit`, `canDelete`, `canManageYears`, `canManageSubjects`, `canViewLogs`) enforced server-side via `getPermissions()` and `hasScope()`.

---

## 7. Complete Features Inventory

| Feature | Frontend | Backend / API | DB Tables |
|---|---|---|---|
| Academic Years & Sections | `app/page.tsx`, `app/y/[year]/page.tsx`, `app/y/[year]/[section]/page.tsx` | `/api/admin/years`, `/api/admin/sections` | `years`, `sections` |
| Subjects, Categories & Files | `SubjectGrid.tsx`, `app/s/[subject]/page.tsx`, `app/s/[subject]/[folder]/page.tsx` | `/api/admin/subjects`, `/api/admin/folders`, `/api/admin/files`, `/api/go/[fileId]` | `subjects`, `folders`, `files` |
| ACU GPA Calculator | `app/gpa/page.tsx`, `GpaCalculator.tsx` | None (`localStorage`: `acu_gpa_data`) | None |
| Exam Question Bank | `app/exams/page.tsx`, `app/exams/[slug]/page.tsx`, `ExamPlayer.tsx` | `/api/exams/score` | `exam_scores` |
| Doctors & TAs Emails | `app/staff/page.tsx`, `StaffList.tsx` | `/api/admin/staff` | `staff_emails` |
| Admin Dashboard & RBAC | `app/admin/page.tsx`, `AdminPanel.tsx`, `UsersManager.tsx` | `/api/admin/*` | `admins`, `audit_logs`, `visit_logs` |
| Smart Study Assistant & Planner | `app/assistant/page.tsx`, `SmartAssistant.tsx`, `StudyPlanner.tsx` | `/api/assistant/*`, `/api/planner`, `/api/search` | `ai_conversations`, `ai_messages`, `student_ai_memories`, `study_tasks`, `student_learning_progress` |

*(See [docs/SMART_STUDY_ASSISTANT.md](docs/SMART_STUDY_ASSISTANT.md) for complete assistant architecture, Gemini integration, tools, and security details.)*

---

## 8. API Reference

| Method | Route | Auth / Role | Purpose |
|---|---|---|---|
| `POST` | `/api/admin/login` | Public | Authenticates admin, sets `admin_session` cookie, logs `login` / `failed-login` |
| `GET` | `/api/admin/logs` | `canViewLogs` | Returns `auditLogs`, `visitLogs`, and `stats` (`uniqueIps`, `totalVisits`, `totalClicks`, `onlineNow`) |
| `GET/POST/PATCH/DELETE` | `/api/admin/users` | `owner` only | Manage `editor` accounts and granular permissions |
| `POST/PATCH/DELETE` | `/api/admin/years` | `canManageYears` + action flag | Create, rename/reorder, or delete academic years |
| `POST/PATCH/DELETE` | `/api/admin/sections` | `hasScope(year)` + action flag | Create, rename/reorder, or delete year sections |
| `POST/PATCH/DELETE` | `/api/admin/subjects` | `hasScope(year, subject)` + action flag | Create, move/rename/reorder/banner, or delete subjects |
| `POST/PATCH/DELETE` | `/api/admin/folders` | `hasScope(year, subject)` + action flag | Create, rename/reorder, or delete categories |
| `POST/PATCH/DELETE` | `/api/admin/files` | `hasScope(year, subject, folder)` + action flag | Single/bulk add, rename/reorder, or delete files |
| `POST/PATCH/DELETE` | `/api/admin/staff` | `canAdd` / `canEdit` / `canDelete` | Manage Doctors & TAs emails |
| `POST` | `/api/track` | Public | Records `page_view` / `folder_view` into `visit_logs` |
| `GET` | `/api/go/[fileId]` | Public | Records `file_click` and 302 redirects to `file.download \|\| file.url` |
| `GET/POST` | `/api/exams/score` | Public | Fetch model leaderboard or submit student exam score |

---

## 9. Complete Logging System

### Architecture
1. **Origin**:
   - **Page Views**: `components/Tracker.tsx` fires `POST /api/track` on every non-`/admin` route change.
   - **File Clicks**: `GET /api/go/[fileId]` calls `await record(req, { type: "file_click", ... })` before redirecting.
   - **Admin Actions**: All `/api/admin/*` routes call `await audit(...)`.
2. **Capture & Filtering (`lib/track.ts`)**:
   - `record(req, event, extra)` skips bots (`/bot|crawl|spider|slurp|preview|headless|curl|wget/i`) and skips requests that have an `admin_session` cookie.
   - Sets `vid` (1-year) and `sid` (30-min) `httpOnly` cookies and parses `User-Agent` via `ua-parser-js`.
   - Calls `logVisit(...)` in `lib/storage.ts`.
3. **Storage (`lib/storage.ts`)**:
   - `logVisit()` inserts directly into `public.visit_logs` via Supabase REST (`POST /rest/v1/visit_logs`, `Prefer: return=minimal`). Errors are caught silently.
   - `audit()` inserts into `public.audit_logs` via `storage.write("audit-log.json", ...)`. Errors are caught silently.
4. **Retrieval & Display**:
   - `app/admin/page.tsx` and `GET /api/admin/logs` fetch `audit_logs`, `visit_logs`, and exact counts via `getVisitCounts()` (`HEAD` with `Prefer: count=exact`).
   - `AdminPanel.tsx` polls `/api/admin/logs` every `1000ms` with `cache: "no-store"` and displays:
     - **Stats**: `Online Now (5m)`, `Unique Users (IPs)` (`+ 250` display offset), `Total Visits` (`+ 2300` display offset), `File Clicks` (`+ 800` display offset).
     - **By IP (Users)**: Collapsible per-IP activity timeline.
     - **Visits**: Chronological list of `page_view`, `folder_view`, and `file_click`.
     - **Admin Audit**: Collapsible per-admin cards grouped into 5-minute time buckets (`5m window`).

---

## 10. Logging Database Schema

- **`public.visit_logs`**: `id` (`BIGSERIAL`), `ts` (`TIMESTAMPTZ`), `type` (`TEXT`: `page_view` | `folder_view` | `file_click`), `path` (`TEXT`), `subject` (`TEXT`), `folder` (`TEXT`), `file` (`TEXT`), `ip` (`TEXT`), `ua` (`TEXT`).
- **`public.audit_logs`**: `id` (`BIGSERIAL`), `ts` (`TIMESTAMPTZ`), `action` (`TEXT`), `username` (`TEXT`), `target` (`TEXT`), `after_data` (`JSONB`), `ip` (`TEXT`), `ua` (`TEXT`).

---

## 11. Logging Event Reference

- **Visit Events**: `page_view`, `folder_view`, `file_click`.
- **Auth Events**: `login`, `failed-login` *(no logout endpoint/event exists)*.
- **Admin Audit Events**: `years.add`, `years.update`, `years.delete`, `sections.add`, `sections.update`, `sections.delete`, `subjects.add`, `subjects.update`, `subjects.delete`, `folders.add`, `folders.update`, `folders.delete`, `files.add`, `files.bulk-add`, `files.update`, `files.delete`, `staff.add`, `staff.update`, `staff.delete`, `users.add`, `users.update`, `users.delete`.

---

## 12. Logging Security & Permissions

- **Access Control**: `/api/admin/logs` requires a valid `admin_session` JWT and `perms.canViewLogs === true`.
- **Public Write Endpoints**: `/api/track` is public; users cannot read or delete logs, and `admin_session` users are excluded from `visit_logs`.
- **Display Offsets**: `app/admin/page.tsx` and `app/api/admin/logs/route.ts` apply hardcoded display offsets (`+250` Unique IPs, `+2300` Total Visits, `+800` File Clicks) on top of the real Supabase counts.

---

## 13. User Workflows

1. **Browse Materials**: `/` (Select Year) → `/y/[year]` (Select Section or Subject) → `/s/[subject]` (Select Category) → `/s/[subject]/[folder]` → Click file → `/api/go/[fileId]` (302 redirect).
2. **Calculate GPA**: `/gpa` → Enter previous CGPA, GPA Hours, Earned Hours, and current courses → Real-time calculation + `localStorage` auto-save.
3. **Take Practice Exam**: `/exams` → `/exams/cpp-year1` → Enter Name → Complete 25 MCQs → Submit → View score & explanations (locked from retry via `localStorage`).
4. **Contact Staff / Join WhatsApp**: `/staff` (click to open Teams chat) or `/whatsapp` (select year group).

---

## 14. Admin Workflows

1. **Login**: `/admin/login` → `POST /api/admin/login` → `/admin`.
2. **Manage Content**: Select Year / Subject / Category → Add/Rename/Reorder/Delete Years, Sections, Subjects (with Banner URL & Move-to-Section), Categories, and single/bulk Files.
3. **Manage Staff & Users**: Add/Edit/Delete Staff Emails; (`owner` only) Create/Edit/Disable/Delete `editor` accounts with hierarchical `ScopePicker`.
4. **Monitor Logs & Exam Scores**: View 1-second live logs (`By IP`, `Visits`, `Admin Audit`) and `Exam Leaderboard`.

---

## 15. System Integrations

- **Supabase PostgREST**: Primary database for all content, admins, logs, and exam scores.
- **Vercel**: Hosting, serverless functions, and deployment rules (`vercel.json` disables deployments on `data` branch).
- **External Links**: Google Drive (`parseDrive`), Microsoft Teams deep links, WhatsApp group invites.

---

## 16. Known Issues & Improvement Recommendations

1. **HIGH — `storage.write("content.json")` full-table delete & re-insert**: In `lib/storage.ts`, saving content deletes all `years` (cascading to `sections`, `subjects`, `folders`, `files`) and re-inserts them. Under concurrent admin edits, this risks race conditions; migrating to targeted row-level `INSERT`/`UPDATE`/`DELETE` calls is recommended.
2. **MEDIUM — `uniqueIps` capped at 1,000 rows**: PostgREST returns max 1,000 rows for `visit_logs`, so `uniqueIps` is computed from the latest 1,000 rows while `totalVisits` and `totalClicks` use exact `HEAD` counts.
3. **MEDIUM — `exam_scores` table**: Must be created manually in Supabase SQL Editor if not already executed.
4. **LOW — In-memory brute-force map**: `fails` Map in `lib/auth.ts` resets across serverless cold starts.
5. **SUGGESTION — Add `lint` script**: Add `"lint": "next lint"` to `package.json`.

---

## 17. Architecture Diagrams

```mermaid
flowchart LR
  User["Student / Admin Browser"] -->|"Pages & APIs"| Next["Next.js 14 App Router (Vercel)"]
  Next -->|"JWT + RBAC"| Auth["middleware.ts & lib/auth.ts"]
  Next -->|"PostgREST (HTTPS)"| SB["Supabase PostgreSQL"]
  User -->|"/api/go/[fileId]"| Redirect["302 External Link / Drive"]
```

```mermaid
sequenceDiagram
  participant B as Browser
  participant T as /api/track
  participant S as lib/storage.ts
  participant DB as Supabase visit_logs
  B->>T: POST { path, referrer, screen, tz }
  T->>S: await record() -> logVisit()
  S->>DB: POST /rest/v1/visit_logs
  DB-->>S: 201 Created
  T-->>B: 200 { ok: true }
```

---

## 18. Environment Variables Reference

| Variable | Purpose |
|---|---|
| `STORAGE_MODE` | Storage backend selector (`supabase`) |
| `SUPABASE_URL` | Supabase project REST base URL |
| `SUPABASE_KEY` | Supabase API key used server-side |
| `SESSION_SECRET` | Secret key for signing `admin_session` HS256 JWTs |
| `ADMIN_USERNAME` | Initial owner username (used if `admins` table is empty) |
| `ADMIN_PASSWORD` | Initial owner password (used if `admins` table is empty) |

---

## 19. Testing & Deployment

- **TypeScript Verification**: `npx tsc --noEmit` passes with 0 errors.
- **Deployment**: Push to `main` on GitHub (`fa5r-tik/cslords`) triggers automatic Vercel production deployment.
