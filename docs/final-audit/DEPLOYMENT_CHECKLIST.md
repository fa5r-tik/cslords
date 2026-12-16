# CS Lords — Production Deployment Checklist

1. **Run SQL Migration in Supabase**:
   - Execute `supabase/migrations/20261216_logging_upgrade.sql` in **Supabase Dashboard → SQL Editor**.
   - Ensure `public.exam_scores` table exists if not already created.
2. **Review & Merge Branch**:
   - Review `feature/cslords-final-professional-upgrade`.
   - Merge into `main` and push to GitHub (`fa5r-tik/cslords`).
3. **Verify Vercel Environment Variables**:
   - `STORAGE_MODE=supabase`
   - `SUPABASE_URL`
   - `SUPABASE_KEY`
   - `SESSION_SECRET`
4. **Post-Deploy Smoke Test**:
   - Verify `/`, `/y/year-2`, `/gpa`, `/exams/cpp-year1`, `/staff`, `/whatsapp`, `/admin/login`, and `/admin`.
