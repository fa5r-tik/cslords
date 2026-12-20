import { getContent, getYears } from "@/lib/content";
import { normalizeAcademicText, searchAcademicContent } from "@/lib/academic-search";
import type { ChunkInput, LectureOutlineItem } from "./chunker";

export type LectureStatus = "pending" | "processing" | "ready" | "inaccessible" | "failed";
export type LectureProgressStatus =
  | "not_started"
  | "in_progress"
  | "explanation_completed"
  | "revision_completed"
  | "mastered";

export type LectureDocument = {
  id: string;
  file_id: string;
  drive_file_id: string | null;
  subject_slug: string;
  folder_slug: string;
  title: string;
  source_url: string;
  mime_type: string | null;
  file_format: string;
  file_size_bytes: number;
  content_hash: string | null;
  source_etag: string | null;
  status: LectureStatus;
  error_message: string;
  total_pages: number;
  ocr_used: boolean;
  outline: LectureOutlineItem[];
  summary_cache: string;
  last_processed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LectureChunkRow = {
  id: string;
  document_id: string;
  file_id: string;
  chunk_index: number;
  unit_type: "page" | "slide" | "section" | "timestamp";
  unit_number: number;
  unit_label: string;
  heading: string;
  content: string;
  normalized_content: string;
  token_estimate: number;
};

export type StudentLectureProgress = {
  id: string;
  student_id: string;
  file_id: string;
  subject_slug: string;
  status: LectureProgressStatus;
  current_unit_number: number;
  reviewed_units: number[];
  quiz_score: number | null;
  quiz_total: number | null;
  last_mode: string;
  last_studied_at: string;
  updated_at: string;
};

export type PlatformLectureMeta = {
  fileId: string;
  title: string;
  url: string;
  download?: string;
  platformHref: string;
  subjectSlug: string;
  subjectName: string;
  subjectNameAr?: string;
  folderSlug: string;
  folderName: string;
  yearSlug: string;
  yearName: string;
  orderIndex: number;
};

function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

async function sbLectureReq<T>(
  path: string,
  init?: RequestInit & { prefer?: string }
): Promise<{ ok: boolean; data: T | null; status: number }> {
  const c = cfg();
  if (!c) return { ok: false, data: null, status: 500 };
  const headers: Record<string, string> = {
    apikey: c.key,
    Authorization: `Bearer ${c.key}`,
    "Content-Type": "application/json",
    ...(init?.prefer ? { Prefer: init.prefer } : {}),
  };
  const r = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    cache: "no-store",
  });
  if (!r.ok) return { ok: false, data: null, status: r.status };
  if (r.status === 204 || init?.method === "DELETE") return { ok: true, data: null, status: r.status };
  const txt = await r.text();
  if (!txt) return { ok: true, data: null, status: r.status };
  return { ok: true, data: JSON.parse(txt) as T, status: r.status };
}

// --- Platform Catalog Discovery ---

export async function getAllPlatformLectures(): Promise<PlatformLectureMeta[]> {
  const content = await getContent();
  const years = getYears(content);
  const items: PlatformLectureMeta[] = [];

  for (const s of content.subjects) {
    const yr = years.find((y) => y.slug === (s.year || "year-1"));
    for (const f of s.folders) {
      f.files.forEach((fl, idx) => {
        items.push({
          fileId: fl.id,
          title: fl.name,
          url: fl.url,
          download: fl.download,
          platformHref: `/api/go/${fl.id}`,
          subjectSlug: s.slug,
          subjectName: s.name,
          subjectNameAr: s.nameAr,
          folderSlug: f.slug,
          folderName: f.name,
          yearSlug: s.year || "year-1",
          yearName: yr?.nameAr || yr?.name || s.year || "Year 1",
          orderIndex: idx + 1,
        });
      });
    }
  }
  return items;
}

export async function getPlatformFileById(fileId: string): Promise<PlatformLectureMeta | null> {
  const all = await getAllPlatformLectures();
  return all.find((x) => x.fileId === fileId) || null;
}

const NUMBER_WORDS: Array<[RegExp, string]> = [
  [/\b(الاولي|الأولى|الاول|الأول|first|1st|one)\b/gi, "1"],
  [/\b(التانيه|الثانيه|التانية|الثانية|التاني|الثاني|second|2nd|two)\b/gi, "2"],
  [/\b(التالته|الثالثه|التالتة|الثالثة|التالت|الثالث|third|3rd|three)\b/gi, "3"],
  [/\b(الرابعه|الرابعة|الرابع|fourth|4th|four)\b/gi, "4"],
  [/\b(الخامسه|الخامسة|الخامس|fifth|5th|five)\b/gi, "5"],
  [/\b(السادسه|السادسة|السادس|sixth|6th|six)\b/gi, "6"],
  [/\b(السابعه|السابعة|السابع|seventh|7th|seven)\b/gi, "7"],
  [/\b(التامنه|الثامنة|التامن|الثامن|eighth|8th|eight)\b/gi, "8"],
];

