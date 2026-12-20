import { normalizeAcademicText } from "@/lib/academic-search";
import type { ExtractedUnit } from "./parsers";

export type ChunkInput = {
  chunk_index: number;
  unit_type: "page" | "slide" | "section" | "timestamp";
  unit_number: number;
  unit_label: string;
  heading: string;
  content: string;
  normalized_content: string;
  token_estimate: number;
};

export type LectureOutlineItem = {
  index: number;
  title: string;
  unitLabel: string;
  startUnit: number;
  endUnit: number;
};

const MAX_CHUNK_CHARS = 1350;

function splitUnitText(text: string): string[] {
  if (text.length <= MAX_CHUNK_CHARS) return [text];
  const paragraphs = text.split(/\n\n+/);
  const parts: string[] = [];
  let current = "";

  for (const p of paragraphs) {
    if (current && current.length + p.length + 2 > MAX_CHUNK_CHARS) {
      parts.push(current.trim());
      current = p;
    } else if (p.length > MAX_CHUNK_CHARS) {
      if (current) {
        parts.push(current.trim());
        current = "";
      }
      for (let i = 0; i < p.length; i += MAX_CHUNK_CHARS) {
        parts.push(p.slice(i, i + MAX_CHUNK_CHARS).trim());
      }
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function buildLectureChunks(units: ExtractedUnit[]): ChunkInput[] {
  const chunks: ChunkInput[] = [];
  let idx = 0;
  for (const unit of units) {
    const pieces = splitUnitText(unit.text);
    for (const piece of pieces) {
      const normalized = normalizeAcademicText(`${unit.heading} ${piece}`);
      chunks.push({
        chunk_index: idx++,
        unit_type: unit.unitType,
        unit_number: unit.unitNumber,
        unit_label: unit.unitLabel,
        heading: unit.heading,
        content: piece,
        normalized_content: normalized,
        token_estimate: Math.max(1, Math.ceil(piece.length / 4)),
      });
    }
  }
  return chunks;
}

export function buildLectureOutline(units: ExtractedUnit[]): LectureOutlineItem[] {
  if (!units.length) return [];
  const outline: LectureOutlineItem[] = [];

  for (const u of units) {
    const cleanHead = u.heading.replace(/^#+\s*/, "").trim();
    const prev = outline[outline.length - 1];
    if (
      prev &&
      (prev.title.toLowerCase() === cleanHead.toLowerCase() ||
        (units.length > 16 && u.unitNumber - prev.startUnit < 2 && cleanHead.length < 25))
    ) {
      prev.endUnit = u.unitNumber;
      continue;
    }
    outline.push({
      index: outline.length + 1,
      title: cleanHead || u.unitLabel,
      unitLabel: u.unitLabel,
      startUnit: u.unitNumber,
      endUnit: u.unitNumber,
    });
  }

  return outline.slice(0, 30);
}
