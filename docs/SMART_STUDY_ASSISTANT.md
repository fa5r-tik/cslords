# CS Lords — Smart Study Assistant Documentation

## 1. Architecture Overview

The **Smart Study Assistant** (`/assistant`) is a personalized academic companion built natively on CS Lords' Next.js 14 App Router, TypeScript, Tailwind CSS glassmorphism UI, Supabase PostgreSQL (via PostgREST), and server-side Google Gemini integration.

```mermaid
flowchart LR
  UI["/assistant (SmartAssistant.tsx)"] -->|"SSE / JSON"| API["/api/assistant/* & /api/planner"]
  API -->|"JWT Cookie (cslords_student)"| Auth["lib/student-auth.ts"]
  API -->|"Context + Tools"| AI["lib/ai/gemini.ts & tools.ts"]
  AI -->|"Server-side HTTPS"| Gemini["Google Gemini API"]
  AI -->|"Multilingual Query"| Search["lib/academic-search.ts"]
  API -->|"Scoped by student_id"| DB["Supabase PostgreSQL (RLS Enabled)"]
```

---

## 2. Gemini Configuration & Environment Variables

All Gemini API requests run strictly server-side inside `lib/ai/gemini.ts`:
- `GEMINI_API_KEY`: Secret API key (never exposed in client components or `NEXT_PUBLIC_*`).
- `GEMINI_MODEL`: Configurable model name (default: `gemini-2.5-flash`).
- **Reliability**:
  - `28s` `AbortController` timeout per call.
  - Up to `2` exponential-backoff retries on `429` and `5xx` responses.
  - Graceful degradation: if Gemini is unavailable or `GEMINI_API_KEY` is missing, the UI displays a friendly non-crashing message while Search, Memories, and Study Planner continue working normally.

---

## 3. Database Changes (`supabase/migrations/20261217_smart_study_assistant.sql`)

Five additive tables in `public` (all with RLS enabled and `service_role` grants):
1. `ai_conversations`: Per-student chat threads (`id`, `student_id`, `title`, `category`, `summary`, `created_at`, `updated_at`).
2. `ai_messages`: Ordered conversation messages + tool metadata + `helpful`/`not_helpful` feedback.
3. `student_ai_memories`: Categorized memories (`goal`, `progress`, `difficulty`, `preference`, `commitment`) with `confidence` (`confirmed`, `inferred`, `temporary`).
4. `study_tasks`: Server-backed Study Planner tasks synced with `/planner`, `/dashboard`, and `/assistant`.
5. `student_learning_progress`: Per-subject confirmed completed items (`completed_items` JSONB) and `last_studied_at`.
6. `lecture_documents`: Cached lecture metadata, SHA-256 `content_hash`, format, `total_pages`, `ocr_used`, `outline`, and accessibility status (`supabase/migrations/20261217_lecture_tutor.sql`).
7. `lecture_chunks`: Normalized semantic chunks preserving exact `unit_number`, `unit_label` (`Page X`, `Slide Y`, `Section Z`, `MM:SS`), and `heading`.
8. `student_lecture_progress`: Per-student lecture study progress (`not_started`, `in_progress`, `explanation_completed`, `revision_completed`, `mastered`), `current_unit_number`, `reviewed_units`, and verified quiz scores.

---

## 3B. AI Lecture Tutor & Document Understanding (`lib/lectures/`)

- **Secure Drive Retrieval (`lib/lectures/drive-fetcher.ts`)**: Verifies `fileId` against CS Lords `public.files` before downloading, enforces HTTPS allowlist (`drive.google.com`, `docs.google.com`, `drive.usercontent.google.com`, `*.googleusercontent.com`), validates redirects manually (SSRF protection), checks magic bytes, enforces `MAX_LECTURE_FILE_MB` (default 25MB), and optionally uses `GOOGLE_DRIVE_API_KEY`.
- **Document Parsers (`lib/lectures/parsers.ts`)**:
  - **PDF**: `unpdf` page-by-page extraction + Gemini Multimodal OCR fallback for scanned PDFs and visual diagram inspection (`inspectPdfPageVisual`).
  - **PPTX**: `jszip` slide + speaker notes extraction preserving slide numbers.
  - **DOCX**: `jszip` heading, paragraph, and table extraction.
  - **Images / Audio / Video**: Gemini Multimodal OCR / timestamped transcription within size limits (never fabricating transcripts if inaccessible).
