-- CS Lords AI Lecture Tutor & Document Understanding Tables
-- Safe additive migration: does not modify or drop any existing tables.

CREATE TABLE IF NOT EXISTS public.lecture_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID NOT NULL UNIQUE REFERENCES public.files(id) ON DELETE CASCADE,
  drive_file_id TEXT,
  subject_slug TEXT NOT NULL,
  folder_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  mime_type TEXT,
  file_format TEXT NOT NULL DEFAULT 'pdf',
  file_size_bytes BIGINT DEFAULT 0,
  content_hash TEXT,
  source_etag TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'inaccessible', 'failed')),
  error_message TEXT DEFAULT '',
  total_pages INT NOT NULL DEFAULT 0,
  ocr_used BOOLEAN NOT NULL DEFAULT FALSE,
  outline JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary_cache TEXT DEFAULT '',
  last_processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lecture_documents_file
  ON public.lecture_documents(file_id);

CREATE INDEX IF NOT EXISTS idx_lecture_documents_subject
  ON public.lecture_documents(subject_slug, status);

CREATE TABLE IF NOT EXISTS public.lecture_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.lecture_documents(id) ON DELETE CASCADE,
  file_id UUID NOT NULL,
  chunk_index INT NOT NULL,
  unit_type TEXT NOT NULL DEFAULT 'page' CHECK (unit_type IN ('page', 'slide', 'section', 'timestamp')),
  unit_number INT NOT NULL DEFAULT 1,
  unit_label TEXT NOT NULL,
  heading TEXT DEFAULT '',
  content TEXT NOT NULL,
  normalized_content TEXT NOT NULL,
  token_estimate INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lecture_chunks_doc_idx
  ON public.lecture_chunks(document_id, chunk_index ASC);

CREATE INDEX IF NOT EXISTS idx_lecture_chunks_file_unit
  ON public.lecture_chunks(file_id, unit_number ASC);

CREATE TABLE IF NOT EXISTS public.student_lecture_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL,
  file_id UUID NOT NULL REFERENCES public.files(id) ON DELETE CASCADE,
  subject_slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (
    status IN ('not_started', 'in_progress', 'explanation_completed', 'revision_completed', 'mastered')
  ),
  current_unit_number INT NOT NULL DEFAULT 1,
  reviewed_units JSONB NOT NULL DEFAULT '[]'::jsonb,
  quiz_score INT,
  quiz_total INT,
  last_mode TEXT DEFAULT 'simple',
  last_studied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, file_id)
);

CREATE INDEX IF NOT EXISTS idx_student_lecture_progress_student
  ON public.student_lecture_progress(student_id, last_studied_at DESC);

ALTER TABLE public.lecture_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecture_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_lecture_progress ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.lecture_documents, public.lecture_chunks, public.student_lecture_progress TO service_role;
