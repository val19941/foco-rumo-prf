import { DAY_MS, endOfDay } from "./dates";
import { dampenedQuestionAccuracy, QUESTION_REVIEW_MIN_SAMPLE } from "./performance";
import type { QuestionPerformanceRecord, ReviewEvent, ReviewModality, ReviewProgress, ReviewState, Session, Subject, Subtopic, Topic } from "./types";

export const DEFAULT_INTERVALS = [1, 7, 15, 30];

export const REVIEW_MODALITY_LABEL = {
  teorica: "Revisão teórica",
  flashcards: "Revisão por flashcards",
} satisfies Record<ReviewModality, string>;

function intervalFor(stage: number, intervals: number[], ease: number): number {
  const base =
    stage < intervals.length
      ? (intervals[stage] ?? 1)
      : (intervals[intervals.length - 1] ?? 30) * 2;
  return Math.max(1, Math.round(base * ease));
}

export function scheduledIntervalDays(stage: number, ease: number, intervals: number[]): number {
  return intervalFor(stage, intervals, ease);
}

/** First contact with a topic: schedules the first review (default 24 h). */
export function markLearned<T extends ReviewState>(t: T, intervals: number[], now: Date): T {
  if (t.learnedAt) return t;
  return {
    ...t,
    learnedAt: now.toISOString(),
    stage: 0,
    nextReview: new Date(now.getTime() + intervalFor(0, intervals, t.ease) * DAY_MS).toISOString(),
  };
}

/**
 * Completes a review given its accuracy (0–100):
 * ≥ 80 advances to the next interval (≥ 90 also stretches future intervals by 10%), 60–79 repeats the current interval,
 * < 60 steps back, reduces the multiplier and schedules for tomorrow with priority.
 */
export function completeReview<T extends ReviewState>(t: T, accuracy: number, intervals: number[], now: Date, eventId?: string): T {
  let stage = t.stage;
  let ease = t.ease;
  let flagged = t.flagged;
  let days: number;
  if (accuracy >= 80) {
    stage = t.stage + 1;
    if (accuracy >= 90) ease = Math.min(1.5, +(ease + 0.1).toFixed(2));
    flagged = false;
    days = intervalFor(stage, intervals, ease);
  } else if (accuracy >= 60) {
    days = intervalFor(stage, intervals, ease);
  } else {
    stage = Math.max(0, t.stage - 1);
    ease = Math.max(0.6, +(ease - 0.15).toFixed(2));
    flagged = true;
    days = 1;
  }
  return {
    ...t,
    learnedAt: t.learnedAt ?? now.toISOString(),
    stage,
    ease,
    flagged,
    lastReview: now.toISOString(),
    nextReview: new Date(now.getTime() + days * DAY_MS).toISOString(),
    reviews: [...t.reviews, { ...(eventId ? { id: eventId } : {}), date: now.toISOString(), accuracy }],
  };
}

/** Errors in questions on a topic bring its review forward to tomorrow and flag it. */
export function prioritizeAfterErrors<T extends ReviewState>(t: T, accuracy: number, now: Date): T {
  if (accuracy >= 60) return t;
  const tomorrow = new Date(now.getTime() + DAY_MS);
  const next = t.nextReview && new Date(t.nextReview) < tomorrow ? t.nextReview : tomorrow.toISOString();
  return { ...t, flagged: true, learnedAt: t.learnedAt ?? now.toISOString(), nextReview: next };
}

export function emptyReviewState(): ReviewState {
  return { learnedAt: null, stage: 0, ease: 1, lastReview: null, nextReview: null, flagged: false, reviews: [] };
}

export function topicReviewState(topic: Topic): ReviewState {
  return {
    learnedAt: topic.learnedAt,
    stage: topic.stage,
    ease: topic.ease,
    lastReview: topic.lastReview,
    nextReview: topic.nextReview,
    flagged: topic.flagged,
    reviews: topic.reviews,
  };
}

export function replayReviewEvents(baseline: ReviewState, events: ReviewEvent[], intervals: number[]): ReviewState {
  let state: ReviewState = { ...baseline, reviews: [...baseline.reviews] };
  const ordered = [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const event of ordered) {
    const date = new Date(event.date);
    if (!Number.isFinite(date.getTime())) continue;
    if (event.kind === "revisao") {
      state = completeReview(state, event.accuracy ?? 70, intervals, date, event.id);
    } else if (event.kind === "desempenho") {
      if ((event.questionCount ?? 0) < QUESTION_REVIEW_MIN_SAMPLE) continue;
      const scheduled = completeReview(state, dampenedQuestionAccuracy(event.accuracy ?? 75, event.questionCount ?? 0), intervals, date, event.id);
      state = { ...scheduled, lastReview: state.lastReview, reviews: state.reviews };
    } else {
      state = markLearned(state, intervals, date);
      if (event.questionCount && event.questionCount >= 3 && event.accuracy !== undefined)
        state = prioritizeAfterErrors(state, event.accuracy, date);
    }
  }
  return state;
}

export function reviewStateWithEvents(progress: ReviewProgress, intervals: number[]): ReviewState {
  return progress.current ?? replayReviewEvents(progress.baseline, progress.events, intervals);
}

