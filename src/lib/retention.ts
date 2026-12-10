import { addDays, DAY_MS, startOfDay } from "./dates";
import { dampenedQuestionAccuracy } from "./performance";
import { completeReview, emptyReviewState, markLearned, prioritizeAfterErrors, scheduledIntervalDays } from "./review";
import type { ReviewEvent, ReviewProgress, ReviewState, Subject, Subtopic, Topic } from "./types";

/**
 * Estimativa: R(t) = R0 × 2^(-t/h), com t e h em dias.
 * O primeiro estudo usa R0=90%; revisões mapeiam acurácia para R0 entre
 * 45% e 95%, ponderado pela retenção anterior e por atraso (até 25% em 30 dias).
 * h parte do intervalo já calculado pelo agendador multiplicado pelo ease;
 * resultados individuais de questões usam acurácia amortecida por tamanho de
 * amostra antes de atualizar R0 e intervalo. Projeções supõem 80% de acurácia
 * e são somente visuais: não criam eventos nem alteram agendamentos.
 */
export const RETENTION_MODEL = {
  initialStudyR0: 0.9,
  reviewR0Min: 0.45,
  reviewR0Max: 0.95,
  assumedRecall: 0.75,
  assumedProjectionAccuracy: 0.8,
  feedbackFloor: 0.8,
  maxDelayPenalty: 0.25,
  delayPenaltyDays: 30,
} as const;

export interface RetentionTarget {
  key: string;
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  subtopicId: string | null;
  subtopicName: string | null;
  progress: ReviewProgress | ReviewState;
}

export interface RetentionMarker {
  id: string;
  date: string;
  kind: "estudo" | "revisao" | "questoes" | "projecao";
}

export interface RetentionModel {
  current: number;
  halfLifeDays: number;
  nextReview: string | null;
  markers: RetentionMarker[];
  valueAt: (date: Date) => number | null;
  withReviewsAt: (date: Date) => number | null;
}

export interface RetentionSeriesPoint {
  time: number;
  withReviews: number | null;
  withoutReviews: number | null;
  studyEvent?: boolean;
  reviewEvent?: boolean;
  questionEvent?: boolean;
  projectedEvent?: boolean;
}

export function retentionTargetKey(subjectId: string, topicId: string, subtopicId: string | null): string {
  return `${subjectId}:${topicId}:${subtopicId ?? "topic"}`;
}

function isReviewProgress(progress: ReviewProgress | ReviewState): progress is ReviewProgress {
  return "baseline" in progress && "events" in progress;
}

function validDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value).getTime();
  return Number.isFinite(date) ? date : null;
}

function hasValidHistory(progress: ReviewProgress | ReviewState): boolean {
  if (isReviewProgress(progress)) {
    return Boolean(
      validDate(progress.baseline.learnedAt) || validDate(progress.baseline.lastReview) || progress.baseline.reviews.some((review) => validDate(review.date)) ||
      progress.events.some((event) => validDate(event.date)),
    );
  }
  return Boolean(validDate(progress.learnedAt) || validDate(progress.lastReview) || progress.reviews.some((review) => validDate(review.date)));
}

function topicProgress(topic: Topic): ReviewProgress | ReviewState {
  return topic.reviewProgress ?? {
    learnedAt: topic.learnedAt, stage: topic.stage, ease: topic.ease, lastReview: topic.lastReview,
    nextReview: topic.nextReview, flagged: topic.flagged, reviews: topic.reviews,
  };
}

export function listRetentionTargets(subjects: Subject[]): RetentionTarget[] {
  const targets: RetentionTarget[] = [];
  for (const subject of subjects) for (const topic of subject.topics) {
    const parent = topicProgress(topic);
    if (hasValidHistory(parent)) targets.push({
      key: retentionTargetKey(subject.id, topic.id, null), subjectId: subject.id, subjectName: subject.name,
      topicId: topic.id, topicName: topic.name, subtopicId: null, subtopicName: null, progress: parent,
    });
    for (const subtopic of topic.subtopics) {
      if (!subtopic.reviewProgress || !hasValidHistory(subtopic.reviewProgress)) continue;
      targets.push({
        key: retentionTargetKey(subject.id, topic.id, subtopic.id), subjectId: subject.id, subjectName: subject.name,
        topicId: topic.id, topicName: topic.name, subtopicId: subtopic.id, subtopicName: subtopic.name,
        progress: subtopic.reviewProgress,
      });
    }
  }
  return targets;
}

