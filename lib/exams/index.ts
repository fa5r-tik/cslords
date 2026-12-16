import cppYear1 from "./cpp-year1.json";
import dsYear2 from "./ds-year2.json";

export type ExamQuestion = {
  id: number;
  question: string;
  code?: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  answer: "A" | "B" | "C" | "D";
  explanation: string;
};

export type ExamModel = {
  id: string;
  title: string;
  questions: ExamQuestion[];
};

export type ExamBank = {
  slug: string;
  title: string;
  subject: string;
  year: string;
  models: ExamModel[];
};

export const EXAMS: ExamBank[] = [
  {
    slug: "cpp-year1",
    title: "Structure of Programming (C++) — Exam Question Bank",
    subject: "Structure of Programming (C++)",
    year: "Year 1",
    models: cppYear1 as ExamModel[],
  },
  {
    slug: "ds-year2",
    title: "Data Structures — Exam Question Bank",
    subject: "Data Structures",
    year: "Year 2",
    models: dsYear2 as ExamModel[],
  },
];

export const getExam = (slug: string) => EXAMS.find((e) => e.slug === slug);
