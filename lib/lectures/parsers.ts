import JSZip from "jszip";
import { extractText } from "unpdf";
import type { DetectedFormat } from "./drive-fetcher";
import { getGeminiConfig } from "@/lib/ai/gemini";

export type ExtractedUnit = {
  unitType: "page" | "slide" | "section" | "timestamp";
  unitNumber: number;
  unitLabel: string;
  heading: string;
  text: string;
};

export type ParsedDocumentResult = {
  units: ExtractedUnit[];
  totalUnits: number;
  ocrUsed: boolean;
  errorMessage?: string;
};

const MAX_GEMINI_INLINE_BYTES = 18 * 1024 * 1024;

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function inferHeading(text: string, fallback: string): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/^©\s*copyright/i.test(l) && !/^\d+$/.test(l));
  return (lines[0] || fallback).slice(0, 110);
}

async function callGeminiMultimodal(parts: Array<Record<string, unknown>>, timeoutMs = 45_000): Promise<string | null> {
  const { apiKey, model, configured } = getGeminiConfig();
  if (!configured) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 8192 },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!r.ok) return null;
    const d = await r.json();
    const text = (d.candidates?.[0]?.content?.parts || [])
      .map((p: { text?: string }) => p.text || "")
      .join("\n")
      .trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function ocrPdfWithGemini(buffer: Buffer): Promise<ExtractedUnit[]> {
  if (buffer.byteLength > MAX_GEMINI_INLINE_BYTES) return [];
  const raw = await callGeminiMultimodal([
    {
      inlineData: {
        mimeType: "application/pdf",
        data: buffer.toString("base64"),
      },
    },
    {
      text: `Perform exact OCR and diagram transcription of this PDF document page by page.
Output strictly in this format for every page:
===PAGE 1===
[exact text + concise description of any diagrams, tables, or formulas visible on page 1]
===PAGE 2===
...
Do not invent content that is not visible in the document.`,
    },
  ]);

  if (!raw) return [];
  const sections = raw.split(/===PAGE\s+(\d+)===/i);
  const units: ExtractedUnit[] = [];
  for (let i = 1; i < sections.length; i += 2) {
    const pageNum = Number(sections[i]);
    const pageText = cleanText(sections[i + 1] || "");
    if (!Number.isFinite(pageNum) || !pageText) continue;
    units.push({
      unitType: "page",
      unitNumber: pageNum,
      unitLabel: `Page ${pageNum}`,
      heading: inferHeading(pageText, `Page ${pageNum}`),
      text: pageText,
    });
  }
  return units;
}

export async function inspectPdfPageVisual(
  buffer: Buffer,
  pageNumber: number,
  question: string
): Promise<string | null> {
  if (buffer.byteLength > MAX_GEMINI_INLINE_BYTES) return null;
  return callGeminiMultimodal([
    {
      inlineData: {
        mimeType: "application/pdf",
        data: buffer.toString("base64"),
      },
    },
    {
      text: `Focus ONLY on Page ${pageNumber} of this PDF document. Extract all text, formulas, tables, and describe every diagram/figure visible on Page ${pageNumber} clearly so it can answer: "${question}". Do not invent anything not shown on Page ${pageNumber}.`,
    },
  ]);
}

async function parsePdfDocument(buffer: Buffer): Promise<ParsedDocumentResult> {
  try {
    const { totalPages, text } = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(text) ? text : [String(text || "")];
    const units: ExtractedUnit[] = pages.map((pageRaw, idx) => {
      const cleaned = cleanText(pageRaw || "");
      const pageNum = idx + 1;
      return {
        unitType: "page",
        unitNumber: pageNum,
        unitLabel: `Page ${pageNum}`,
        heading: inferHeading(cleaned, `Page ${pageNum}`),
        text: cleaned,
      };
    });

    const totalChars = units.reduce((acc, u) => acc + u.text.replace(/\s+/g, "").length, 0);
    const avgChars = totalPages > 0 ? totalChars / totalPages : 0;
    const emptyPages = units.filter((u) => u.text.replace(/\s+/g, "").length < 20).length;

    // Scanned / image-only PDF fallback using Gemini Multimodal OCR
    if (totalPages > 0 && (avgChars < 40 || emptyPages / totalPages > 0.6)) {
      const ocrUnits = await ocrPdfWithGemini(buffer);
      if (ocrUnits.length > 0) {
        return { units: ocrUnits, totalUnits: ocrUnits.length, ocrUsed: true };
      }
      if (totalChars === 0) {
        return {
          units: [],
          totalUnits: totalPages,
          ocrUsed: false,
          errorMessage: "PDF appears to be scanned/image-only and OCR extraction could not complete.",
        };
      }
    }

    return {
      units: units.filter((u) => u.text.length > 0),
      totalUnits: totalPages || units.length,
      ocrUsed: false,
    };
  } catch (err) {
    return {
      units: [],
      totalUnits: 0,
      ocrUsed: false,
      errorMessage: err instanceof Error ? err.message : "Failed parsing PDF document",
    };
  }
}