type SessionReviewTarget = { subjectId: string; topicId: string; subtopicId: string | null };
const targetKey = (target: SessionReviewTarget) => `${target.subjectId}:${target.topicId}:${target.subtopicId ?? "topic"}`;

function sessionTargets(session: Session): SessionReviewTarget[] {
  const targets = new Map<string, { subjectId: string; topicId: string; subtopicId: string | null }>();
  for (const content of session.contents ?? []) {
    const target = { subjectId: content.subjectId, topicId: content.topicId, subtopicId: content.subtopicId };
    targets.set(targetKey(target), target);
  }
  if (!targets.size && session.subjectId && session.topicId && session.subtopicId) {
    const target = { subjectId: session.subjectId, topicId: session.topicId, subtopicId: session.subtopicId };
    targets.set(targetKey(target), target);
  }
  const hasLeaf = [...targets.values()].some((target) => target.subtopicId !== null);
  if (session.reviewTracked && session.subjectId && session.topicId && !hasLeaf) {
    const target = { subjectId: session.subjectId, topicId: session.topicId, subtopicId: null };
    targets.set(targetKey(target), target);
  }
  return [...targets.values()].filter((target) => target.subtopicId !== null || session.reviewTracked);
}

function eventForSession(session: Session, target: SessionReviewTarget, targetCount: number): ReviewEvent {
  const targetId = target.subtopicId ?? target.topicId;
  const accuracy = targetCount === 1 && session.questions > 0
    ? (session.correct / session.questions) * 100
    : session.kind === "revisao" ? session.diary.recall * 10 : undefined;
  return {
    id: `session:${session.id}:${targetKey(target)}`,
    source: "session",
    sourceSessionId: session.id,
    kind: session.kind === "revisao" ? "revisao" : "estudo",
    ...(session.kind === "revisao" && session.reviewModality ? { reviewModality: session.reviewModality } : {}),
    date: session.endedAt ?? session.startedAt,
    ...(accuracy !== undefined ? { accuracy } : {}),
    questionCount: targetCount === 1 ? session.questions : 0,
  };
}

