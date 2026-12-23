import cppYear1 from "./cpp-year1.json";
import dsYear2 from "./ds-year2.json";
import snsYear1 from "./sns-year1.json";

export type ExamQuestion = {
  id: number;
  question: string;
  code?: string;
  options: Partial<Record<"A" | "B" | "C" | "D", string>>;
  answer: "A" | "B" | "C" | "D";
  explanation?: string;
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
  subjectSlug?: string;
  year: string;
  dir?: "ltr" | "rtl";
  models: ExamModel[];
};

export const EXAMS: ExamBank[] = [
  {
    slug: "cpp-year1",
    title: "Structure of Programming (C++) — Exam Question Bank",
    subject: "Structure of Programming (C++)",
    subjectSlug: "structure-programming",
    year: "Year 1",
    dir: "ltr",
    models: cppYear1 as ExamModel[],
  },
  {
    slug: "sns-year1",
    title: "مفهوم الدولة والأمن القومي (SNS) — نماذج الامتحانات",
    subject: "الأمن القومي ومفهوم الدولة (SNS)",
    subjectSlug: "sns",
    year: "Year 1",
    dir: "rtl",
    models: snsYear1 as ExamModel[],
  },
  {
    slug: "ds-year2",
    title: "Data Structures — Exam Question Bank",
    subject: "Data Structures",
    subjectSlug: "data-structure",
    year: "Year 2",
    dir: "ltr",
    models: dsYear2 as ExamModel[],
  },
];

export const getExam = (slug: string) => EXAMS.find((e) => e.slug === slug);

export const getExamsBySubject = (subjectSlug: string) =>
  EXAMS.filter((e) => e.subjectSlug === subjectSlug);
