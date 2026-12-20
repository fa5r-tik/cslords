import crypto from "crypto";
import JSZip from "jszip";

export type DetectedFormat = "pdf" | "pptx" | "docx" | "image" | "audio" | "video" | "text" | "unsupported";

export type DriveFetchSuccess = {
  ok: true;
  buffer: Buffer;
  contentType: string;
  fileName: string;
  format: DetectedFormat;
  sizeBytes: number;
  contentHash: string;
  etag: string | null;
  driveFileId: string | null;
};

export type DriveFetchFailure = {
  ok: false;
  reason: "invalid_url" | "restricted" | "not_found" | "too_large" | "network_error";
  message: string;
  originalUrl: string;
};

export type DriveFetchResult = DriveFetchSuccess | DriveFetchFailure;

const ALLOWED_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "drive.usercontent.google.com",
  "www.googleapis.com",
]);

function isAllowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(h)) return true;
  if (h.endsWith(".googleusercontent.com")) return true;
  return false;
}

function getMaxBytes(): number {
  const mb = Number(process.env.MAX_LECTURE_FILE_MB || 25);
  return Math.max(2, Math.min(mb, 50)) * 1024 * 1024;
}

export function extractDriveFileId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (!isAllowedHost(u.hostname)) return null;
    const m = u.pathname.match(/\/(?:file|document|presentation|spreadsheets)\/d\/([\w-]+)/);
    if (m?.[1]) return m[1];
    const idParam = u.searchParams.get("id");
    if (idParam && /^[\w-]+$/.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

export function buildSafeDownloadUrl(rawUrl: string): { url: string; driveFileId: string | null } | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "https:") return null;
    if (!isAllowedHost(u.hostname)) return null;

    const id = extractDriveFileId(rawUrl);
    if (u.hostname === "docs.google.com" && id) {
      if (u.pathname.includes("/presentation/")) {
        return { url: `https://docs.google.com/presentation/d/${id}/export/pptx`, driveFileId: id };
      }
      if (u.pathname.includes("/document/")) {
        return { url: `https://docs.google.com/document/d/${id}/export/docx`, driveFileId: id };
      }
    }
    if (id) {
      return { url: `https://drive.google.com/uc?export=download&id=${id}`, driveFileId: id };
    }
    return { url: u.toString(), driveFileId: null };
  } catch {
    return null;
  }
}

async function readStreamWithLimit(res: Response, maxBytes: number): Promise<Buffer> {
  const declaredLen = Number(res.headers.get("content-length") || 0);
  if (declaredLen > maxBytes) {
    throw new Error("TOO_LARGE");
  }
  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) throw new Error("TOO_LARGE");
    return Buffer.from(ab);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("TOO_LARGE");
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks);
}

function parseFileName(contentDisposition: string | null, fallbackName: string): string {
  if (!contentDisposition) return fallbackName;
  const utf8 = contentDisposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]).replace(/["/\\]/g, "");
    } catch {
      // ignore
    }
  }
  const basic = contentDisposition.match(/filename="?([^";\n]+)"?/i);
  return basic?.[1]?.trim() || fallbackName;
}

function extractDriveConfirmUrl(html: string, driveFileId: string | null): string | null {
  const actionMatch = html.match(/action="(https:\/\/drive(?:\.usercontent)?\.google\.com\/[^"]+)"/i);
  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i) || html.match(/confirm=([0-9A-Za-z_-]+)/);
  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);

  if (actionMatch?.[1]) {
    try {
      const target = new URL(actionMatch[1].replace(/&amp;/g, "&"));
      if (!isAllowedHost(target.hostname)) return null;
      if (driveFileId && !target.searchParams.has("id")) target.searchParams.set("id", driveFileId);
      if (confirmMatch?.[1]) target.searchParams.set("confirm", confirmMatch[1]);
      if (uuidMatch?.[1]) target.searchParams.set("uuid", uuidMatch[1]);
      target.searchParams.set("export", "download");
      return target.toString();
    } catch {
      return null;
    }
  }
  if (driveFileId && confirmMatch?.[1]) {
    return `https://drive.usercontent.google.com/download?id=${driveFileId}&export=download&confirm=${encodeURIComponent(confirmMatch[1])}`;
  }
  return null;
}

