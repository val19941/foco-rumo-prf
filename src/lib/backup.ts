import { z } from "zod";
import type { AppData } from "./types";

const scale = z.number().min(0).max(10);
const reviewLog = z.object({ id: z.string().optional(), date: z.string(), accuracy: z.number() });
const reviewState = z.object({
  learnedAt: z.string().nullable(), stage: z.number(), ease: z.number(), lastReview: z.string().nullable(),
  nextReview: z.string().nullable(), flagged: z.boolean(), reviews: z.array(reviewLog),
});
const reviewProgress = z.object({
  baseline: reviewState,
  current: reviewState.optional(),
  events: z.array(z.object({
    id: z.string(), source: z.enum(["session", "manual", "questions"]), sourceSessionId: z.string().optional(),
    kind: z.enum(["estudo", "revisao", "desempenho"]), reviewModality: z.enum(["teorica", "flashcards"]).optional(), date: z.string(), accuracy: z.number().optional(), questionCount: z.number().optional(),
  })),
});
const topic = z.object({
  catalogId: z.string().optional(),
  id: z.string(),
  name: z.string(),
  subtopics: z.array(z.object({
    id: z.string(),
    name: z.string(),
    done: z.boolean(),
    catalogId: z.string().optional(),
    doneUpdatedAt: z.string().optional(),
    reviewProgress: reviewProgress.optional(),
  })),
  learnedAt: z.string().nullable(),
  stage: z.number(),
  ease: z.number(),
  lastReview: z.string().nullable(),
  nextReview: z.string().nullable(),
  flagged: z.boolean(),
  reviews: z.array(reviewLog),
  reviewProgress: reviewProgress.optional(),
});
const subject = z.object({
  id: z.string(),
  name: z.string(),
  importance: z.number(),
  difficulty: z.number(),
  mastery: z.number(),
  topics: z.array(topic),
});
const session = z.object({
  id: z.string(),
  startedAt: z.string(),
  subjectId: z.string().nullable(),
  topicId: z.string().nullable(),
  kind: z.enum(["teoria", "questoes", "revisao"]),
  reviewModality: z.enum(["teorica", "flashcards"]).optional(),
  startDelayMin: z.number(),
  studiedMin: z.number(),
  studyMs: z.number().nonnegative().optional(),
  restMs: z.number().nonnegative().optional(),
  interruptionMs: z.number().nonnegative().optional(),
  endedAt: z.string().optional(),
  updatedAt: z.string().optional(),
  reviewTracked: z.boolean().optional(),
  subjectName: z.string().optional(),
  topicName: z.string().optional(),
  subtopicId: z.string().nullable().optional(),
  subtopicName: z.string().optional(),
  contents: z.array(z.object({
    subjectId: z.string(),
    subjectName: z.string(),
    topicId: z.string(),
    topicName: z.string(),
    subtopicId: z.string().nullable(),
    subtopicName: z.string().nullable(),
  })).optional(),
  periods: z.array(z.object({ mode: z.enum(["estudo", "descanso", "interrupcao"]), startedAt: z.string(), endedAt: z.string().nullable() })).optional(),
  interruptions: z.number(),
  questions: z.number(),
  correct: z.number(),
  sleep: scale,
  anxiety: scale,
  fatigue: scale,
  diary: z.object({
    easeStart: scale,
    attention: scale,
    distractions: z.number(),
    source: z.enum(["nenhuma", "externa", "pensamentos", "ambos"]),
    comprehension: scale,
    recall: scale,
    finishDifficulty: scale,
    energy: scale,
    focusQuality: scale,
  }),
  notes: z.string(),
});
const studyContentRef = z.object({
  subjectId: z.string(), subjectName: z.string(), topicId: z.string(), topicName: z.string(),
  subtopicId: z.string().nullable(), subtopicName: z.string().nullable(),
});
const questionRecord = z.object({
  id: z.string(), date: z.string(), platform: z.string().trim().min(1),
  total: z.number().int().nonnegative(), correct: z.number().int().nonnegative(),
  wrong: z.number().int().nonnegative(), unanswered: z.number().int().nonnegative(),
  contents: z.array(studyContentRef).min(1), origin: z.enum(["manual", "external"]),
  importRef: z.object({
    channel: z.enum(["extension", "file", "api"]), provider: z.string().min(1),
    externalId: z.string().optional(), dedupKey: z.string().min(1),
  }).optional(),
  createdAt: z.string(), updatedAt: z.string(),
}).refine((record) => record.correct + record.wrong + record.unanswered === record.total, "Inconsistent question counts");
const backupSchema = z.object({
  app: z.literal("FocusStudy"),
  exportedAt: z.string(),
  data: z.object({
    version: z.literal(1),
    subjects: z.array(subject),
    sessions: z.array(session),
    questionRecords: z.array(questionRecord).optional(),
    doses: z.array(z.object({ id: z.string(), takenAt: z.string(), note: z.string() })),
    med: z.record(z.unknown()),
    deletedContentIds: z.array(z.string()).optional(),
    deletedSessionIds: z.array(z.string()).optional(),
    deletedQuestionRecordIds: z.array(z.string()).optional(),
    plan: z
      .object({
        generatedAt: z.string(),
        startDate: z.string(),
        blocks: z.array(
          z.object({
            id: z.string(),
            date: z.string(),
            order: z.number(),
            subjectId: z.string(),
            topicId: z.string().nullable(),
            subtopicId: z.string().nullable().optional(),
            subtopicName: z.string().optional(),
            contents: z.array(z.object({
              subjectId: z.string(),
              subjectName: z.string(),
              topicId: z.string(),
              topicName: z.string(),
              subtopicId: z.string().nullable(),
              subtopicName: z.string().nullable(),
            })).optional(),
            minutes: z.number(),
            kind: z.enum(["teoria", "questoes", "revisao"]),
            done: z.boolean(),
          }),
        ),
      })
      .nullable(),
    settings: z.record(z.unknown()),
  }),
});

export function buildBackup(data: AppData) {
  return { app: "FocusStudy", exportedAt: new Date().toISOString(), data };
}

export function parseBackup(text: string): { ok: true; data: AppData } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }
  const r = backupSchema.safeParse(json);
  if (!r.success) return { ok: false, error: "O arquivo não parece ser um backup do FocusStudy." };
  return { ok: true, data: r.data.data as unknown as AppData };
}

export function downloadFile(name: string, content: string | Blob, type = "application/json") {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
