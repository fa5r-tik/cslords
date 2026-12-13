export type FileItem = { id: string; name: string; url: string; download?: string; type: string; description?: string; createdAt: string };
export type Folder = { id: string; slug: string; name: string; order: number; files: FileItem[] };
export type Subject = { id: string; slug: string; name: string; nameAr?: string; year?: string; section?: string; image?: string; order: number; folders: Folder[] };
export type YearSection = { id: string; slug: string; name: string; nameAr?: string; order: number };
export type YearItem = { slug: string; name: string; nameAr?: string; order: number; sections?: YearSection[] };
export type StaffEmail = { id: string; name: string; email: string; role: "doctor" | "ta" };
export type Content = { years?: YearItem[]; subjects: Subject[]; staffEmails?: StaffEmail[] };

export const DEFAULT_STAFF_EMAILS: StaffEmail[] = [
  { id: "d1", name: "DR RAWHY", email: "rawhy.ismail@acu.edu.eg", role: "doctor" },
  { id: "d2", name: "DR SOHA", email: "soha.elmasry@acu.edu.eg", role: "doctor" },
  { id: "d3", name: "DR BAHAA", email: "bahaanofal@acu.edu.eg", role: "doctor" },
  { id: "d4", name: "DR AHMED SEIF", email: "ahmed.seif@acu.edu.eg", role: "doctor" },
  { id: "d5", name: "DR ABDELATEIF EL KONY", email: "aelkouny@acu.edu.eg", role: "doctor" },
  { id: "t1", name: "ENG HADEER", email: "cs.staff55@acu.edu.eg", role: "ta" },
  { id: "t2", name: "ENG YARA", email: "cs.staff50@acu.edu.eg", role: "ta" },
  { id: "t3", name: "ENG SHAHD ATEF", email: "Shahd.Atef@acu.edu.eg", role: "ta" },
  { id: "t4", name: "ENG RAHMA SALAMA", email: "Rahma.Salama@acu.edu.eg", role: "ta" },
  { id: "t5", name: "ENG YOUMNA HISHAM", email: "Yomna.Hesham@acu.edu.eg", role: "ta" },
  { id: "t6", name: "ENG AYA MOHAMMED", email: "aya.Attia@acu.edu.eg", role: "ta" },
  { id: "t7", name: "ENG SALMA EL BADRY", email: "Salma.elbadry@acu.edu.eg", role: "ta" },
  { id: "t8", name: "ENG BASSEMA", email: "bassema.bedair@acu.edu.eg", role: "ta" },
  { id: "t9", name: "ENG MONICA", email: "Monica.Elkess@acu.edu.eg", role: "ta" },
  { id: "t10", name: "ENG MAYAR ATEF", email: "Mayar.Atef@acu.edu.eg", role: "ta" },
  { id: "t11", name: "ENG MARK", email: "cs.staff51@acu.edu.eg", role: "ta" },
  { id: "t12", name: "ENG MICHAEL", email: "Michael.Soliman@acu.edu.eg", role: "ta" },
  { id: "t13", name: "ENG ABDELNASSER", email: "mohamed.abdelnasser@acu.edu.eg", role: "ta" },
  { id: "t14", name: "ENG LOAY", email: "cs.staff47@acu.edu.eg", role: "ta" },
  { id: "t15", name: "ENG AHMED KAREM", email: "Ahmed.Karem@acu.edu.eg", role: "ta" },
];

export const DEFAULT_YEARS: YearItem[] = [
  { slug: "year-1", name: "First Year", nameAr: "سنة أولى", order: 1 },
  { slug: "year-3", name: "Third Year", nameAr: "سنة ثالثة", order: 2 },
];

export const YEARS = DEFAULT_YEARS;

export const getYear = (slug?: string, years: YearItem[] = DEFAULT_YEARS) =>
  years.find((y) => y.slug === (slug || "year-1")) || years[0] || DEFAULT_YEARS[0];