export async function detectFileFormat(buf: Buffer, contentType: string, fileName: string): Promise<{ format: DetectedFormat; mimeType: string }> {
  const ct = (contentType || "").toLowerCase().split(";")[0].trim();
  const ext = (fileName.split(".").pop() || "").toLowerCase();

  // Magic bytes checks
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { format: "pdf", mimeType: "application/pdf" };
  }
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { format: "image", mimeType: "image/png" };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { format: "image", mimeType: "image/jpeg" };
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return { format: "image", mimeType: "image/webp" };
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WAVE") {
    return { format: "audio", mimeType: "audio/wav" };
  }
  if (buf.subarray(0, 3).toString("ascii") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return { format: "audio", mimeType: "audio/mpeg" };
  }
  if (buf.subarray(0, 4).toString("ascii") === "OggS") {
    return { format: "audio", mimeType: "audio/ogg" };
  }
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    if (ext === "m4a" || ct.startsWith("audio/")) return { format: "audio", mimeType: "audio/mp4" };
    return { format: "video", mimeType: "video/mp4" };
  }
  if (buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { format: "video", mimeType: "video/webm" };
  }

  // ZIP-based Office formats (PPTX / DOCX)
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    try {
      const zip = await JSZip.loadAsync(buf);
      if (zip.file("ppt/presentation.xml")) {
        return {
          format: "pptx",
          mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        };
      }
      if (zip.file("word/document.xml")) {
        return {
          format: "docx",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        };
      }
    } catch {
      // fall through
    }
  }

  if (ct === "text/plain" || ext === "txt" || ext === "md") {
    return { format: "text", mimeType: "text/plain" };
  }
  return { format: "unsupported", mimeType: ct || "application/octet-stream" };
}