interface TimedEvent extends ReviewEvent { checkpoint?: boolean; }
interface Segment { start: number; r0: number; halfLifeDays: number; }
interface BuiltTimeline { segments: Segment[]; state: ReviewState; markers: RetentionMarker[]; }

function baselineEvents(state: ReviewState, key: string): TimedEvent[] {
  const events: TimedEvent[] = [];
  if (validDate(state.learnedAt) !== null) events.push({ id: `legacy-study:${key}:${state.learnedAt}`, source: "manual", kind: "estudo", date: state.learnedAt! });
  const reviewDates = new Set<string>();
  for (const review of state.reviews) {
    if (validDate(review.date) === null) continue;
    reviewDates.add(review.date);
    events.push({ id: review.id ?? `legacy-review:${key}:${review.date}:${review.accuracy}`, source: "manual", kind: "revisao", date: review.date, accuracy: review.accuracy });
  }
  if (validDate(state.lastReview) !== null && !reviewDates.has(state.lastReview!))
    events.push({ id: `legacy-review:${key}:${state.lastReview}`, source: "manual", kind: "revisao", date: state.lastReview!, accuracy: RETENTION_MODEL.assumedRecall * 100 });
  return events;
}

function orderedHistory(target: RetentionTarget): { events: TimedEvent[]; checkpoint: ReviewState | null } {
  if (!isReviewProgress(target.progress)) return { events: baselineEvents(target.progress, target.key), checkpoint: target.progress };
  const base = target.progress.baseline;
  const legacy = baselineEvents(base, target.key);
  legacy.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  if (legacy.length) legacy[legacy.length - 1]!.checkpoint = true;
  const events = new Map<string, TimedEvent>();
  for (const event of [...legacy, ...target.progress.events]) if (validDate(event.date) !== null) events.set(event.id, event);
  return { events: [...events.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), checkpoint: legacy.length ? base : null };
}

function clamp(value: number, min: number, max: number): number { return Math.min(max, Math.max(min, value)); }

function decay(segment: Segment, time: number): number {
  const elapsedDays = Math.max(0, (time - segment.start) / DAY_MS);
  return clamp(segment.r0 * 2 ** (-elapsedDays / segment.halfLifeDays), 0, 1);
}

function modelEvent(
  event: TimedEvent,
  state: ReviewState,
  previous: Segment | null,
  intervals: number[],
  checkpoint: ReviewState | null,
): { state: ReviewState; segment: Segment } {
  const time = new Date(event.date);
  const before = previous ? decay(previous, time.getTime()) : 0.8;
  const due = validDate(state.nextReview);
  const overdueDays = due === null ? 0 : Math.max(0, (time.getTime() - due) / DAY_MS);
  const accuracy = clamp(event.accuracy ?? RETENTION_MODEL.assumedRecall * 100, 0, 100);
  let next = state;
  let r0: number;
  if (event.kind === "revisao" || event.kind === "desempenho") {
    const effectiveAccuracy = event.kind === "desempenho" ? dampenedQuestionAccuracy(accuracy, event.questionCount ?? 0) : accuracy;
    next = completeReview(state, effectiveAccuracy, intervals, time, event.id);
    const performance = RETENTION_MODEL.reviewR0Min + (RETENTION_MODEL.reviewR0Max - RETENTION_MODEL.reviewR0Min) * (effectiveAccuracy / 100);
    const feedback = RETENTION_MODEL.feedbackFloor + (1 - RETENTION_MODEL.feedbackFloor) * before;
    const delayPenalty = Math.max(1 - RETENTION_MODEL.maxDelayPenalty, 1 - Math.min(RETENTION_MODEL.maxDelayPenalty, overdueDays / RETENTION_MODEL.delayPenaltyDays * RETENTION_MODEL.maxDelayPenalty));
    r0 = clamp(performance * feedback * delayPenalty, 0.05, RETENTION_MODEL.reviewR0Max);
  } else {
    next = markLearned(state, intervals, time);
    if ((event.questionCount ?? 0) >= 3 && event.accuracy !== undefined) next = prioritizeAfterErrors(next, event.accuracy, time);
    r0 = event.questionCount && event.questionCount >= 3 && event.accuracy !== undefined
      ? RETENTION_MODEL.initialStudyR0 * (0.85 + 0.15 * clamp(event.accuracy / 100, 0, 1))
      : RETENTION_MODEL.initialStudyR0;
  }
  if (event.checkpoint && checkpoint) next = { ...checkpoint, reviews: [...checkpoint.reviews] };
  const scheduled = scheduledIntervalDays(next.stage, next.ease, intervals);
  const halfLifeDays = Math.max(0.5, scheduled / (1 + Math.min(1, overdueDays / RETENTION_MODEL.delayPenaltyDays)));
  return { state: next, segment: { start: time.getTime(), r0, halfLifeDays } };
}