async function parsePptxDocument(buffer: Buffer): Promise<ParsedDocumentResult> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .map((name) => {
        const m = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
        return m ? { name, num: Number(m[1]) } : null;
      })
      .filter((x): x is { name: string; num: number } => x !== null)
      .sort((a, b) => a.num - b.num);

    const units: ExtractedUnit[] = [];
    for (const s of slideFiles) {
      const xml = await zip.file(s.name)?.async("string");
      if (!xml) continue;
      // Extract paragraphs separated by <a:p>
      const paragraphs = xml.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) || [];
      const lines = paragraphs
        .map((p) =>
          (p.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) || [])
            .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, "")))
            .join("")
            .trim()
        )
        .filter(Boolean);

      let notesText = "";
      const notesPath = `ppt/notesSlides/notesSlide${s.num}.xml`;
      const notesXml = await zip.file(notesPath)?.async("string");
      if (notesXml) {
        const nTokens = (notesXml.match(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g) || [])
          .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, "")).trim())
          .filter((t) => t && !/^\d+$/.test(t));
        if (nTokens.length) notesText = `\nSpeaker Notes: ${nTokens.join(" ")}`;
      }

      const fullText = cleanText(`${lines.join("\n")}${notesText}`);
      if (!fullText) continue;
      units.push({
        unitType: "slide",
        unitNumber: s.num,
        unitLabel: `Slide ${s.num}`,
        heading: inferHeading(fullText, `Slide ${s.num}`),
        text: fullText,
      });
    }

    return { units, totalUnits: slideFiles.length || units.length, ocrUsed: false };
  } catch (err) {
    return {
      units: [],
      totalUnits: 0,
      ocrUsed: false,
      errorMessage: err instanceof Error ? err.message : "Failed parsing PPTX file",
    };
  }
}

async function parseDocxDocument(buffer: Buffer): Promise<ParsedDocumentResult> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file("word/document.xml")?.async("string");
    if (!xml) {
      return { units: [], totalUnits: 0, ocrUsed: false, errorMessage: "Invalid DOCX structure" };
    }

    const paragraphs = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
    const lines = paragraphs
      .map((p) => {
        const isHeading = /w:pStyle w:val="Heading\d+"/i.test(p);
        const text = (p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [])
          .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, "")))
          .join("")
          .trim();
        if (!text) return "";
        return isHeading ? `## ${text}` : text;
      })
      .filter(Boolean);

    // Group paragraphs into logical sections of ~1200 chars or at explicit headings
    const units: ExtractedUnit[] = [];
    let bufLines: string[] = [];
    let bufLen = 0;
    let secNum = 1;

    const flush = () => {
      const txt = cleanText(bufLines.join("\n"));
      if (!txt) return;
      units.push({
        unitType: "section",
        unitNumber: secNum,
        unitLabel: `Section ${secNum}`,
        heading: inferHeading(txt.replace(/^##\s*/, ""), `Section ${secNum}`),
        text: txt,
      });
      secNum++;
      bufLines = [];
      bufLen = 0;
    };

    for (const line of lines) {
      if ((line.startsWith("## ") && bufLen > 300) || bufLen > 1400) {
        flush();
      }
      bufLines.push(line);
      bufLen += line.length;
    }
    flush();

    return { units, totalUnits: units.length, ocrUsed: false };
  } catch (err) {
    return {
      units: [],
      totalUnits: 0,
      ocrUsed: false,
      errorMessage: err instanceof Error ? err.message : "Failed parsing DOCX file",
    };
  }
}