async function fetchWithSafeRedirects(startUrl: string, timeoutMs = 25_000): Promise<{ res: Response; finalUrl: string } | DriveFetchFailure> {
  let currentUrl = startUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop < 6; hop++) {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== "https:" || !isAllowedHost(parsed.hostname)) {
        if (parsed.hostname.includes("accounts.google.com")) {
          return {
            ok: false,
            reason: "restricted",
            message: "This Google Drive file is private or requires university Google sign-in.",
            originalUrl: startUrl,
          };
        }
        return {
          ok: false,
          reason: "invalid_url",
          message: `Blocked redirect to untrusted host (${parsed.hostname}).`,
          originalUrl: startUrl,
        };
      }

      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": "CS-Lords-Lecture-Tutor/1.0" },
        cache: "no-store",
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        currentUrl = nextUrl;
        continue;
      }

      return { res, finalUrl: currentUrl };
    }

    return {
      ok: false,
      reason: "network_error",
      message: "Too many redirects while accessing Google Drive.",
      originalUrl: startUrl,
    };
  } catch (err) {
    return {
      ok: false,
      reason: "network_error",
      message: err instanceof Error ? err.message : "Network timeout accessing Google Drive.",
      originalUrl: startUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVerifiedDriveFile(params: {
  sourceUrl: string;
  downloadUrl?: string;
  fallbackTitle: string;
}): Promise<DriveFetchResult> {
  const safeTarget = buildSafeDownloadUrl(params.downloadUrl || params.sourceUrl);
  if (!safeTarget) {
    return {
      ok: false,
      reason: "invalid_url",
      message: "File URL is not an allowed Google Drive or Google Docs HTTPS link.",
      originalUrl: params.sourceUrl,
    };
  }

  const maxBytes = getMaxBytes();
  const initial = await fetchWithSafeRedirects(safeTarget.url);
  if ("ok" in initial && !initial.ok) return initial;

  let { res } = initial as { res: Response; finalUrl: string };

  // Optional fallback to Google Drive v3 API if public download was denied/HTML and GOOGLE_DRIVE_API_KEY is configured
  if ((!res.ok || (res.headers.get("content-type") || "").includes("text/html")) && safeTarget.driveFileId && process.env.GOOGLE_DRIVE_API_KEY) {
    const apiAttempt = await fetchWithSafeRedirects(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeTarget.driveFileId)}?alt=media&key=${encodeURIComponent(process.env.GOOGLE_DRIVE_API_KEY)}`
    );
    if (!("ok" in apiAttempt) && apiAttempt.res.ok) {
      res = apiAttempt.res;
    }
  }

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      reason: "restricted",
      message: "Google Drive denied access (restricted/private permissions).",
      originalUrl: params.sourceUrl,
    };
  }
  if (res.status === 404) {
    return {
      ok: false,
      reason: "not_found",
      message: "File was not found on Google Drive (it may have been deleted or moved).",
      originalUrl: params.sourceUrl,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      reason: "network_error",
      message: `Google Drive returned HTTP ${res.status}.`,
      originalUrl: params.sourceUrl,
    };
  }

  let buffer: Buffer;
  try {
    buffer = await readStreamWithLimit(res, maxBytes);
  } catch (err) {
    if (err instanceof Error && err.message === "TOO_LARGE") {
      return {
        ok: false,
        reason: "too_large",
        message: `File exceeds maximum supported size (${Math.round(maxBytes / 1024 / 1024)} MB).`,
        originalUrl: params.sourceUrl,
      };
    }
    return {
      ok: false,
      reason: "network_error",
      message: "Failed reading file stream from Google Drive.",
      originalUrl: params.sourceUrl,
    };
  }

  let contentType = res.headers.get("content-type") || "application/octet-stream";
  let fileName = parseFileName(res.headers.get("content-disposition"), params.fallbackTitle);

  // Handle Google Drive large-file confirmation HTML page safely
  if (contentType.toLowerCase().includes("text/html")) {
    const html = buffer.toString("utf8", 0, Math.min(buffer.length, 64_000));
    if (/accounts\.google\.com|Sign in|You need access|Request access/i.test(html)) {
      return {
        ok: false,
        reason: "restricted",
        message: "This Google Drive file requires permission or sign-in.",
        originalUrl: params.sourceUrl,
      };
    }
    const confirmUrl = extractDriveConfirmUrl(html, safeTarget.driveFileId);
    if (!confirmUrl) {
      return {
        ok: false,
        reason: "restricted",
        message: "Google Drive returned an HTML preview/permission page instead of a downloadable document.",
        originalUrl: params.sourceUrl,
      };
    }
    const second = await fetchWithSafeRedirects(confirmUrl);
    if ("ok" in second && !second.ok) return second;
    const secondRes = (second as { res: Response }).res;
    if (!secondRes.ok) {
      return {
        ok: false,
        reason: secondRes.status === 403 ? "restricted" : "network_error",
        message: `Google Drive download confirmation failed (HTTP ${secondRes.status}).`,
        originalUrl: params.sourceUrl,
      };
    }
    try {
      buffer = await readStreamWithLimit(secondRes, maxBytes);
    } catch {
      return {
        ok: false,
        reason: "too_large",
        message: `File exceeds maximum supported size (${Math.round(maxBytes / 1024 / 1024)} MB).`,
        originalUrl: params.sourceUrl,
      };
    }
    contentType = secondRes.headers.get("content-type") || contentType;
    fileName = parseFileName(secondRes.headers.get("content-disposition"), fileName);
  }

  const detected = await detectFileFormat(buffer, contentType, fileName);
  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");

  return {
    ok: true,
    buffer,
    contentType: detected.mimeType,
    fileName,
    format: detected.format,
    sizeBytes: buffer.byteLength,
    contentHash,
    etag: res.headers.get("etag"),
    driveFileId: safeTarget.driveFileId,
  };
}