function applyProgress<T extends { reviewProgress?: ReviewProgress } & ReviewState>(item: T, wanted: ReviewEvent[], intervals: number[], empty = false): T {
  if (!item.reviewProgress && !wanted.length) return item;
  const existing = item.reviewProgress;
  const baseline = existing?.baseline ?? (empty ? emptyReviewState() : {
    learnedAt: item.learnedAt,
    stage: item.stage,
    ease: item.ease,
    lastReview: item.lastReview,
    nextReview: item.nextReview,
    flagged: item.flagged,
    reviews: item.reviews,
  });
  const preserved = existing?.events.filter((event) => event.source === "manual") ?? [];
  const unique = new Map([...preserved, ...wanted].map((event) => [event.id, event]));
  const events = [...unique.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const current = replayReviewEvents(baseline, events, intervals);
  return { ...item, ...current, reviewProgress: { baseline, events, current } };
}

function applySubtopicProgress(subtopic: Subtopic, wanted: ReviewEvent[], intervals: number[]): Subtopic {
  if (!subtopic.reviewProgress && !wanted.length) return subtopic;
  const baseline = subtopic.reviewProgress?.baseline ?? emptyReviewState();
  const preserved = subtopic.reviewProgress?.events.filter((event) => event.source === "manual") ?? [];
  const unique = new Map([...preserved, ...wanted].map((event) => [event.id, event]));
  const events = [...unique.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const current = replayReviewEvents(baseline, events, intervals);
  return { ...subtopic, reviewProgress: { baseline, events, current } };
}

/** Rebuilds only tracked session effects, making session edits/deletions reversible. */
export function syncSessionReviewProgress(
  subjects: Subject[],
  sessions: Session[],
  intervals: number[],
  questionRecords: QuestionPerformanceRecord[] = [],
): Subject[] {
  const byTarget = new Map<string, ReviewEvent[]>();
  for (const session of sessions) {
    const targets = sessionTargets(session);
    for (const target of targets) {
      const key = targetKey(target);
      const events = byTarget.get(key) ?? [];
      events.push(eventForSession(session, target, targets.length));
      byTarget.set(key, events);
    }
  }
  for (const record of questionRecords) {
    const answered = record.correct + record.wrong;
    // Aggregate results cannot be spread to several contents; tiny samples are not scheduling evidence.
    if (record.contents.length !== 1 || answered < QUESTION_REVIEW_MIN_SAMPLE) continue;
    const content = record.contents[0]!;
    const target = { subjectId: content.subjectId, topicId: content.topicId, subtopicId: content.subtopicId };
    const key = targetKey(target);
    const events = byTarget.get(key) ?? [];
    events.push({
      id: `questions:${record.id}:${key}`,
      source: "questions",
      kind: "desempenho",
      date: `${record.date}T12:00:00.000Z`,
      accuracy: record.correct / answered * 100,
      questionCount: answered,
    });
    byTarget.set(key, events);
  }
  return subjects.map((subject) => ({
    ...subject,
    topics: subject.topics.map((topic) => {
      const topicEvents = byTarget.get(`${subject.id}:${topic.id}:topic`) ?? [];
      const updatedTopic = applyProgress(topic, topicEvents, intervals);
      return {
        ...updatedTopic,
        subtopics: topic.subtopics.map((subtopic) => {
          const events = byTarget.get(`${subject.id}:${topic.id}:${subtopic.id}`) ?? [];
          return applySubtopicProgress(subtopic, events, intervals);
        }),
      };
    }),
  }));
}

export function recordManualReview<T extends ReviewState & { reviewProgress?: ReviewProgress }>(item: T, accuracy: number, intervals: number[], now: Date, id: string): T {
  const baseline = item.reviewProgress?.baseline ?? {
    learnedAt: item.learnedAt, stage: item.stage, ease: item.ease, lastReview: item.lastReview,
    nextReview: item.nextReview, flagged: item.flagged, reviews: item.reviews,
  };
  const events = [...(item.reviewProgress?.events ?? []), { id, source: "manual" as const, kind: "revisao" as const, date: now.toISOString(), accuracy }];
  const current = replayReviewEvents(baseline, events, intervals);
  return { ...item, ...current, reviewProgress: { baseline, events, current } };
}

export function recordManualStudy<T extends ReviewState & { reviewProgress?: ReviewProgress }>(item: T, intervals: number[], now: Date, id: string): T {
  const baseline = item.reviewProgress?.baseline ?? {
    learnedAt: item.learnedAt, stage: item.stage, ease: item.ease, lastReview: item.lastReview,
    nextReview: item.nextReview, flagged: item.flagged, reviews: item.reviews,
  };
  const events = [...(item.reviewProgress?.events ?? []), { id, source: "manual" as const, kind: "estudo" as const, date: now.toISOString() }];
  const current = replayReviewEvents(baseline, events, intervals);
  return { ...item, ...current, reviewProgress: { baseline, events, current } };
}

export function recordManualSubtopicReview(subtopic: Subtopic, accuracy: number, intervals: number[], now: Date, id: string): Subtopic {
  const baseline = subtopic.reviewProgress?.baseline ?? emptyReviewState();
  const events = [...(subtopic.reviewProgress?.events ?? []), { id, source: "manual" as const, kind: "revisao" as const, date: now.toISOString(), accuracy }];
  const current = replayReviewEvents(baseline, events, intervals);
  return { ...subtopic, reviewProgress: { baseline, events, current } };
}

export interface ReviewItem {
  subject: Subject;
  topic: Topic;
  subtopic: Subtopic | null;
  progress: ReviewState;
  due: Date;
  overdueDays: number;
}

export function reviewItems(subjects: Subject[], now: Date): ReviewItem[] {
  const out: ReviewItem[] = [];
  for (const s of subjects) for (const t of s.topics) {
    // Legacy topic reviews remain independently actionable even after leaf tracking begins.
    if (t.nextReview) {
      const due = new Date(t.nextReview);
      out.push({ subject: s, topic: t, subtopic: null, progress: topicReviewState(t), due, overdueDays: Math.floor((now.getTime() - due.getTime()) / DAY_MS) });
    }
    for (const subtopic of t.subtopics) {
      const progress = subtopic.reviewProgress && reviewStateWithEvents(subtopic.reviewProgress, DEFAULT_INTERVALS);
      if (!progress?.nextReview) continue;
      const due = new Date(progress.nextReview);
      out.push({ subject: s, topic: t, subtopic, progress, due, overdueDays: Math.floor((now.getTime() - due.getTime()) / DAY_MS) });
    }
  }
  return out.sort((a, b) => {
    if (a.progress.flagged !== b.progress.flagged) return a.progress.flagged ? -1 : 1;
    return a.due.getTime() - b.due.getTime();
  });
}

export function pendingReviews(subjects: Subject[], now: Date): ReviewItem[] {
  const limit = endOfDay(now).getTime();
  return reviewItems(subjects, now).filter((r) => r.due.getTime() <= limit);
}

/** Spreads overdue/pending reviews of one subject over the next days (max per day). */
export function redistributeReviews(subject: Subject, now: Date, perDay = 2): Subject {
  const limit = endOfDay(now).getTime();
  const pending = subject.topics
    .filter((t) => t.nextReview && new Date(t.nextReview).getTime() <= limit)
    .sort((a, b) => Number(b.flagged) - Number(a.flagged) || (a.nextReview ?? "").localeCompare(b.nextReview ?? ""));
  const newDates = new Map<string, string>();
  pending.forEach((t, i) => {
    const offset = Math.floor(i / perDay);
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    d.setHours(8, 0, 0, 0);
    newDates.set(t.id, d.toISOString());
  });
  return {
    ...subject,
    topics: subject.topics.map((t) => (newDates.has(t.id) ? { ...t, nextReview: newDates.get(t.id) ?? t.nextReview } : t)),
  };
}

export function stageLabel(t: ReviewState): string {
  if (!t.learnedAt) return "Não iniciado";
  if (t.stage >= 4) return "Manutenção";
  return `${t.stage + 1}ª revisão`;
}
