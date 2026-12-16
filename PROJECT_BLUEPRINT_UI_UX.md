# CS Lords — Complete Project Blueprint & UI/UX Documentation

**Project:** CS Lords (`https://cslords.it`)  
**Organization:** Mix Host  
**Mode:** Read-Only Inspection & Documentation  
**Status Legend:** `IMPLEMENTED` | `NOT VERIFIED` (live production screenshots not captured in this session)

---

## 1. Project Overview

**CS Lords** is a Next.js 14 (App Router) academic platform for Computer Science & IT students, providing organized study materials, an ACU 2023 Bylaw GPA Calculator, an interactive Exam Question Bank, a Doctors & TAs Microsoft Teams directory, WhatsApp group routing, and a role-based Admin Dashboard backed by Supabase PostgreSQL and hosted on Vercel.

---

## 2. Complete Page-by-Page Documentation

| Route | Purpose | Main Components | Auth | Data Sources / APIs |
|---|---|---|---|---|
| `/` (`app/page.tsx`) | Academic Year selector | `RootLayout`, Year cards | Public | `getContent()`, `getYears()` (`years`, `subjects`) |
| `/y/[year]` (`app/y/[year]/page.tsx`) | Year Sections or Subjects | `SubjectGrid` | Public | `getContent()`, `getYears()` |
| `/y/[year]/[section]` (`app/y/[year]/[section]/page.tsx`) | Subjects in a Section | `SubjectGrid` | Public | `getContent()`, `getYears()` |
| `/s/[subject]` (`app/s/[subject]/page.tsx`) | Categories (folders) in Subject | Category cards | Public | `getContent()` (`subjects`, `folders`, `files`) |
| `/s/[subject]/[folder]` (`app/s/[subject]/[folder]/page.tsx`) | Files in Category | File cards → `/api/go/[fileId]` | Public | `getContent()` |
| `/gpa` (`app/gpa/page.tsx`) | ACU 2023 GPA Calculator | `GpaCalculator` | Public | `localStorage` (`acu_gpa_data`) |
| `/exams` (`app/exams/page.tsx`) | Exam Question Bank index | Exam cards | Public | `lib/exams/index.ts` |
| `/exams/[slug]` (`app/exams/[slug]/page.tsx`) | Interactive MCQ Exam | `ExamPlayer` | Public | `lib/exams/cpp-year1.json`, `/api/exams/score` |
| `/staff` (`app/staff/page.tsx`) | Doctors & TAs Teams directory | `StaffList` | Public | `getStaffEmails()` (`staff_emails`) |
| `/whatsapp` (`app/whatsapp/page.tsx`) | Year WhatsApp group selector | Group cards | Public | Static `GROUPS` array |
| `/admin/login` (`app/admin/login/page.tsx`) | Admin login form | Login form | Public | `POST /api/admin/login` |
| `/admin` (`app/admin/page.tsx`) | Admin Dashboard | `AdminPanel`, `UsersManager` | JWT (`admin_session`) | `/api/admin/*` |

---

## 3. Complete UI/UX Design System

### Colors
- **Background**: `#000000` (with `Background.tsx` responsive images + `bg-gradient-to-b from-black/60 via-black/60 to-black`)
- **Surface (Glassmorphism)**: `.glass` (`rgba(255,255,255,0.06)` / `bg-black/30`–`bg-black/60`, `backdrop-blur`, `border-white/10`)
- **Primary Accents**: Electric Blue `#1E6EFF`, Neon Red `#FF2828` (used in `GpaCalculator` HUD and `ExamPlayer`)
- **Status Colors**: Emerald `#10b981` (success/online), Amber `#eab308` / `amber-500/15` (disclaimer banner), Red `#ef4444` / `#FF2828` (errors/delete)

### Typography
- **Fonts**: `Cairo` (`--font-cairo`, Arabic + Latin) and `Inter` (`--font-inter`, Latin) loaded via `next/font/google` in `app/layout.tsx`.
- **RTL/LTR**: Controlled by `<html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>` via `getLang()` cookie (`en` default).

### Layout & Reusable Components
- **Container**: `max-w-6xl mx-auto px-4 pb-16` in `app/layout.tsx`.
- **Floating Buttons**:
  - Bottom-left: `📧 Doctors & TAs` (`fixed bottom-4 left-4 z-50 sm:bottom-6 sm:left-6`) → `/staff`.
  - Bottom-right: `cs lords whatsapp group` (`fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6`) with `animate-bounce` badge and `animate-ping` ring → `/whatsapp`.
- **Disclaimer Banner**: `DisclaimerBanner.tsx` — Arabic unofficial notice at top of `<body>`, hidden on `/admin*`.

---

## 4. Visual Page Inspection (Live Production)
- **Status**: `NOT VERIFIED` (browser screenshots of `https://cslords.it` at 1440px and 390px were not captured in this session).

---

## 5. Responsive Design Audit (From Source)
- **Breakpoints**: Tailwind `sm:` (640px), `md:` (768px), `lg:` (1024px).
- **Grids**: `SubjectGrid` uses `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`; `GpaCalculator` uses `lg:grid-cols-[320px_1fr]`; `AdminPanel` stats use `grid-cols-2 sm:grid-cols-5`.
- **Mobile Footer Clearance**: `footer` uses `pb-28 sm:pb-10` so floating buttons do not cover footer links on mobile.

---

## 6. Admin Dashboard — Deep Inspection (`components/AdminPanel.tsx`)

1. **📁 Content Tab**:
   - **Selectors**: Academic Year, Subject, Category (synced to URL `?year=&subject=&folder=`).
   - **Academic Years** (`canManageYears`): Add, Rename (`✏️`), Reorder (`↑`/`↓`), Delete (`✕`).
   - **Sections** (`canManageYears`): Add, Rename, Reorder, Delete.
   - **Subjects** (`canManageSubjects`): Add (with optional Section), Move-to-Section dropdown, Rename, Reorder, Delete, and Banner URL (`PATCH /api/admin/subjects`).
   - **Categories**: Add, Rename, Reorder, Delete.
   - **Files**: Multi-row Single mode (`+ Add Another File`) and Bulk mode (`name | link`), Rename, Reorder, Delete.
2. **📧 Staff Emails Tab**: Add, Edit (`✏️`), Delete Doctors & TAs (`staff_emails`).
3. **📊 Live Logs Tab** (`canViewLogs`):
   - **Stats**: `Online Now (5m)`, `Unique Visitors`, `Unique IPs`, `Total Visits`, `File Clicks`.
   - **Sub-tabs**: `By IP (Users)` (collapsible per-IP timelines), `Visits`, `Admin Audit` (collapsible per-admin cards grouped in 5-minute windows).
   - **Polling**: Every `3000ms` when `document.visibilityState === "visible"`.
4. **🏆 Exam Leaderboard Tab**: Model selector (`model-1`, `model-2`, `model-3`) fetching `/api/exams/score`.
5. **👥 Users & Permissions Tab** (`owner` only, `UsersManager.tsx`): Create `editor` users, `ScopePicker` (`Years → Subjects → Categories`), `Edit Permissions`, `Enable/Disable`, `Delete`.
6. **Logout Button**: Calls `POST /api/admin/logout` (records `logout` in `audit_logs`) and redirects to `/admin/login`.