- **Caching & Invalidation (`lib/lectures/processor.ts`)**: Reuses cached `lecture_chunks` when within TTL or when SHA-256 `content_hash` matches; invalidates and re-chunks automatically when the underlying file changes.

---

## 4. Security & Data Isolation Model

- **Student Identity**: `lib/student-auth.ts` issues an HS256-signed `httpOnly`, `sameSite: "lax"` JWT cookie (`cslords_student`) using `SESSION_SECRET`.
- **Zero Client Trust**: Every API route derives `student_id` exclusively from `verifyStudentToken(cookie)`. Any `user_id` or `student_id` passed in request bodies/queries is ignored.
- **Row-Level Isolation**: Every query, update, and delete in `lib/assistant-store.ts` filters explicitly by `student_id=eq.<verified_uuid>`.
- **Prompt Injection Defense**: Retrieved platform content and student context packets are injected strictly as untrusted data blocks; the AI cannot emit raw SQL or bypass Zod tool validation.

---

## 5. AI Tool Definitions (`lib/ai/tools.ts`)

| Tool | Purpose | Validation / Guard |
|---|---|---|
| `searchAcademicContent` | Bilingual/alias search across years, subjects, folders, files, exams | Zod schema + real `getContent()` / `EXAMS` |
| `searchSubjectMaterials` | Full folder & file list for a subject | Real `getContent()` |
| `getStudentProfile` | Student overview, goals, difficulties, preferences | Scoped to verified `studentId` |
| `getStudentProgress` | Confirmed subject progress & task stats | Scoped to verified `studentId` |
| `updateLearningProgress` | Save explicitly confirmed completed lectures | Requires explicit confirmation in prompt |
| `getStudyPlan` | Read planner tasks & filter (`pending`/`completed`/`overdue`) | Scoped to verified `studentId` |
| `createStudyTask` | Create a single real task in `study_tasks` | Zod validation |
| `updateStudyTask` | Update priority, due date, status, postpone count | Ownership check |
| `completeStudyTask` | Mark task completed | Ownership check |
| `deleteStudyTask` | Delete task | Requires `confirmed: true` |
| `saveStudyMemory` | Persist goal/progress/difficulty/preference/commitment | Deduplicated + `confidence` tagging |
| `getStudyMemories` | Retrieve active saved memories | Scoped to verified `studentId` |
| `getUpcomingDeadlines` | List upcoming due tasks | Scoped to verified `studentId` |
| `generateStudySchedule` | Preview (`confirmed: false`) or batch-save (`confirmed: true`) multi-day plan | Requires `confirmed: true` to write |

---

## 6. Memory, Planner & Multilingual Academic Search

- **Memory**: Separates `confirmed`, `inferred`, and `temporary` memories; tentative questions never create completed progress. Students can view, add, edit, and delete individual memories in the **Memories** tab.
- **Planner Integration**: `/planner` (`StudyPlanner.tsx`) and `/dashboard` (`StudentDashboard.tsx`) sync seamlessly with `/api/planner`, automatically migrating existing `localStorage` (`cslords_planner`) tasks once on load.
- **Multilingual Search (`lib/academic-search.ts`)**: Shared by `/api/search` and the AI assistant. Normalizes Arabic characters (`أ/إ/آ`, `ى`, `ة`, diacritics) and maps aliases (`الداتا` / `هياكل البيانات` ↔ `Data Structures`, `تفاضل` ↔ `Calculus`, `لوجيك` ↔ `Logic Design`, `برمجة` ↔ `Structure Programming`, etc.) without fabricating missing files or links.

---

## 7. Testing Instructions

1. Run static verification:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
2. Run the end-to-end Smart Assistant verification suite against a running server (`npm run dev` or `npm run start`):
   ```bash
   node scripts/test-assistant.mjs
   ```
