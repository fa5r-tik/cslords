import { buildLectureChunks, buildLectureOutline } from "./chunker";
import { fetchVerifiedDriveFile } from "./drive-fetcher";
import { inspectPdfPageVisual, parseLectureBuffer } from "./parsers";
import {
  getAllChunksForFile,
  getLectureDocument,
  getPlatformFileById,
  LectureDocument,
  PlatformLectureMeta,
  replaceLectureChunks,
  upsertLectureDocument,
} from "./store";

export type ProcessLectureResponse =
  | {
      ok: true;
      document: LectureDocument;
      meta: PlatformLectureMeta;
      cached: boolean;
      cacheInvalidated: boolean;
    }
  | {
      ok: false;
      meta: PlatformLectureMeta | null;
      reason: string;
      message: string;
      originalUrl?: string;
      platformHref?: string;
    };

const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours before re-checking Drive hash

export async function ensureLectureProcessed(
  fileId: string,
  options?: { forceRefresh?: boolean }
): Promise<ProcessLectureResponse> {
  const meta = await getPlatformFileById(fileId);
  if (!meta) {
    return {
      ok: false,
      meta: null,
      reason: "not_in_catalog",
      message: "This lecture file ID does not exist in CS Lords database.",
    };
  }

  const existing = await getLectureDocument(fileId);
  const isFreshCache =
    existing &&
    existing.status === "ready" &&
    existing.last_processed_at &&
    Date.now() - new Date(existing.last_processed_at).getTime() < CACHE_TTL_MS;

  if (existing && isFreshCache && !options?.forceRefresh) {
    const existingChunks = await getAllChunksForFile(fileId);
    if (existingChunks.length > 0) {
      return {
        ok: true,
        document: existing,
        meta,
        cached: true,
        cacheInvalidated: false,
      };
    }
  }

  await upsertLectureDocument(meta, { status: "processing", error_message: "" });

  const downloaded = await fetchVerifiedDriveFile({
    sourceUrl: meta.url,
    downloadUrl: meta.download,
    fallbackTitle: meta.title,
  });

  if (!downloaded.ok) {
    await upsertLectureDocument(meta, {
      status: downloaded.reason === "restricted" || downloaded.reason === "not_found" ? "inaccessible" : "failed",
      error_message: downloaded.message,
    });
    return {
      ok: false,
      meta,
      reason: downloaded.reason,
      message: downloaded.message,
      originalUrl: meta.url,
      platformHref: meta.platformHref,
    };
  }

  // Hash-based cache validation: if file content has NOT changed, reuse existing chunks!
  if (
    existing &&
    existing.status === "ready" &&
    existing.content_hash === downloaded.contentHash
  ) {
    const existingChunks = await getAllChunksForFile(fileId);
    if (existingChunks.length > 0) {
      const refreshed =
        (await upsertLectureDocument(meta, {
          status: "ready",
          last_processed_at: new Date().toISOString(),
        })) || existing;
      return {
        ok: true,
        document: refreshed,
        meta,
        cached: true,
        cacheInvalidated: false,
      };
    }
  }

  const parsed = await parseLectureBuffer(downloaded.buffer, downloaded.format, downloaded.contentType);
  if (!parsed.units.length) {
    const msg = parsed.errorMessage || "No readable text or content could be extracted from this file.";
    await upsertLectureDocument(meta, {
      drive_file_id: downloaded.driveFileId,
      mime_type: downloaded.contentType,
      file_format: downloaded.format,
      file_size_bytes: downloaded.sizeBytes,
      content_hash: downloaded.contentHash,
      status: "failed",
      error_message: msg,
    });
    return {
      ok: false,
      meta,
      reason: "extraction_failed",
      message: msg,
      originalUrl: meta.url,
      platformHref: meta.platformHref,
    };
  }

  const chunks = buildLectureChunks(parsed.units);
  const outline = buildLectureOutline(parsed.units);
  const cacheInvalidated = Boolean(existing?.content_hash && existing.content_hash !== downloaded.contentHash);

  const savedDoc = await upsertLectureDocument(meta, {
    drive_file_id: downloaded.driveFileId,
    mime_type: downloaded.contentType,
    file_format: downloaded.format,
    file_size_bytes: downloaded.sizeBytes,
    content_hash: downloaded.contentHash,
    source_etag: downloaded.etag,
    status: "ready",
    error_message: "",
    total_pages: parsed.totalUnits,
    ocr_used: parsed.ocrUsed,
    outline,
    summary_cache: cacheInvalidated ? "" : existing?.summary_cache || "",
    last_processed_at: new Date().toISOString(),
  });

  if (!savedDoc) {
    return {
      ok: false,
      meta,
      reason: "db_error",
      message: "Extracted lecture content but failed to save metadata in database.",
      originalUrl: meta.url,
      platformHref: meta.platformHref,
    };
  }

  const chunksOk = await replaceLectureChunks(savedDoc.id, fileId, chunks);
  if (!chunksOk) {
    await upsertLectureDocument(meta, { status: "failed", error_message: "Failed saving processed chunks." });
    return {
      ok: false,
      meta,
      reason: "db_error",
      message: "Failed saving processed lecture chunks.",
      originalUrl: meta.url,
      platformHref: meta.platformHref,
    };
  }

  return {
    ok: true,
    document: savedDoc,
    meta,
    cached: false,
    cacheInvalidated,
  };
}

export async function inspectLecturePageDiagram(fileId: string, pageNumber: number, question: string) {
  const meta = await getPlatformFileById(fileId);
  if (!meta) return { ok: false as const, message: "Lecture not found in CS Lords catalog." };

  const downloaded = await fetchVerifiedDriveFile({
    sourceUrl: meta.url,
    downloadUrl: meta.download,
    fallbackTitle: meta.title,
  });
  if (!downloaded.ok) {
    return { ok: false as const, message: downloaded.message, originalUrl: meta.url };
  }
  if (downloaded.format !== "pdf") {
    return { ok: false as const, message: "Visual page inspection is supported for PDF lectures." };
  }

  const visualText = await inspectPdfPageVisual(downloaded.buffer, pageNumber, question);
  if (!visualText) {
    return { ok: false as const, message: `Could not visually inspect Page ${pageNumber}.` };
  }
  return { ok: true as const, pageNumber, visualAnalysis: visualText, meta };
}
