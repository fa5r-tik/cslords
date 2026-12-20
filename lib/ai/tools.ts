import { z } from "zod";
import { getContent, getYears } from "@/lib/content";
import { searchAcademicContent } from "@/lib/academic-search";
import {
  buildStudentOverview,
  createStudyTask,
  createStudyTasksBatch,
  deleteStudyTask,
  listLearningProgress,
  listMemories,
  listStudyTasks,
  saveMemory,
  updateStudyTask,
  upsertLearningProgress,
} from "@/lib/assistant-store";
import {
  findLectureFiles,
  getPlatformFileById,
  getStudentLectureProgress,
  retrieveLectureChunks,
  upsertStudentLectureProgress,
} from "@/lib/lectures/store";
import { ensureLectureProcessed, inspectLecturePageDiagram } from "@/lib/lectures/processor";

export type ToolExecutionRecord = {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  requiresConfirmation?: boolean;
};

export const GEMINI_TOOL_DECLARATIONS = [
  {
    name: "searchAcademicContent",
    description:
      "Search CS Lords academic years, subjects, folders, lecture files, and practice exams using Arabic, English, or mixed aliases. Always call this before sharing platform links.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Subject, topic, folder, or file query in Arabic or English" },
        kind: { type: "STRING", description: "Optional filter: all, subject, category, file, exam, year" },
        subjectSlug: { type: "STRING", description: "Optional subject slug filter" },
      },
      required: ["query"],
    },
  },
  {
    name: "searchSubjectMaterials",
    description: "List all folders and files inside a specific subject on CS Lords.",
    parameters: {
      type: "OBJECT",
      properties: {
        subjectSlugOrName: { type: "STRING", description: "Subject slug or Arabic/English name" },
      },
      required: ["subjectSlugOrName"],
    },
  },
  {
    name: "getStudentProfile",
    description: "Retrieve the authenticated student's saved study memories, goals, preferences, difficulties, and academic overview.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "getStudentProgress",
    description: "Get the student's confirmed subject learning progress and study task statistics.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "updateLearningProgress",
    description:
      "Record explicitly confirmed completed lectures/items for a subject. ONLY call when the student explicitly confirms they completed those items.",
    parameters: {
      type: "OBJECT",
      properties: {
        subjectSlug: { type: "STRING", description: "Subject slug (e.g. data-structure, calculus-2)" },
        completedItems: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "List of explicitly confirmed completed lecture/lab names",
        },
        notes: { type: "STRING", description: "Optional concise progress note" },
      },
      required: ["subjectSlug", "completedItems"],
    },
  },
  {
    name: "getStudyPlan",
    description: "Fetch the student's real study planner tasks, overdue items, and overloaded days.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: { type: "STRING", description: "Optional filter: all, pending, completed, overdue" },
      },
    },
  },
  {
    name: "createStudyTask",
    description:
      "Create a single real study task in the student's Study Planner when the student clearly requested adding a task.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Clear task title" },
        subjectSlug: { type: "STRING", description: "Optional matching subject slug" },
        subjectName: { type: "STRING", description: "Subject display name" },
        taskType: { type: "STRING", description: "Lecture, Assignment, Revision, Quiz, Midterm, Final Exam, or Personal Study" },
        priority: { type: "STRING", description: "low, medium, or high" },
        dueDate: { type: "STRING", description: "YYYY-MM-DD date string" },
        durationMin: { type: "INTEGER", description: "Duration in minutes (5 to 600)" },
        description: { type: "STRING", description: "Optional details" },
      },
      required: ["title"],
    },
  },
  {
    name: "updateStudyTask",
    description: "Update an existing study task's title, due date, priority, status, or duration.",
    parameters: {
      type: "OBJECT",
      properties: {
        taskId: { type: "STRING", description: "UUID of the task to update" },
        title: { type: "STRING" },
        priority: { type: "STRING" },
        status: { type: "STRING", description: "pending, in_progress, completed, postponed" },
        dueDate: { type: "STRING", description: "YYYY-MM-DD" },
        durationMin: { type: "INTEGER" },
      },
      required: ["taskId"],
    },
  },
  {
    name: "completeStudyTask",
    description: "Mark a specific study task as completed after student confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        taskId: { type: "STRING", description: "UUID of the task" },
      },
      required: ["taskId"],
    },
  },
  {
    name: "deleteStudyTask",
    description: "Delete a study task. Must have confirmed=true only after explicit student confirmation.",
    parameters: {
      type: "OBJECT",
      properties: {
        taskId: { type: "STRING", description: "UUID of the task" },
        confirmed: { type: "BOOLEAN", description: "True only if student explicitly confirmed deletion" },
      },
      required: ["taskId", "confirmed"],
    },
  },
  {
    name: "saveStudyMemory",
    description: "Save a meaningful academic memory (goal, progress, difficulty, preference, commitment) for the current student.",
    parameters: {
      type: "OBJECT",
      properties: {
        memoryType: { type: "STRING", description: "goal, progress, difficulty, preference, or commitment" },
        content: { type: "STRING", description: "Concise factual statement to remember" },
        confidence: { type: "STRING", description: "confirmed, inferred, or temporary" },
        subjectSlug: { type: "STRING", description: "Optional related subject slug" },
      },
      required: ["memoryType", "content", "confidence"],
    },
  },
  {
    name: "getStudyMemories",
    description: "Retrieve the student's active saved memories.",
    parameters: {
      type: "OBJECT",
      properties: {
        memoryType: { type: "STRING", description: "Optional filter: goal, progress, difficulty, preference, commitment" },
      },
    },
  },
  {
    name: "getUpcomingDeadlines",
    description: "Get upcoming pending study tasks sorted by due date.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "generateStudySchedule",
    description:
      "Validate and optionally save a multi-day study plan. Set confirmed=false to prepare a schedule proposal for user approval, and confirmed=true ONLY after the student confirms.",
    parameters: {
      type: "OBJECT",
      properties: {
        confirmed: { type: "BOOLEAN", description: "False to preview proposal, true ONLY after explicit student confirmation" },
        tasks: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              subjectSlug: { type: "STRING" },
              subjectName: { type: "STRING" },
              taskType: { type: "STRING" },
              priority: { type: "STRING" },
              dueDate: { type: "STRING" },
              durationMin: { type: "INTEGER" },
            },
            required: ["title", "dueDate"],
          },
        },
      },
      required: ["confirmed", "tasks"],
    },
  },
  {
    name: "findLectureFile",
    description:
      "Resolve a student's request for a specific lecture, lab, or file (e.g., 'Lecture 1 Data Structures', 'المحاضرة التانية') into real CS Lords file candidates.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Lecture title, number, or subject description" },
        subjectSlug: { type: "STRING", description: "Optional subject slug filter" },
      },
      required: ["query"],
    },
  },
  {
    name: "loadAndInspectLecture",
    description:
      "Download (if not cached), extract, and inspect an actual CS Lords lecture file by fileId. Returns outline, total pages/slides, format, accessibility status, and student progress.",
    parameters: {
      type: "OBJECT",
      properties: {
        fileId: { type: "STRING", description: "UUID of the file from CS Lords database" },
      },
      required: ["fileId"],
    },
  },
  {
    name: "getLectureChunks",
    description:
      "Retrieve grounded lecture text chunks with page/slide numbers for teaching, summarizing, MCQs, flashcards, or answering specific questions.",
    parameters: {
      type: "OBJECT",
      properties: {
        fileId: { type: "STRING", description: "UUID of the lecture file" },
        query: { type: "STRING", description: "Topic or question to search inside the lecture" },
        unitNumber: { type: "INTEGER", description: "Specific page or slide number (e.g., 5 for Page 5)" },
        startUnit: { type: "INTEGER", description: "Start page/slide number for sequential reading" },
        endUnit: { type: "INTEGER", description: "End page/slide number for sequential reading" },
      },
      required: ["fileId"],
    },
  },
  {
    name: "inspectLectureVisualPage",
    description:
      "Use multimodal vision to inspect a diagram, chart, equation, or image on a specific page of a PDF lecture.",
    parameters: {
      type: "OBJECT",
      properties: {
        fileId: { type: "STRING", description: "UUID of the PDF lecture file" },
        pageNumber: { type: "INTEGER", description: "1-based page number to inspect visually" },
        question: { type: "STRING", description: "What to explain or check on that page" },
      },
      required: ["fileId", "pageNumber", "question"],
    },
  },
  {
    name: "updateLectureProgress",
    description:
      "Update the student's real progress inside a specific lecture file (last studied page/slide, status, reviewed units).",
    parameters: {
      type: "OBJECT",
      properties: {
        fileId: { type: "STRING", description: "UUID of the lecture file" },
        status: {
          type: "STRING",
          description: "not_started, in_progress, explanation_completed, revision_completed, or mastered",
        },
        currentUnitNumber: { type: "INTEGER", description: "Last studied page/slide number" },
        reviewedUnits: { type: "ARRAY", items: { type: "INTEGER" }, description: "Reviewed page/slide numbers" },
        lastMode: { type: "STRING", description: "Teaching mode used" },
      },
      required: ["fileId"],
    },
  },
];

