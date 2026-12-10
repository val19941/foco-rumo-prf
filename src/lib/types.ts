export type ID = string;

export interface Subtopic {
  id: ID;
  name: string;
  done: boolean;
  /** Stable reference ID when this item belongs to the built-in catalog. */
  catalogId?: ID;
  /** Set only when the completion flag is explicitly changed; absent on legacy data. */
  doneUpdatedAt?: string;
  /** Independent spaced-review progress; never derived from the checklist flag. */
  reviewProgress?: ReviewProgress;
}

export interface ReviewLog {
  id?: ID;
  date: string;
  accuracy: number;
}

export interface ReviewState {
  learnedAt: string | null;
  stage: number;
  ease: number;
  lastReview: string | null;
  nextReview: string | null;
  flagged: boolean;
  reviews: ReviewLog[];
}

export interface ReviewEvent {
  id: ID;
  source: "session" | "manual" | "questions";
  sourceSessionId?: ID;
  kind: "estudo" | "revisao" | "desempenho";
  reviewModality?: ReviewModality;
  date: string;
  accuracy?: number;
  questionCount?: number;
}

/** Baseline preserves old progress; events allow deterministic recalculation after edits/deletions. */
export interface ReviewProgress {
  baseline: ReviewState;
  events: ReviewEvent[];
  current?: ReviewState;
}

export interface Topic {
  checklistDone?: boolean;
  id: ID;
  name: string;
  /** Stable reference ID when this item belongs to the built-in catalog. */
  catalogId?: ID;
  subtopics: Subtopic[];
  /** When the topic was first studied (starts the spaced-review cycle). */
  learnedAt: string | null;
  /** Number of successful review steps completed. */
  stage: number;
  /** Interval multiplier adjusted by performance (0.6 – 1.5). */
  ease: number;
  lastReview: string | null;
  nextReview: string | null;
  /** Marked for priority review after errors. */
  flagged: boolean;
  reviews: ReviewLog[];
  reviewProgress?: ReviewProgress;
}

export interface Subject {
  id: ID;
  name: string;
  /** Importance in the edital, 1–5. */
  importance: number;
  /** Perceived difficulty, 1–5. */
  difficulty: number;
  /** Self-declared mastery, 0–10. */
  mastery: number;
  topics: Topic[];
}

export type DistractionSource = "nenhuma" | "externa" | "pensamentos" | "ambos";

export interface Diary {
  easeStart: number;
  attention: number;
  distractions: number;
  source: DistractionSource;
  comprehension: number;
  recall: number;
  finishDifficulty: number;
  energy: number;
  focusQuality: number;
}

export type SessionKind = "teoria" | "questoes" | "revisao";
export type ReviewModality = "teorica" | "flashcards";

export type StudyMode = "estudo" | "descanso" | "interrupcao";
export interface StudyPeriod { mode: StudyMode; startedAt: string; endedAt: string | null; }

/** Catalog name snapshot attached to each content studied in a session. */
export interface StudyContentRef {
  subjectId: ID;
  subjectName: string;
  topicId: ID;
  topicName: string;
  subtopicId: ID | null;
  subtopicName: string | null;
}

export interface Session {
  endedAt?: string;
  restMs?: number;
  interruptionMs?: number;
  studyMs?: number;
  periods?: StudyPeriod[];
  subjectName?: string;
  topicName?: string;
  /** Optional for compatibility with sessions saved before content-level planning. */
  subtopicId?: ID | null;
  /** Snapshot label so history survives catalog edits and deletions. */
  subtopicName?: string;
  /** All content items studied; optional for compatibility with legacy sessions. */
  contents?: StudyContentRef[];
  /** Marks sessions whose review effects are tracked and reversible. */
  reviewTracked?: boolean;
  /** Used to choose the latest edited copy during account merges. */
  updatedAt?: string;
  id: ID;
  startedAt: string;
  subjectId: ID | null;
  topicId: ID | null;
  kind: SessionKind;
  reviewModality?: ReviewModality;
  startDelayMin: number;
  studiedMin: number;
  interruptions: number;
  questions: number;
  correct: number;
  sleep: number;
  anxiety: number;
  fatigue: number;
  diary: Diary;
  notes: string;
}