export async function findLectureFiles(query: string, subjectHint?: string): Promise<PlatformLectureMeta[]> {
  let normalizedQ = normalizeAcademicText(query);
  for (const [rx, num] of NUMBER_WORDS) {
    normalizedQ = normalizedQ.replace(rx, ` ${num} `);
  }
  normalizedQ = normalizedQ.replace(/\s+/g, " ").trim();

  const all = await getAllPlatformLectures();
  let subjectSlugFilter = subjectHint;
  if (!subjectSlugFilter) {
    const subHits = await searchAcademicContent(query, { kind: "subject", limit: 2 });
    if (subHits.length === 1 || (subHits[0] && subHits[0].score >= 65)) {
      subjectSlugFilter = subHits[0].subjectSlug;
    }
  }

  const numMatch = normalizedQ.match(/\b(\d{1,2})\b/);
  const targetNum = numMatch?.[1] || null;
  const wantsLecture = /محاضر|lecture|lec|ليكتشر|ليك|درس/i.test(query);
  const wantsLab = /لاب|معمل|lab|section|سكشن/i.test(query);

  const pool = subjectSlugFilter ? all.filter((x) => x.subjectSlug === subjectSlugFilter) : all;
  const qTokens = normalizedQ.split(" ").filter((t) => t.length >= 2);

  const scored = pool.map((item) => {
    const hay = normalizeAcademicText(`${item.subjectName} ${item.subjectNameAr || ""} ${item.folderName} ${item.title}`);
    let score = 0;

    if (wantsLecture && item.folderSlug.includes("lecture")) score += 35;
    if (wantsLab && (item.folderSlug.includes("lab") || item.folderSlug.includes("section"))) score += 35;

    if (targetNum) {
      const titleNumRx = new RegExp(`(?:lec|lecture|lab|section|part|ch|chapter|\\b)${targetNum}\\b`, "i");
      if (titleNumRx.test(item.title) || new RegExp(`\\b${targetNum}\\b`).test(hay)) {
        score += 55;
      } else if (item.orderIndex === Number(targetNum) && wantsLecture && item.folderSlug.includes("lecture")) {
        score += 30;
      }
    }

    for (const tok of qTokens) {
      if (hay.includes(tok)) score += 15;
    }
    return { item, score };
  });

  return scored
    .filter((x) => x.score >= 30)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.item);
}

// --- Document & Chunk Persistence ---

export async function getLectureDocument(fileId: string): Promise<LectureDocument | null> {
  const res = await sbLectureReq<LectureDocument[]>(`lecture_documents?file_id=eq.${encodeURIComponent(fileId)}&limit=1`);
  return res.data?.[0] || null;
}

export async function listLectureDocuments(subjectSlug?: string): Promise<LectureDocument[]> {
  const filter = subjectSlug ? `&subject_slug=eq.${encodeURIComponent(subjectSlug)}` : "";
  const res = await sbLectureReq<LectureDocument[]>(
    `lecture_documents?select=id,file_id,drive_file_id,subject_slug,folder_slug,title,source_url,mime_type,file_format,file_size_bytes,content_hash,status,error_message,total_pages,ocr_used,outline,last_processed_at,updated_at${filter}&limit=200`
  );
  return res.data || [];
}