const schemas = {
  searchAcademicContent: z.object({
    query: z.string().trim().min(1).max(200),
    kind: z.enum(["all", "subject", "category", "file", "exam", "year"]).optional(),
    subjectSlug: z.string().max(120).optional(),
  }),
  searchSubjectMaterials: z.object({
    subjectSlugOrName: z.string().trim().min(1).max(120),
  }),
  getStudentProfile: z.object({}),
  getStudentProgress: z.object({}),
  updateLearningProgress: z.object({
    subjectSlug: z.string().trim().min(1).max(120),
    completedItems: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
    notes: z.string().max(500).optional(),
  }),
  getStudyPlan: z.object({
    status: z.enum(["all", "pending", "completed", "overdue"]).optional(),
  }),
  createStudyTask: z.object({
    title: z.string().trim().min(2).max(200),
    subjectSlug: z.string().max(120).optional(),
    subjectName: z.string().max(120).optional(),
    taskType: z.string().max(60).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    durationMin: z.coerce.number().int().min(5).max(600).optional(),
    description: z.string().max(1000).optional(),
  }),
  updateStudyTask: z.object({
    taskId: z.string().uuid(),
    title: z.string().trim().min(2).max(200).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    status: z.enum(["pending", "in_progress", "completed", "postponed"]).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    durationMin: z.coerce.number().int().min(5).max(600).optional(),
  }),
  completeStudyTask: z.object({
    taskId: z.string().uuid(),
  }),
  deleteStudyTask: z.object({
    taskId: z.string().uuid(),
    confirmed: z.boolean(),
  }),
  saveStudyMemory: z.object({
    memoryType: z.enum(["goal", "progress", "difficulty", "preference", "commitment"]),
    content: z.string().trim().min(2).max(500),
    confidence: z.enum(["confirmed", "inferred", "temporary"]),
    subjectSlug: z.string().max(120).optional(),
  }),
  getStudyMemories: z.object({
    memoryType: z.enum(["goal", "progress", "difficulty", "preference", "commitment"]).optional(),
  }),
  getUpcomingDeadlines: z.object({}),
  generateStudySchedule: z.object({
    confirmed: z.boolean(),
    tasks: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(200),
          subjectSlug: z.string().max(120).optional(),
          subjectName: z.string().max(120).optional(),
          taskType: z.string().max(60).optional(),
          priority: z.enum(["low", "medium", "high"]).optional(),
          dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          durationMin: z.coerce.number().int().min(5).max(600).optional(),
        })
      )
      .min(1)
      .max(20),
  }),
  findLectureFile: z.object({
    query: z.string().trim().min(1).max(200),
    subjectSlug: z.string().max(120).optional(),
  }),
  loadAndInspectLecture: z.object({
    fileId: z.string().uuid(),
  }),
  getLectureChunks: z.object({
    fileId: z.string().uuid(),
    query: z.string().max(300).optional(),
    unitNumber: z.coerce.number().int().min(1).max(500).optional(),
    startUnit: z.coerce.number().int().min(1).max(500).optional(),
    endUnit: z.coerce.number().int().min(1).max(500).optional(),
  }),
  inspectLectureVisualPage: z.object({
    fileId: z.string().uuid(),
    pageNumber: z.coerce.number().int().min(1).max(500),
    question: z.string().trim().min(1).max(400),
  }),
  updateLectureProgress: z.object({
    fileId: z.string().uuid(),
    status: z
      .enum(["not_started", "in_progress", "explanation_completed", "revision_completed", "mastered"])
      .optional(),
    currentUnitNumber: z.coerce.number().int().min(1).max(500).optional(),
    reviewedUnits: z.array(z.coerce.number().int().min(1).max(500)).max(50).optional(),
    lastMode: z.string().max(40).optional(),
  }),
};