function buildActualTimeline(target: RetentionTarget, now: Date, intervals: number[]): BuiltTimeline | null {
  const { events, checkpoint } = orderedHistory(target);
  const historical = events.filter((event) => new Date(event.date).getTime() <= now.getTime());
  if (!historical.length) return null;
  let state = emptyReviewState();
  let last: Segment | null = null;
  const segments: Segment[] = [];
  const markers: RetentionMarker[] = [];
  for (const event of historical) {
    const applied = modelEvent(event, state, last, intervals, checkpoint);
    state = applied.state;
    last = applied.segment;
    segments.push(applied.segment);
    markers.push({ id: event.id, date: event.date, kind: event.kind === "desempenho" ? "questoes" : event.kind });
  }
  if (!last) return null;
  if (isReviewProgress(target.progress)) {
    state = target.progress.current ?? (target.progress.events.length ? state : target.progress.baseline);
  } else state = target.progress;
  return { segments, state, markers };
}

function valueFrom(segments: Segment[], date: Date): number | null {
  const time = date.getTime();
  let segment: Segment | undefined;
  for (const item of segments) if (item.start <= time && (!segment || item.start > segment.start)) segment = item;
  return segment ? decay(segment, time) : null;
}

function projectedTimeline(target: RetentionTarget, now: Date, intervals: number[], futureDays: number): { segments: Segment[]; markers: RetentionMarker[] } | null {
  const actual = buildActualTimeline(target, now, intervals);
  if (!actual) return null;
  const segments = [...actual.segments];
  const markers: RetentionMarker[] = [];
  let state = { ...actual.state, reviews: [...actual.state.reviews] };
  const end = now.getTime() + futureDays * DAY_MS;
  for (let i = 0; i < 6; i++) {
    const due = validDate(state.nextReview);
    if (due === null) break;
    const time = Math.max(now.getTime(), due);
    if (time > end) break;
    const event: TimedEvent = { id: `projection:${target.key}:${i}:${time}`, source: "manual", kind: "revisao", date: new Date(time).toISOString(), accuracy: RETENTION_MODEL.assumedProjectionAccuracy * 100 };
    const applied = modelEvent(event, state, segments.at(-1) ?? null, intervals, null);
    state = applied.state;
    segments.push(applied.segment);
    markers.push({ id: event.id, date: event.date, kind: "projecao" });
  }
  return { segments, markers };
}

export function estimateContentRetention(target: RetentionTarget, now: Date, intervals: number[]): RetentionModel | null {
  const actual = buildActualTimeline(target, now, intervals);
  if (!actual) return null;
  const current = valueFrom(actual.segments, now);
  if (current === null) return null;
  const projected = projectedTimeline(target, now, intervals, 60);
  return {
    current,
    halfLifeDays: actual.segments.at(-1)!.halfLifeDays,
    nextReview: actual.state.nextReview,
    markers: [...actual.markers, ...(projected?.markers ?? [])],
    valueAt: (date) => valueFrom(actual.segments, date),
    withReviewsAt: (date) => projected ? valueFrom(projected.segments, date) : valueFrom(actual.segments, date),
  };
}

function hasEventBy(target: RetentionTarget, date: Date): boolean {
  return orderedHistory(target).events.some((event) => new Date(event.date).getTime() <= date.getTime());
}

