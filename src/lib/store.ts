import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { uid } from "./dates";
import { changeStudyMode, finishStudy } from "./study-timing";
import { markLearned, recordManualReview, recordManualStudy, recordManualSubtopicReview, redistributeReviews, syncSessionReviewProgress } from "./review";
import { createDefaultMed, createDefaultSettings, createSeedSubjects } from "./seed";
import { catalogTopicId, expandReferenceSubjects } from "./prf-catalog";
import { upgradeAccountCatalog } from "./account-data";
import type {
  ActiveStudy,
  AppData,
  Dose,
  ID,
  MedProfile,
  Plan,
  PlanAdjust,
  QuestionPerformanceRecord,
  Session,
  SessionKind,
  Settings,
  Subject,
  Topic,
} from "./types";

export interface AppState extends AppData {
  active: ActiveStudy | null;
  pendingStudy: { subjectId: ID | null; topicId: ID | null; subtopicId?: ID | null; subtopicName?: string; contents?: AppData["sessions"][number]["contents"]; kind: SessionKind; blockId: ID | null; minutes: number } | null;
  notified: Record<string, number>;

  addSession: (s: Omit<Session, "id">, blockId?: ID | null) => void;
  updateSession: (id: ID, patch: Partial<Omit<Session, "id">>) => void;
  deleteSession: (id: ID) => void;
  addQuestionRecord: (record: Omit<QuestionPerformanceRecord, "id" | "createdAt" | "updatedAt">) => ID;
  updateQuestionRecord: (id: ID, patch: Partial<Omit<QuestionPerformanceRecord, "id" | "createdAt" | "updatedAt">>) => void;
  deleteQuestionRecord: (id: ID) => void;

  addSubject: (name: string) => ID;
  updateSubject: (id: ID, patch: Partial<Omit<Subject, "id" | "topics">>) => void;
  deleteSubject: (id: ID) => void;
  addTopic: (subjectId: ID, name: string) => void;
  updateTopic: (subjectId: ID, topicId: ID, patch: Partial<Topic>) => void;
  deleteTopic: (subjectId: ID, topicId: ID) => void;
  addSubtopic: (subjectId: ID, topicId: ID, name: string) => void;
  toggleSubtopic: (subjectId: ID, topicId: ID, subId: ID) => void;
  deleteSubtopic: (subjectId: ID, topicId: ID, subId: ID) => void;
  markTopicLearned: (subjectId: ID, topicId: ID) => void;
  reviewTopic: (subjectId: ID, topicId: ID, accuracy: number) => void;
  reviewSubtopic: (subjectId: ID, topicId: ID, subtopicId: ID, accuracy: number) => void;
  redistribute: (subjectId: ID) => void;

  addDose: (takenAt: Date, note?: string) => void;
  deleteDose: (id: ID) => void;
  setMed: (patch: Partial<MedProfile>) => void;

  setPlan: (plan: Plan | null) => void;
  toggleBlock: (id: ID) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setAdjustments: (adj: Record<ID, PlanAdjust>) => void;

  planStudy: (p: AppState["pendingStudy"]) => void;
  prepare: (a: Omit<ActiveStudy, "preparedAt" | "startedAt" | "pausedAt" | "pausedMs" | "interruptions">) => void;
  begin: () => void;
  pause: () => void;
  resume: () => void;
  interrupt: () => void;
  cancelActive: () => void;
  finishActive: () => void;

  markNotified: (key: string) => void;
  importData: (d: AppData) => void;
  resetAll: () => void;
}

function initialData(): AppData {
  return {
    version: 1,
    subjects: createSeedSubjects(),
    sessions: [],
    questionRecords: [],
    doses: [],
    med: createDefaultMed(),
    plan: null,
    settings: createDefaultSettings(),
    deletedContentIds: [],
    deletedSessionIds: [],
    deletedQuestionRecordIds: [],
  };
}

function withTombstones(existing: string[] | undefined, ...ids: (ID | undefined)[]): ID[] {
  return [...new Set([...(existing ?? []), ...ids.filter((id): id is ID => Boolean(id))])];
}