export async function upsertLectureDocument(
  meta: PlatformLectureMeta,
  patch: Partial<LectureDocument>
): Promise<LectureDocument | null> {
  const res = await sbLectureReq<LectureDocument[]>("lecture_documents?on_conflict=file_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: JSON.stringify([
      {
        file_id: meta.fileId,
        subject_slug: meta.subjectSlug,
        folder_slug: meta.folderSlug,
        title: meta.title,
        source_url: meta.url,
        ...patch,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
  return res.data?.[0] || null;
}

export async function replaceLectureChunks(documentId: string, fileId: string, chunks: ChunkInput[]): Promise<boolean> {
  await sbLectureReq<unknown>(`lecture_chunks?document_id=eq.${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
  if (!chunks.length) return true;

  for (let i = 0; i < chunks.length; i += 50) {
    const batch = chunks.slice(i, i + 50).map((c) => ({
      document_id: documentId,
      file_id: fileId,
      ...c,
    }));
    const r = await sbLectureReq<unknown>("lecture_chunks", {
      method: "POST",
      prefer: "return=minimal",
      body: JSON.stringify(batch),
    });
    if (!r.ok) return false;
  }
  return true;
}

export async function getAllChunksForFile(fileId: string): Promise<LectureChunkRow[]> {
  const res = await sbLectureReq<LectureChunkRow[]>(
    `lecture_chunks?file_id=eq.${encodeURIComponent(fileId)}&order=chunk_index.asc&limit=400`
  );
  return res.data || [];
}

export async function retrieveLectureChunks(params: {
  fileId: string;
  query?: string;
  unitNumber?: number;
  startUnit?: number;
  endUnit?: number;
  limit?: number;
}): Promise<LectureChunkRow[]> {
  const limit = Math.min(Math.max(params.limit || 6, 1), 16);

  if (params.unitNumber !== undefined) {
    const res = await sbLectureReq<LectureChunkRow[]>(
      `lecture_chunks?file_id=eq.${encodeURIComponent(params.fileId)}&unit_number=eq.${params.unitNumber}&order=chunk_index.asc&limit=${limit}`
    );
    return res.data || [];
  }

  if (params.startUnit !== undefined) {
    const endU = params.endUnit ?? params.startUnit + 2;
    const res = await sbLectureReq<LectureChunkRow[]>(
      `lecture_chunks?file_id=eq.${encodeURIComponent(params.fileId)}&unit_number=gte.${params.startUnit}&unit_number=lte.${endU}&order=chunk_index.asc&limit=${limit}`
    );
    return res.data || [];
  }

  const all = await getAllChunksForFile(params.fileId);
  if (!all.length) return [];
  if (!params.query || !params.query.trim()) {
    return all.slice(0, limit);
  }

  const qNorm = normalizeAcademicText(params.query);
  const tokens = qNorm.split(" ").filter((t) => t.length >= 2);
  const scored = all.map((chunk) => {
    let score = 0;
    if (chunk.normalized_content.includes(qNorm)) score += 60;
    const normHead = normalizeAcademicText(chunk.heading);
    for (const tok of tokens) {
      if (normHead.includes(tok)) score += 20;
      if (chunk.normalized_content.includes(tok)) score += 10;
    }
    return { chunk, score };
  });

  const hits = scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.chunk);

  // If query is broad (e.g., "summarize" / "mcqs"), sample across beginning, middle, end
  if (!hits.length) {
    if (all.length <= limit) return all;
    const step = Math.max(1, Math.floor(all.length / limit));
    const sampled: LectureChunkRow[] = [];
    for (let i = 0; i < all.length && sampled.length < limit; i += step) {
      sampled.push(all[i]);
    }
    return sampled;
  }

  return hits.sort((a, b) => a.chunk_index - b.chunk_index);
}

// --- Student Lecture Progress ---

export async function getStudentLectureProgress(studentId: string, fileId?: string): Promise<StudentLectureProgress[]> {
  const fileFilter = fileId ? `&file_id=eq.${encodeURIComponent(fileId)}` : "";
  const res = await sbLectureReq<StudentLectureProgress[]>(
    `student_lecture_progress?student_id=eq.${encodeURIComponent(studentId)}${fileFilter}&order=last_studied_at.desc&limit=100`
  );
  return res.data || [];
}

export async function upsertStudentLectureProgress(
  studentId: string,
  input: {
    fileId: string;
    subjectSlug: string;
    status?: LectureProgressStatus;
    currentUnitNumber?: number;
    addReviewedUnits?: number[];
    quizScore?: number;
    quizTotal?: number;
    lastMode?: string;
  }
): Promise<StudentLectureProgress | null> {
  const existing = (await getStudentLectureProgress(studentId, input.fileId))[0];
  const mergedReviewed = Array.from(
    new Set([...(existing?.reviewed_units || []), ...(input.addReviewedUnits || [])])
  ).sort((a, b) => a - b);

  // Enforce Rule 9: never upgrade to mastered unless quiz score >= 80%
  let nextStatus = input.status || existing?.status || "in_progress";
  if (nextStatus === "mastered") {
    const score = input.quizScore ?? existing?.quiz_score;
    const total = input.quizTotal ?? existing?.quiz_total;
    const verifiedMastery = typeof score === "number" && typeof total === "number" && total > 0 && score / total >= 0.8;
    if (!verifiedMastery) {
      nextStatus = existing?.status === "mastered" ? "mastered" : "revision_completed";
    }
  }

  const res = await sbLectureReq<StudentLectureProgress[]>(
    "student_lecture_progress?on_conflict=student_id,file_id",
    {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: JSON.stringify([
        {
          student_id: studentId,
          file_id: input.fileId,
          subject_slug: input.subjectSlug,
          status: nextStatus,
          current_unit_number: input.currentUnitNumber ?? existing?.current_unit_number ?? 1,
          reviewed_units: mergedReviewed,
          quiz_score: input.quizScore ?? existing?.quiz_score ?? null,
          quiz_total: input.quizTotal ?? existing?.quiz_total ?? null,
          last_mode: input.lastMode ?? existing?.last_mode ?? "simple",
          last_studied_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]),
    }
  );
  return res.data?.[0] || null;
}
