# CS Lords — Features & Architecture

- **Public & Student Routes**: `/`, `/dashboard`, `/y/[year]`, `/y/[year]/[section]`, `/s/[subject]`, `/s/[subject]/[folder]`, `/gpa`, `/exams`, `/exams/[slug]`, `/staff`, `/whatsapp`.
- **Admin Routes**: `/admin/login`, `/admin` (SaaS sidebar shell with `Overview`, `Content Management` progressive-disclosure workspace, `Staff Emails`, `Live Analytics`, `Exam Leaderboard`, `Users & Permissions`, `Logout`).
- **Backend**: Supabase PostgreSQL (`years`, `sections`, `subjects`, `folders`, `files`, `staff_emails`, `admins`, `audit_logs`, `visit_logs`, `exam_scores`).