export async function executeAssistantTool(
  studentId: string,
  name: string,
  rawArgs: unknown
): Promise<{ result: Record<string, unknown>; record: ToolExecutionRecord }> {
  try {
    switch (name) {
      case "searchAcademicContent": {
        const parsed = schemas.searchAcademicContent.parse(rawArgs);
        const matches = await searchAcademicContent(parsed.query, {
          kind: parsed.kind || "all",
          subjectSlug: parsed.subjectSlug,
          limit: 12,
        });
        return {
          result: { found: matches.length, matches },
          record: { name, args: parsed, ok: true, summary: `Found ${matches.length} platform results for "${parsed.query}"` },
        };
      }

      case "searchSubjectMaterials": {
        const parsed = schemas.searchSubjectMaterials.parse(rawArgs);
        const content = await getContent();
        const years = getYears(content);
        const searchHits = await searchAcademicContent(parsed.subjectSlugOrName, { kind: "subject", limit: 3 });
        const targetSlug = searchHits[0]?.subjectSlug || parsed.subjectSlugOrName.toLowerCase();
        const subject = content.subjects.find(
          (s) =>
            s.slug.toLowerCase() === targetSlug.toLowerCase() ||
            s.name.toLowerCase().includes(parsed.subjectSlugOrName.toLowerCase()) ||
            (s.nameAr || "").includes(parsed.subjectSlugOrName)
        );
        if (!subject) {
          return {
            result: { found: false, message: "Subject not found on CS Lords." },
            record: { name, args: parsed, ok: true, summary: `No subject found matching "${parsed.subjectSlugOrName}"` },
          };
        }
        const yr = years.find((y) => y.slug === (subject.year || "year-1"));
        return {
          result: {
            found: true,
            subject: {
              slug: subject.slug,
              name: subject.name,
              nameAr: subject.nameAr || null,
              year: yr?.name || subject.year,
              href: `/s/${subject.slug}`,
              folders: subject.folders.map((f) => ({
                slug: f.slug,
                name: f.name,
                href: `/s/${subject.slug}/${f.slug}`,
                files: f.files.map((fl) => ({
                  id: fl.id,
                  name: fl.name,
                  type: fl.type,
                  href: `/api/go/${fl.id}`,
                })),
              })),
            },
          },
          record: { name, args: parsed, ok: true, summary: `Loaded materials for ${subject.name}` },
        };
      }

      case "getStudentProfile": {
        schemas.getStudentProfile.parse(rawArgs || {});
        const overview = await buildStudentOverview(studentId);
        return {
          result: overview,
          record: { name, args: {}, ok: true, summary: "Loaded student profile & overview" },
        };
      }

      case "getStudentProgress": {
        schemas.getStudentProgress.parse(rawArgs || {});
        const [progress, tasks] = await Promise.all([listLearningProgress(studentId), listStudyTasks(studentId)]);
        return {
          result: {
            subjects: progress,
            tasksCompleted: tasks.filter((t) => t.status === "completed").length,
            tasksPending: tasks.filter((t) => t.status !== "completed").length,
          },
          record: { name, args: {}, ok: true, summary: `Loaded progress across ${progress.length} subject(s)` },
        };
      }

      case "updateLearningProgress": {
        const parsed = schemas.updateLearningProgress.parse(rawArgs);
        const content = await getContent();
        const sub = content.subjects.find((s) => s.slug === parsed.subjectSlug);
        const resolvedSlug = sub?.slug || parsed.subjectSlug;
        const saved = await upsertLearningProgress(studentId, resolvedSlug, parsed.completedItems, parsed.notes);
        if (!saved) {
          return {
            result: { ok: false, error: "Could not save progress to database." },
            record: { name, args: parsed, ok: false, summary: "Database write failed for progress" },
          };
        }
        await saveMemory(studentId, {
          memory_type: "progress",
          content: `${sub?.name || resolvedSlug}: ${parsed.completedItems.join(", ")}`,
          confidence: "confirmed",
          source: "learning_progress",
          subject_slug: resolvedSlug,
        });
        return {
          result: { ok: true, progress: saved },
          record: { name, args: parsed, ok: true, summary: `Updated progress for ${resolvedSlug}` },
        };
      }

      case "getStudyPlan": {
        const parsed = schemas.getStudyPlan.parse(rawArgs || {});
        const tasks = await listStudyTasks(studentId);
        const today = new Date().toISOString().slice(0, 10);
        const filtered = tasks.filter((t) => {
          if (parsed.status === "completed") return t.status === "completed";
          if (parsed.status === "pending") return t.status !== "completed";
          if (parsed.status === "overdue") return t.status !== "completed" && !!t.due_date && t.due_date < today;
          return true;
        });
        return {
          result: { total: filtered.length, tasks: filtered.slice(0, 40) },
          record: { name, args: parsed, ok: true, summary: `Loaded ${filtered.length} study task(s)` },
        };
      }

      case "createStudyTask": {
        const parsed = schemas.createStudyTask.parse(rawArgs);
        const content = await getContent();
        const matchedSub = content.subjects.find(
          (s) =>
            (parsed.subjectSlug && s.slug === parsed.subjectSlug) ||
            (parsed.subjectName &&
              (s.name.toLowerCase() === parsed.subjectName.toLowerCase() || s.nameAr === parsed.subjectName))
        );
        const created = await createStudyTask(studentId, {
          title: parsed.title,
          subject_slug: matchedSub?.slug || parsed.subjectSlug || null,
          subject_name: matchedSub?.name || parsed.subjectName || "General",
          task_type: parsed.taskType || "Lecture",
          priority: parsed.priority || "medium",
          due_date: parsed.dueDate || null,
          duration_min: parsed.durationMin || 45,
          description: parsed.description || "",
        });
        if (!created) {
          return {
            result: { ok: false, error: "Failed to persist task in database." },
            record: { name, args: parsed, ok: false, summary: "Task creation failed" },
          };
        }
        return {
          result: { ok: true, task: created },
          record: { name, args: parsed, ok: true, summary: `Created task "${created.title}"` },
        };
      }

      case "updateStudyTask": {
        const parsed = schemas.updateStudyTask.parse(rawArgs);
        const existingTasks = await listStudyTasks(studentId);
        const current = existingTasks.find((t) => t.id === parsed.taskId);
        if (!current) {
          return {
            result: { ok: false, error: "Task not found or unauthorized." },
            record: { name, args: parsed, ok: false, summary: "Task not found" },
          };
        }
        const postponeIncrement =
          parsed.status === "postponed" || (parsed.dueDate && current.due_date && parsed.dueDate > current.due_date) ? 1 : 0;
        const updated = await updateStudyTask(studentId, parsed.taskId, {
          ...(parsed.title ? { title: parsed.title } : {}),
          ...(parsed.priority ? { priority: parsed.priority } : {}),
          ...(parsed.status ? { status: parsed.status } : {}),
          ...(parsed.dueDate ? { due_date: parsed.dueDate } : {}),
          ...(parsed.durationMin ? { duration_min: parsed.durationMin } : {}),
          ...(postponeIncrement ? { postpone_count: current.postpone_count + postponeIncrement } : {}),
        });
        if (!updated) {
          return {
            result: { ok: false, error: "Failed to update task." },
            record: { name, args: parsed, ok: false, summary: "Update failed" },
          };
        }
        return {
          result: { ok: true, task: updated },
          record: { name, args: parsed, ok: true, summary: `Updated task "${updated.title}"` },
        };
      }

      case "completeStudyTask": {
        const parsed = schemas.completeStudyTask.parse(rawArgs);
        const updated = await updateStudyTask(studentId, parsed.taskId, { status: "completed" });
        if (!updated) {
          return {
            result: { ok: false, error: "Task not found or failed to mark completed." },
            record: { name, args: parsed, ok: false, summary: "Complete task failed" },
          };
        }
        return {
          result: { ok: true, task: updated },
          record: { name, args: parsed, ok: true, summary: `Marked "${updated.title}" completed` },
        };
      }

      case "deleteStudyTask": {
        const parsed = schemas.deleteStudyTask.parse(rawArgs);
        if (!parsed.confirmed) {
          return {
            result: { ok: false, requiresConfirmation: true, message: "Ask the student to confirm before deleting." },
            record: { name, args: parsed, ok: true, requiresConfirmation: true, summary: "Awaiting deletion confirmation" },
          };
        }
        const ok = await deleteStudyTask(studentId, parsed.taskId);
        return {
          result: { ok },
          record: { name, args: parsed, ok, summary: ok ? "Deleted study task" : "Delete failed" },
        };
      }

      case "saveStudyMemory": {
        const parsed = schemas.saveStudyMemory.parse(rawArgs);
        const saved = await saveMemory(studentId, {
          memory_type: parsed.memoryType,
          content: parsed.content,
          confidence: parsed.confidence,
          source: "assistant_tool",
          subject_slug: parsed.subjectSlug || null,
        });
        if (!saved) {
          return {
            result: { ok: false, error: "Could not save memory." },
            record: { name, args: parsed, ok: false, summary: "Save memory failed" },
          };
        }
        return {
          result: { ok: true, memory: saved },
          record: { name, args: parsed, ok: true, summary: `Saved ${parsed.memoryType} memory` },
        };
      }

      case "getStudyMemories": {
        const parsed = schemas.getStudyMemories.parse(rawArgs || {});
        const memories = await listMemories(studentId, parsed.memoryType);
        return {
          result: { count: memories.length, memories },
          record: { name, args: parsed, ok: true, summary: `Retrieved ${memories.length} memories` },
        };
      }

      case "getUpcomingDeadlines": {
        schemas.getUpcomingDeadlines.parse(rawArgs || {});
        const today = new Date().toISOString().slice(0, 10);
        const tasks = (await listStudyTasks(studentId)).filter(
          (t) => t.status !== "completed" && !!t.due_date && t.due_date >= today
        );
        return {
          result: { count: tasks.length, deadlines: tasks.slice(0, 15) },
          record: { name, args: {}, ok: true, summary: `Loaded ${tasks.length} upcoming deadline(s)` },
        };
      }

      case "generateStudySchedule": {
        const parsed = schemas.generateStudySchedule.parse(rawArgs);
        if (!parsed.confirmed) {
          return {
            result: {
              ok: false,
              requiresConfirmation: true,
              proposedTasks: parsed.tasks,
              message: "Present this schedule to the student and ask for confirmation before saving.",
            },
            record: {
              name,
              args: parsed,
              ok: true,
              requiresConfirmation: true,
              summary: `Prepared ${parsed.tasks.length}-task schedule awaiting confirmation`,
            },
          };
        }
        const content = await getContent();
        const created = await createStudyTasksBatch(
          studentId,
          parsed.tasks.map((t) => {
            const matchedSub = content.subjects.find(
              (s) =>
                (t.subjectSlug && s.slug === t.subjectSlug) ||
                (t.subjectName && s.name.toLowerCase() === t.subjectName.toLowerCase())
            );
            return {
              title: t.title,
              subject_slug: matchedSub?.slug || t.subjectSlug || null,
              subject_name: matchedSub?.name || t.subjectName || "General",
              task_type: t.taskType || "Revision",
              priority: t.priority || "medium",
              due_date: t.dueDate,
              duration_min: t.durationMin || 45,
            };
          })
        );
        return {
          result: { ok: created.length > 0, createdCount: created.length, tasks: created },
          record: { name, args: parsed, ok: created.length > 0, summary: `Saved ${created.length} scheduled study task(s)` },
        };
      }

      case "findLectureFile": {
        const parsed = schemas.findLectureFile.parse(rawArgs);
        const matches = await findLectureFiles(parsed.query, parsed.subjectSlug);
        return {
          result: { found: matches.length, candidates: matches },
          record: { name, args: parsed, ok: true, summary: `Matched ${matches.length} lecture candidate(s)` },
        };
      }

      case "loadAndInspectLecture": {
        const parsed = schemas.loadAndInspectLecture.parse(rawArgs);
        const [proc, prog] = await Promise.all([
          ensureLectureProcessed(parsed.fileId),
          getStudentLectureProgress(studentId, parsed.fileId),
        ]);
        if (!proc.ok) {
          return {
            result: {
              ok: false,
              reason: proc.reason,
              message: proc.message,
              originalUrl: proc.originalUrl,
              platformHref: proc.platformHref,
              title: proc.meta?.title,
            },
            record: { name, args: parsed, ok: false, summary: `Lecture inaccessible: ${proc.reason}` },
          };
        }
        return {
          result: {
            ok: true,
            cached: proc.cached,
            cacheInvalidated: proc.cacheInvalidated,
            lecture: {
              fileId: proc.meta.fileId,
              title: proc.meta.title,
              subjectName: proc.meta.subjectName,
              subjectSlug: proc.meta.subjectSlug,
              yearName: proc.meta.yearName,
              platformHref: proc.meta.platformHref,
              originalUrl: proc.meta.url,
              format: proc.document.file_format,
              totalUnits: proc.document.total_pages,
              ocrUsed: proc.document.ocr_used,
              outline: proc.document.outline,
            },
            studentProgress: prog[0] || { status: "not_started", current_unit_number: 1, reviewed_units: [] },
          },
          record: { name, args: parsed, ok: true, summary: `Loaded "${proc.meta.title}" (${proc.document.total_pages} units)` },
        };
      }

      case "getLectureChunks": {
        const parsed = schemas.getLectureChunks.parse(rawArgs);
        const proc = await ensureLectureProcessed(parsed.fileId);
        if (!proc.ok) {
          return {
            result: {
              ok: false,
              reason: proc.reason,
              message: proc.message,
              originalUrl: proc.originalUrl,
              platformHref: proc.platformHref,
            },
            record: { name, args: parsed, ok: false, summary: `Could not retrieve chunks (${proc.reason})` },
          };
        }
        const chunks = await retrieveLectureChunks({
          fileId: parsed.fileId,
          query: parsed.query,
          unitNumber: parsed.unitNumber,
          startUnit: parsed.startUnit,
          endUnit: parsed.endUnit,
          limit: 6,
        });
        return {
          result: {
            ok: true,
            title: proc.meta.title,
            platformHref: proc.meta.platformHref,
            totalUnits: proc.document.total_pages,
            chunksCount: chunks.length,
            chunks: chunks.map((c) => ({
              unitLabel: c.unit_label,
              unitNumber: c.unit_number,
              heading: c.heading,
              content: c.content,
            })),
          },
          record: { name, args: parsed, ok: true, summary: `Retrieved ${chunks.length} lecture chunk(s)` },
        };
      }

      case "inspectLectureVisualPage": {
        const parsed = schemas.inspectLectureVisualPage.parse(rawArgs);
        const vis = await inspectLecturePageDiagram(parsed.fileId, parsed.pageNumber, parsed.question);
        if (!vis.ok) {
          return {
            result: { ok: false, message: vis.message, originalUrl: vis.originalUrl },
            record: { name, args: parsed, ok: false, summary: `Visual page check failed` },
          };
        }
        return {
          result: {
            ok: true,
            pageNumber: vis.pageNumber,
            title: vis.meta.title,
            platformHref: vis.meta.platformHref,
            visualContent: vis.visualAnalysis,
          },
          record: { name, args: parsed, ok: true, summary: `Inspected Page ${vis.pageNumber} visually` },
        };
      }

      case "updateLectureProgress": {
        const parsed = schemas.updateLectureProgress.parse(rawArgs);
        const meta = await getPlatformFileById(parsed.fileId);
        if (!meta) {
          return {
            result: { ok: false, error: "File not found in catalog." },
            record: { name, args: parsed, ok: false, summary: "File not found" },
          };
        }
        const saved = await upsertStudentLectureProgress(studentId, {
          fileId: parsed.fileId,
          subjectSlug: meta.subjectSlug,
          status: parsed.status,
          currentUnitNumber: parsed.currentUnitNumber,
          addReviewedUnits: parsed.reviewedUnits,
          lastMode: parsed.lastMode,
        });
        if (saved && (saved.status === "explanation_completed" || saved.status === "revision_completed" || saved.status === "mastered")) {
          await upsertLearningProgress(studentId, meta.subjectSlug, [meta.title]);
        }
        return {
          result: { ok: !!saved, progress: saved },
          record: { name, args: parsed, ok: !!saved, summary: `Updated lecture progress for ${meta.title}` },
        };
      }

      default:
        return {
          result: { ok: false, error: `Unknown tool: ${name}` },
          record: { name, args: {}, ok: false, summary: `Rejected unknown tool ${name}` },
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid tool arguments";
    return {
      result: { ok: false, error: msg },
      record: { name, args: {}, ok: false, summary: `Tool ${name} error: ${msg}` },
    };
  }
}
