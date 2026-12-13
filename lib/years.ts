export type FileItem = { id: string; name: string; url: string; download?: string; type: string; description?: string; createdAt: string };
export type Folder = { id: string; slug: string; name: string; order: number; files: FileItem[] };
export type Subject = { id: string; slug: string; name: string; nameAr?: string; year?: string; section?: string; image?: string; order: number; folders: Folder[] };
export type SectionItem = { id: string; slug: string; name: string; nameAr?: string; author?: string; year: string; order: number };
export type YearItem = { slug: string; name: string; nameAr?: string; order: number };
export type Content = { years?: YearItem[]; sections?: SectionItem[]; subjects: Subject[] };

export const DEFAULT_YEARS: YearItem[] = [
  { slug: "year-1", name: "First Year", nameAr: "سنة أولى", order: 1 },
  { slug: "year-3", name: "Third Year", nameAr: "سنة ثالثة", order: 2 },
];

export const YEARS = DEFAULT_YEARS;

export const getYear = (slug?: string, years: YearItem[] = DEFAULT_YEARS) =>
  years.find((y) => y.slug === (slug || "year-1")) || years[0] || DEFAULT_YEARS[0];