/** Question results are independent from study-session counters and durations. */
export interface QuestionPerformanceRecord {
  id: ID;
  date: string;
  platform: string;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  contents: StudyContentRef[];
  origin: "manual" | "external";
  /** Optional stable source identity reserved for future import adapters. */
  importRef?: QuestionImportReference;
  createdAt: string;
  updatedAt: string;
}

export type QuestionImportChannel = "extension" | "file" | "api";

export interface QuestionImportReference {
  channel: QuestionImportChannel;
  provider: string;
  externalId?: string;
  dedupKey: string;
}

export interface Dose {
  id: ID;
  takenAt: string;
  note: string;
}

export type MedPreset = "ir" | "la" | "custom";

export interface MedProfile {
  label: string;
  preset: MedPreset;
  onsetMin: number;
  peakStartMin: number;
  peakEndMin: number;
  durationMin: number;
  /** Times registered by the user according to their prescription ("HH:MM"). */
  scheduledTimes: string[];
  reminders: boolean;
}

export interface PlanBlock {
  id: ID;
  date: string;
  order: number;
  subjectId: ID;
  topicId: ID | null;
  /** Optional for compatibility with plans generated before content-level planning. */
  subtopicId?: ID | null;
  /** Snapshot label for display if the catalog later changes. */
  subtopicName?: string;
  /** All selected content items for this block; optional for legacy plans. */
  contents?: StudyContentRef[];
  minutes: number;
  kind: SessionKind;
  done: boolean;
}

export interface Plan {
  generatedAt: string;
  startDate: string;
  blocks: PlanBlock[];
}

export type Focus = "teoria" | "pratica" | "equilibrado";

export interface PlanAdjust {
  factor: number;
  focus: Focus;
}

export interface NotificationSettings {
  sound?: boolean;
  enabled: boolean;
  medication: boolean;
  study: boolean;
  reviews: boolean;
}

export interface Settings {
  subjectsPerDay?: number[];
  dailySubjects?: Record<string, ID[]>;
  /** Selected catalog content IDs; undefined means all available content for legacy accounts. */
  selectedContentIds?: ID[];
  /** Estudar tab selection, separate from the planner's content selection. */
  studySelectedContentIds?: ID[];
  /** Minutes available per weekday, index = Date#getDay() (0 = domingo). */
  availability: number[];
  blockMin: number;
  breakMin: number;
  studyStartTime: string;
  reviewIntervals: number[];
  targetHours: number;
  targetAccuracy: number;
  examDate: string | null;
  weeklyHoursGoal: number;
  notifications: NotificationSettings;
  adjustments: Record<ID, PlanAdjust>;
}

export interface ActiveStudy {
  mode?: StudyMode;
  endedAt?: string | null;
  periods?: StudyPeriod[];
  subjectId: ID | null;
  topicId: ID | null;
  subtopicId?: ID | null;
  subtopicName?: string;
  contents?: StudyContentRef[];
  kind: SessionKind;
  reviewModality?: ReviewModality;
  blockId: ID | null;
  preparedAt: string;
  startedAt: string | null;
  pausedAt: string | null;
  pausedMs: number;
  interruptions: number;
  targetMin: number;
}

export interface AppData {
  version: 1;
  subjects: Subject[];
  sessions: Session[];
  /** Optional for compatibility with older local snapshots, backups and account payloads. */
  questionRecords?: QuestionPerformanceRecord[];
  doses: Dose[];
  med: MedProfile;
  plan: Plan | null;
  settings: Settings;
  /** IDs of deleted catalog/custom content, retained as tombstones across sync and backups. */
  deletedContentIds?: ID[];
  deletedSessionIds?: ID[];
  deletedQuestionRecordIds?: ID[];
}