function mapTopic(subjects: Subject[], sid: ID, tid: ID, f: (t: Topic) => Topic): Subject[] {
  return subjects.map((s) =>
    s.id !== sid ? s : { ...s, topics: s.topics.map((t) => (t.id === tid ? f(t) : t)) },
  );
}

function newTopic(name: string): Topic {
  return {
    id: uid(),
    name,
    subtopics: [],
    learnedAt: null,
    stage: 0,
    ease: 1,
    lastReview: null,
    nextReview: null,
    flagged: false,
    reviews: [],
  };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initialData(),
      active: null,
      pendingStudy: null,
      notified: {},

      addSession: (s, blockId) =>
        set((st) => {
          const session: Session = { ...s, id: uid(), reviewTracked: true };
          const sessions = [...st.sessions, session];
          const subjects = syncSessionReviewProgress(st.subjects, sessions, st.settings.reviewIntervals, st.questionRecords ?? []);
          const plan =
            blockId && st.plan
              ? { ...st.plan, blocks: st.plan.blocks.map((b) => (b.id === blockId ? { ...b, done: true } : b)) }
              : st.plan;
          return { sessions, subjects, plan };
        }),
      updateSession: (id, patch) => set((st) => {
        const sessions = st.sessions.map((session) => session.id === id ? { ...session, ...patch, id, updatedAt: new Date().toISOString() } : session);
        return { sessions, subjects: syncSessionReviewProgress(st.subjects, sessions, st.settings.reviewIntervals, st.questionRecords ?? []) };
      }),
      deleteSession: (id) => set((st) => {
        const sessions = st.sessions.filter((session) => session.id !== id);
        return {
          sessions,
          subjects: syncSessionReviewProgress(st.subjects, sessions, st.settings.reviewIntervals, st.questionRecords ?? []),
          deletedSessionIds: withTombstones(st.deletedSessionIds, id),
        };
      }),
      addQuestionRecord: (record) => {
        const id = uid();
        set((st) => {
          const now = new Date().toISOString();
          const questionRecords = [...(st.questionRecords ?? []), { ...record, id, createdAt: now, updatedAt: now }];
          return { questionRecords, subjects: syncSessionReviewProgress(st.subjects, st.sessions, st.settings.reviewIntervals, questionRecords) };
        });
        return id;
      },
      updateQuestionRecord: (id, patch) => set((st) => {
        const questionRecords = (st.questionRecords ?? []).map((record) => record.id === id
          ? { ...record, ...patch, id, createdAt: record.createdAt, updatedAt: new Date().toISOString() }
          : record);
        return { questionRecords, subjects: syncSessionReviewProgress(st.subjects, st.sessions, st.settings.reviewIntervals, questionRecords) };
      }),
      deleteQuestionRecord: (id) => set((st) => {
        const questionRecords = (st.questionRecords ?? []).filter((record) => record.id !== id);
        return {
          questionRecords,
          deletedQuestionRecordIds: withTombstones(st.deletedQuestionRecordIds, id),
          subjects: syncSessionReviewProgress(st.subjects, st.sessions, st.settings.reviewIntervals, questionRecords),
        };
      }),

      addSubject: (name) => {
        const id = uid();
        set((st) => ({
          subjects: [...st.subjects, { id, name, importance: 3, difficulty: 3, mastery: 0, topics: [] }],
        }));
        return id;
      },
      updateSubject: (id, patch) =>
        set((st) => ({ subjects: st.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)) })),
      deleteSubject: (id) =>
        set((st) => ({
          subjects: st.subjects.filter((s) => s.id !== id),
          plan: st.plan ? { ...st.plan, blocks: st.plan.blocks.filter((b) => b.subjectId !== id) } : null,
          deletedContentIds: withTombstones(st.deletedContentIds, id),
        })),
      addTopic: (sid, name) =>
        set((st) => ({
          subjects: st.subjects.map((s) => (s.id === sid ? { ...s, topics: [...s.topics, newTopic(name)] } : s)),
        })),
      updateTopic: (sid, tid, patch) =>
        set((st) => ({ subjects: mapTopic(st.subjects, sid, tid, (t) => ({ ...t, ...patch })) })),
      deleteTopic: (sid, tid) =>
        set((st) => {
          const topic = st.subjects.find((subject) => subject.id === sid)?.topics.find((item) => item.id === tid);
          return {
            subjects: st.subjects.map((s) => (s.id === sid ? { ...s, topics: s.topics.filter((t) => t.id !== tid) } : s)),
            deletedContentIds: withTombstones(
              st.deletedContentIds,
              tid,
              topic?.catalogId,
              topic ? catalogTopicId(sid, topic.name) : undefined,
            ),
          };
        }),
      addSubtopic: (sid, tid, name) =>
        set((st) => ({
          subjects: mapTopic(st.subjects, sid, tid, (t) => ({
            ...t,
            subtopics: [...t.subtopics, { id: uid(), name, done: false }],
          })),
        })),
      toggleSubtopic: (sid, tid, subId) =>
        set((st) => {
          const doneUpdatedAt = new Date().toISOString();
          return {
          subjects: mapTopic(st.subjects, sid, tid, (t) => ({
            ...t,
            subtopics: t.subtopics.map((x) => (x.id === subId ? { ...x, done: !x.done, doneUpdatedAt } : x)),
          })),
          };
        }),
      deleteSubtopic: (sid, tid, subId) =>
        set((st) => {
          const subtopic = st.subjects.find((subject) => subject.id === sid)?.topics.find((item) => item.id === tid)?.subtopics.find((item) => item.id === subId);
          return {
            subjects: mapTopic(st.subjects, sid, tid, (t) => ({
              ...t,
              subtopics: t.subtopics.filter((x) => x.id !== subId),
            })),
            deletedContentIds: withTombstones(st.deletedContentIds, subId, subtopic?.catalogId),
          };
        }),
      markTopicLearned: (sid, tid) =>
        set((st) => {
          const now = new Date();
          return { subjects: mapTopic(st.subjects, sid, tid, (t) => t.reviewProgress
            ? recordManualStudy(t, st.settings.reviewIntervals, now, `manual-study:${uid()}`)
            : markLearned(t, st.settings.reviewIntervals, now)) };
        }),
      reviewTopic: (sid, tid, accuracy) =>
        set((st) => {
          const now = new Date();
          return { subjects: mapTopic(st.subjects, sid, tid, (t) => recordManualReview(t, accuracy, st.settings.reviewIntervals, now, `manual-review:${uid()}`)) };
        }),
      reviewSubtopic: (sid, tid, subId, accuracy) => set((st) => {
        const now = new Date();
        return { subjects: mapTopic(st.subjects, sid, tid, (topic) => ({
          ...topic,
          subtopics: topic.subtopics.map((subtopic) => subtopic.id === subId
            ? recordManualSubtopicReview(subtopic, accuracy, st.settings.reviewIntervals, now, `manual-review:${uid()}`)
            : subtopic),
        })) };
      }),
      redistribute: (sid) =>
        set((st) => ({
          subjects: st.subjects.map((s) => (s.id === sid ? redistributeReviews(s, new Date()) : s)),
        })),

      addDose: (takenAt, note = "") =>
        set((st) => {
          const d: Dose = { id: uid(), takenAt: takenAt.toISOString(), note };
          return { doses: [...st.doses, d].slice(-500) };
        }),
      deleteDose: (id) => set((st) => ({ doses: st.doses.filter((d) => d.id !== id) })),
      setMed: (patch) => set((st) => ({ med: { ...st.med, ...patch } })),

      setPlan: (plan) => set({ plan }),
      toggleBlock: (id) =>
        set((st) =>
          st.plan
            ? { plan: { ...st.plan, blocks: st.plan.blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b)) } }
            : {},
        ),
      setSettings: (patch) => set((st) => ({ settings: { ...st.settings, ...patch } })),
      setAdjustments: (adj) => set((st) => ({ settings: { ...st.settings, adjustments: adj } })),

      planStudy: (p) => set({ pendingStudy: p }),
      prepare: (a) =>
        set({
          active: {
            ...a,
            preparedAt: new Date().toISOString(),
            startedAt: null,
            pausedAt: null,
            pausedMs: 0,
            interruptions: 0,
          },
          pendingStudy: null,
        }),
      begin: () => set((st) => {
        if (!st.active || st.active.startedAt) return {};
        const startedAt = new Date().toISOString();
        return { active: { ...st.active, startedAt, mode: "estudo", periods: [{ mode: "estudo", startedAt, endedAt: null }] } };
      }),
      pause: () => set((st) => st.active ? { active: changeStudyMode(st.active, "descanso", new Date()) } : {}),
      resume: () => set((st) => {
        if (!st.active) return {};
        const a = st.active;
        const now = new Date();
        if (a.endedAt) return { active: { ...a, endedAt: null, pausedAt: null, mode: "estudo", periods: [...(a.periods ?? []), { mode: "estudo", startedAt: now.toISOString(), endedAt: null }] } };
        return { active: changeStudyMode(a, "estudo", now) };
      }),
      interrupt: () => set((st) => st.active ? { active: changeStudyMode(st.active, "interrupcao", new Date()) } : {}),
      finishActive: () => set((st) => st.active ? { active: finishStudy(st.active, new Date()) } : {}),
      cancelActive: () => set({ active: null }),

      markNotified: (key) =>
        set((st) => {
          const cutoff = Date.now() - 3 * 86_400_000;
          const next: Record<string, number> = {};
          for (const [k, v] of Object.entries(st.notified)) if (v > cutoff) next[k] = v;
          next[key] = Date.now();
          return { notified: next };
        }),
      importData: (d) =>
        set(() => {
          const normalized = upgradeAccountCatalog(d);
          const deletedQuestionRecordIds = d.deletedQuestionRecordIds ?? [];
          const questionRecords = (d.questionRecords ?? []).filter((record) => !deletedQuestionRecordIds.includes(record.id));
          return {
            ...normalized,
            version: 1,
            med: { ...createDefaultMed(), ...d.med },
            settings: { ...createDefaultSettings(), ...d.settings },
            questionRecords,
            deletedQuestionRecordIds,
            subjects: syncSessionReviewProgress(normalized.subjects, normalized.sessions, normalized.settings.reviewIntervals, questionRecords),
            active: null,
          };
        }),
      resetAll: () => set({ ...initialData(), active: null, pendingStudy: null, notified: {} }),
    }),
    {
      name: "focusstudy-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        version: s.version,
        subjects: s.subjects,
        sessions: s.sessions,
        questionRecords: s.questionRecords ?? [],
        doses: s.doses,
        med: s.med,
        plan: s.plan,
        settings: s.settings,
        active: s.active,
        notified: s.notified,
        deletedContentIds: s.deletedContentIds,
        deletedSessionIds: s.deletedSessionIds,
        deletedQuestionRecordIds: s.deletedQuestionRecordIds,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        const deletedContentIds = p.deletedContentIds ?? [];
        const deletedQuestionRecordIds = p.deletedQuestionRecordIds ?? [];
        const deletedQuestionRecordSet = new Set(deletedQuestionRecordIds);
        return {
          ...current,
          ...p,
          subjects: expandReferenceSubjects(p.subjects ?? current.subjects, deletedContentIds),
          deletedContentIds,
          deletedSessionIds: p.deletedSessionIds ?? [],
          deletedQuestionRecordIds,
          questionRecords: (p.questionRecords ?? []).filter((record) => !deletedQuestionRecordSet.has(record.id)),
          settings: { ...current.settings, ...(p.settings ?? {}) },
          med: { ...current.med, ...(p.med ?? {}) },
        };
      },
    },
  ),
);

export function exportData(s: AppState): AppData {
  return {
    version: 1,
    subjects: s.subjects,
    sessions: s.sessions,
    questionRecords: s.questionRecords ?? [],
    doses: s.doses,
    med: s.med,
    plan: s.plan,
    settings: s.settings,
    deletedContentIds: s.deletedContentIds ?? [],
    deletedSessionIds: s.deletedSessionIds ?? [],
    deletedQuestionRecordIds: s.deletedQuestionRecordIds ?? [],
  };
}

/** Live clock that re-renders every `ms`. */
export { useNow } from "./use-now";