function aggregationTargets(targets: RetentionTarget[], now: Date): RetentionTarget[] {
  const groups = new Map<string, RetentionTarget[]>();
  for (const target of targets) {
    const key = `${target.subjectId}:${target.topicId}`;
    const list = groups.get(key) ?? [];
    list.push(target);
    groups.set(key, list);
  }
  return [...groups.values()].flatMap((group) => {
    // Média simples: subtópicos com histórico substituem o pai nesse tópico;
    // quando não há subtópico válido, usa-se o histórico legado do pai.
    const validLeaves = group.filter((target) => target.subtopicId !== null && hasEventBy(target, now));
    return validLeaves.length ? validLeaves : group.filter((target) => target.subtopicId === null && hasEventBy(target, now));
  });
}

export function aggregateCurrentRetention(targets: RetentionTarget[], now: Date, intervals: number[]): number | null {
  const values = aggregationTargets(targets, now).flatMap((target) => {
    const model = estimateContentRetention(target, now, intervals);
    return model ? [model.current] : [];
  });
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function lowestRetentionContents(targets: RetentionTarget[], now: Date, intervals: number[], limit = 3): { target: RetentionTarget; retention: number }[] {
  return targets.flatMap((target) => {
    const model = estimateContentRetention(target, now, intervals);
    return model ? [{ target, retention: model.current }] : [];
  }).sort((a, b) => a.retention - b.retention).slice(0, limit);
}

export function retentionDashboardCounts(targets: RetentionTarget[], now: Date, intervals: number[]) {
  let pending = 0;
  let overdue = 0;
  const completedIds = new Set<string>();
  const completedSince = now.getTime() - 30 * DAY_MS;
  for (const target of targets) {
    const model = estimateContentRetention(target, now, intervals);
    const due = validDate(model?.nextReview);
    if (due !== null && due <= now.getTime()) {
      pending++;
      if (due < startOfDay(now).getTime()) overdue++;
    }
    for (const marker of model?.markers ?? []) {
      const date = new Date(marker.date).getTime();
      if (marker.kind === "revisao" && date >= completedSince && date <= now.getTime()) completedIds.add(marker.id);
    }
  }
  return { pending, overdue, completed: completedIds.size };
}

export function buildRetentionSeries(
  targets: RetentionTarget[],
  now: Date,
  intervals: number[],
  pastDays = 30,
  futureDays = 30,
): RetentionSeriesPoint[] {
  const effective = aggregationTargets(targets, now);
  const models = effective.flatMap((target) => {
    const model = estimateContentRetention(target, now, intervals);
    return model ? [{ target, model }] : [];
  });
  if (!models.length) return [];
  const start = startOfDay(addDays(now, -pastDays)).getTime();
  const end = now.getTime() + futureDays * DAY_MS;
  const times = new Set<number>([now.getTime()]);
  for (let time = start; time <= end; time += DAY_MS) times.add(time);
  for (const { model } of models) for (const marker of model.markers) {
    const time = new Date(marker.date).getTime();
    if (time >= start && time <= end) times.add(time);
  }
  return [...times].sort((a, b) => a - b).map((time) => {
    const at = new Date(time);
    const withValues = models.flatMap(({ model }) => {
      const value = model.withReviewsAt(at);
      return value === null ? [] : [value];
    });
    const withoutValues = models.flatMap(({ model }) => {
      const value = model.valueAt(at);
      return value === null ? [] : [value];
    });
    const markers = models.flatMap(({ model }) => model.markers).filter((marker) => new Date(marker.date).getTime() === time);
    return {
      time,
      withReviews: withValues.length ? withValues.reduce((sum, value) => sum + value, 0) / withValues.length : null,
      withoutReviews: withoutValues.length ? withoutValues.reduce((sum, value) => sum + value, 0) / withoutValues.length : null,
      ...(markers.some((marker) => marker.kind === "estudo") ? { studyEvent: true } : {}),
      ...(markers.some((marker) => marker.kind === "revisao") ? { reviewEvent: true } : {}),
      ...(markers.some((marker) => marker.kind === "questoes") ? { questionEvent: true } : {}),
      ...(markers.some((marker) => marker.kind === "projecao") ? { projectedEvent: true } : {}),
    };
  });
}
