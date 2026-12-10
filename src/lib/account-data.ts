import type { AppData, QuestionPerformanceRecord, ReviewProgress, Session, StudyContentRef, Subtopic } from './types';
import { createDefaultMed, createDefaultSettings, createSeedSubjects } from './seed';
import { expandReferenceSubjects } from './prf-catalog';
import { syncSessionReviewProgress } from './review';

export function freshAccountData(): AppData {
  return { version: 1, subjects: createSeedSubjects(), sessions: [], questionRecords: [], doses: [], med: createDefaultMed(), plan: null, settings: createDefaultSettings(), deletedContentIds: [], deletedSessionIds: [], deletedQuestionRecordIds: [] };
}

function timestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function validTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function mergeReviewProgress(remote?: ReviewProgress, local?: ReviewProgress): ReviewProgress | undefined {
  if (!remote && !local) return undefined;
  const baseline = remote?.baseline ?? local!.baseline;
  const events = new Map<string, ReviewProgress['events'][number]>();
  for (const event of [...(remote?.events ?? []), ...(local?.events ?? [])]) events.set(event.id, event);
  return { baseline, events: [...events.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) };
}

function topicActivity(topic: AppData["subjects"][number]["topics"][number]): number {
  return Math.max(
    timestamp(topic.learnedAt),
    timestamp(topic.lastReview),
    ...topic.reviews.map((review) => timestamp(review.date)),
  );
}

function mergeSubtopics(
  remote: AppData["subjects"][number]["topics"][number]["subtopics"],
  local: AppData["subjects"][number]["topics"][number]["subtopics"],
  deleted: ReadonlySet<string>,
) {
  const merged = new Map(remote.filter((subtopic) => !deleted.has(subtopic.id) && !(subtopic.catalogId && deleted.has(subtopic.catalogId))).map((subtopic) => [subtopic.id, subtopic]));
  for (const subtopic of local) {
    if (deleted.has(subtopic.id) || (subtopic.catalogId && deleted.has(subtopic.catalogId))) continue;
    const existing = merged.get(subtopic.id);
    if (!existing) {
      merged.set(subtopic.id, subtopic);
      continue;
    }
    const remoteTime = validTimestamp(existing.doneUpdatedAt);
    const localTime = validTimestamp(subtopic.doneUpdatedAt);
    // A timestamped edit beats a legacy value. With no timestamps on either copy, keep remote as the deterministic authority.
    const latest = localTime !== null && (remoteTime === null || localTime > remoteTime) ? subtopic : existing;
    const combined: Subtopic = { ...existing, ...subtopic, done: latest.done };
    const reviewProgress = mergeReviewProgress(existing.reviewProgress, subtopic.reviewProgress);
    if (reviewProgress) combined.reviewProgress = reviewProgress;
    else delete combined.reviewProgress;
    const catalogId = existing.catalogId ?? subtopic.catalogId;
    if (catalogId) combined.catalogId = catalogId;
    else delete combined.catalogId;
    if (latest.doneUpdatedAt) combined.doneUpdatedAt = latest.doneUpdatedAt;
    else delete combined.doneUpdatedAt;
    merged.set(subtopic.id, combined);
  }
  return [...merged.values()];
}

function mergeTopic(
  remote: AppData["subjects"][number]["topics"][number],
  local: AppData["subjects"][number]["topics"][number],
  deleted: ReadonlySet<string>,
) {
  const progress = topicActivity(local) > topicActivity(remote) ? local : remote;
  const reviews = new Map<string, (typeof remote.reviews)[number]>();
  for (const review of [...remote.reviews, ...local.reviews]) reviews.set(review.id ?? `${review.date}:${review.accuracy}`, review);
  const reviewProgress = mergeReviewProgress(remote.reviewProgress, local.reviewProgress);
  return {
    ...remote,
    ...local,
    learnedAt: [remote.learnedAt, local.learnedAt].filter((date): date is string => Boolean(date)).sort((a, b) => timestamp(a) - timestamp(b))[0] ?? null,
    stage: progress.stage,
    ease: progress.ease,
    lastReview: timestamp(local.lastReview) > timestamp(remote.lastReview) ? local.lastReview : remote.lastReview,
    nextReview: progress.nextReview,
    flagged: progress.flagged,
    reviews: [...reviews.values()].sort((a, b) => a.date.localeCompare(b.date)),
    ...(reviewProgress ? { reviewProgress } : {}),
    subtopics: mergeSubtopics(remote.subtopics, local.subtopics, deleted),
  };
}

function mergeSubjects(remote: AppData["subjects"], local: AppData["subjects"], deleted: ReadonlySet<string>): AppData["subjects"] {
  const merged = new Map(remote.filter((subject) => !deleted.has(subject.id)).map((subject) => [subject.id, subject]));
  for (const subject of local) {
    if (deleted.has(subject.id)) continue;
    const existing = merged.get(subject.id);
    if (!existing) {
      merged.set(subject.id, subject);
      continue;
    }
    const topics = new Map(existing.topics
      .filter((topic) => !deleted.has(topic.id) && !(topic.catalogId && deleted.has(topic.catalogId)))
      .map((topic) => [topic.id, topic]));
    for (const topic of subject.topics) {
      if (deleted.has(topic.id) || (topic.catalogId && deleted.has(topic.catalogId))) continue;
      const remoteTopic = topics.get(topic.id);
      topics.set(topic.id, remoteTopic ? mergeTopic(remoteTopic, topic, deleted) : {
        ...topic,
        subtopics: topic.subtopics.filter((subtopic) => !deleted.has(subtopic.id) && !(subtopic.catalogId && deleted.has(subtopic.catalogId))),
      });
    }
    // Local edits win for names and settings; review progress uses the newest recorded activity.
    merged.set(subject.id, { ...existing, ...subject, topics: [...topics.values()] });
  }
  return [...merged.values()];
}