async function parseImageDocument(buffer: Buffer, mimeType: string): Promise<ParsedDocumentResult> {
  if (buffer.byteLength > MAX_GEMINI_INLINE_BYTES) {
    return { units: [], totalUnits: 1, ocrUsed: false, errorMessage: "Image file is too large for visual OCR." };
  }
  const text = await callGeminiMultimodal([
    { inlineData: { mimeType, data: buffer.toString("base64") } },
    {
      text: "Transcribe all text, equations, code, and diagrams visible in this study image accurately. Do not invent anything not visible.",
    },
  ]);
  if (!text) {
    return { units: [], totalUnits: 1, ocrUsed: false, errorMessage: "Could not extract text/content from image." };
  }
  return {
    units: [
      {
        unitType: "page",
        unitNumber: 1,
        unitLabel: "Page 1",
        heading: inferHeading(text, "Lecture Image"),
        text: cleanText(text),
      },
    ],
    totalUnits: 1,
    ocrUsed: true,
  };
}

async function parseMediaDocument(buffer: Buffer, mimeType: string): Promise<ParsedDocumentResult> {
  if (buffer.byteLength > MAX_GEMINI_INLINE_BYTES) {
    return {
      units: [],
      totalUnits: 0,
      ocrUsed: false,
      errorMessage:
        "Video/Audio file exceeds the 18MB inline transcription limit and no separate transcript was found. Please check the original file link.",
    };
  }
  const text = await callGeminiMultimodal(
    [
      { inlineData: { mimeType, data: buffer.toString("base64") } },
      {
        text: "Transcribe this educational audio/video lecture accurately with timestamps formatted as [MM:SS] at each topic change. Do not invent content if audio is unclear.",
      },
    ],
    60_000
  );
  if (!text) {
    return {
      units: [],
      totalUnits: 0,
      ocrUsed: false,
      errorMessage: "No accessible transcript could be extracted from this audio/video file.",
    };
  }

  const lines = text.split("\n").filter((l) => l.trim());
  const units: ExtractedUnit[] = [];
  let bucket: string[] = [];
  let idx = 1;
  let tsLabel = "00:00";

  for (const line of lines) {
    const tsMatch = line.match(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/);
    if (tsMatch && bucket.length >= 6) {
      units.push({
        unitType: "timestamp",
        unitNumber: idx,
        unitLabel: tsLabel,
        heading: inferHeading(bucket[0] || "", tsLabel),
        text: cleanText(bucket.join("\n")),
      });
      idx++;
      bucket = [];
      tsLabel = tsMatch[1];
    } else if (tsMatch && bucket.length === 0) {
      tsLabel = tsMatch[1];
    }
    bucket.push(line);
  }
  if (bucket.length) {
    units.push({
      unitType: "timestamp",
      unitNumber: idx,
      unitLabel: tsLabel,
      heading: inferHeading(bucket[0] || "", tsLabel),
      text: cleanText(bucket.join("\n")),
    });
  }

  return { units, totalUnits: units.length, ocrUsed: true };
}

export async function parseLectureBuffer(
  buffer: Buffer,
  format: DetectedFormat,
  mimeType: string
): Promise<ParsedDocumentResult> {
  switch (format) {
    case "pdf":
      return parsePdfDocument(buffer);
    case "pptx":
      return parsePptxDocument(buffer);
    case "docx":
      return parseDocxDocument(buffer);
    case "image":
      return parseImageDocument(buffer, mimeType);
    case "audio":
    case "video":
      return parseMediaDocument(buffer, mimeType);
    case "text": {
      const txt = cleanText(buffer.toString("utf8"));
      return {
        units: txt
          ? [{ unitType: "section", unitNumber: 1, unitLabel: "Section 1", heading: inferHeading(txt, "Document"), text: txt }]
          : [],
        totalUnits: txt ? 1 : 0,
        ocrUsed: false,
      };
    }
    default:
      return {
        units: [],
        totalUnits: 0,
        ocrUsed: false,
        errorMessage: `Unsupported file format (${mimeType}).`,
      };
  }
}