/** Adds newly cataloged content to an account without replacing its IDs or progress. */
export function upgradeAccountCatalog(data: AppData): AppData {
  const deletedContentIds = [...new Set(data.deletedContentIds ?? [])];
  return {
    ...data,
    questionRecords: data.questionRecords ?? [],
    deletedQuestionRecordIds: [...new Set(data.deletedQuestionRecordIds ?? [])],
    deletedContentIds,
    subjects: expandReferenceSubjects(data.subjects, deletedContentIds),
  };
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(object[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

/** Merge by stable record ID, updated timestamp, then canonical content; tombstones win. */
export function mergeQuestionRecords(
  remote: QuestionPerformanceRecord[],
  local: QuestionPerformanceRecord[],
  deletedIds: ReadonlySet<string> = new Set(),
): QuestionPerformanceRecord[] {
  const merged = new Map<string, QuestionPerformanceRecord>();
  for (const record of [...remote, ...local]) {
    if (deletedIds.has(record.id)) continue;
    const current = merged.get(record.id);
    if (!current) { merged.set(record.id, record); continue; }
    const currentTime = timestamp(current.updatedAt);
    const incomingTime = timestamp(record.updatedAt);
    if (incomingTime > currentTime || (incomingTime === currentTime && stableSerialize(record) > stableSerialize(current)))
      merged.set(record.id, record);
  }
  return [...merged.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function mergeSessions(remote: AppData["sessions"], local: AppData["sessions"], deleted: ReadonlySet<string>): AppData["sessions"] {
  const merged = new Map(remote.filter((session) => !deleted.has(session.id)).map((session) => [session.id, session]));
  for (const session of local) {
    if (deleted.has(session.id)) continue;
    const existing = merged.get(session.id);
    if (!existing) {
      merged.set(session.id, session);
      continue;
    }
    if (timestamp(session.updatedAt) > timestamp(existing.updatedAt)) {
      merged.set(session.id, session);
      continue;
    }
    const combined: Session = { ...existing };
    if (combined.subjectName === undefined && session.subjectName !== undefined) combined.subjectName = session.subjectName;
    if (combined.topicName === undefined && session.topicName !== undefined) combined.topicName = session.topicName;
    if (combined.subtopicId === undefined && session.subtopicId !== undefined) combined.subtopicId = session.subtopicId;
    if (combined.subtopicName === undefined && session.subtopicName !== undefined) combined.subtopicName = session.subtopicName;
    if (combined.reviewTracked === undefined && session.reviewTracked !== undefined) combined.reviewTracked = session.reviewTracked;
    if (combined.kind === 'revisao' && session.kind === 'revisao' && combined.reviewModality === undefined && session.reviewModality !== undefined)
      combined.reviewModality = session.reviewModality;
    if (combined.updatedAt === undefined && session.updatedAt !== undefined) combined.updatedAt = session.updatedAt;
    if (combined.contents || session.contents) {
      const contents = new Map<string, StudyContentRef>();
      for (const content of [...(combined.contents ?? []), ...(session.contents ?? [])]) {
        const key = content.subtopicId ? `${content.subjectId}:${content.subtopicId}` : `${content.subjectId}:${content.topicId}`;
        if (!contents.has(key)) contents.set(key, content);
      }
      combined.contents = [...contents.values()];
    }
    merged.set(session.id, combined);
  }
  return [...merged.values()];
}

export function mergeInitialData(remote: AppData, local: AppData): AppData {
  const localEdited = JSON.stringify(local.subjects) !== JSON.stringify(createSeedSubjects());
  const deletedContentIds = [...new Set([...(remote.deletedContentIds ?? []), ...(local.deletedContentIds ?? [])])];
  const deletedSessionIds = [...new Set([...(remote.deletedSessionIds ?? []), ...(local.deletedSessionIds ?? [])])];
  const deletedQuestionRecordIds = [...new Set([...(remote.deletedQuestionRecordIds ?? []), ...(local.deletedQuestionRecordIds ?? [])])];
  const deleted = new Set(deletedContentIds);
  const doses = new Map(remote.doses.map((dose) => [dose.id, dose]));
  for (const dose of local.doses) if (!doses.has(dose.id)) doses.set(dose.id, dose);
  const merged = {
    ...remote,
    sessions: mergeSessions(remote.sessions, local.sessions, new Set(deletedSessionIds)),
    questionRecords: mergeQuestionRecords(remote.questionRecords ?? [], local.questionRecords ?? [], new Set(deletedQuestionRecordIds)),
    doses: [...doses.values()],
    subjects: localEdited ? mergeSubjects(remote.subjects, local.subjects, deleted) : remote.subjects,
    deletedContentIds,
    deletedSessionIds,
    deletedQuestionRecordIds,
    settings: local.settings.studySelectedContentIds !== undefined
      ? { ...remote.settings, studySelectedContentIds: local.settings.studySelectedContentIds }
      : remote.settings,
  };
  const upgraded = upgradeAccountCatalog(merged);
  return { ...upgraded, subjects: syncSessionReviewProgress(upgraded.subjects, upgraded.sessions, upgraded.settings.reviewIntervals, upgraded.questionRecords ?? []) };
}

export function needsInitialMerge(local: AppData) {
  return local.sessions.length > 0 || Boolean(local.questionRecords?.length) || local.doses.length > 0 || Boolean(local.deletedContentIds?.length) || Boolean(local.deletedSessionIds?.length) || Boolean(local.deletedQuestionRecordIds?.length) || local.settings.studySelectedContentIds !== undefined || JSON.stringify(local.subjects) !== JSON.stringify(createSeedSubjects());
}
