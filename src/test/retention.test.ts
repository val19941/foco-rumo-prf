import { describe, expect, it } from "vitest";
import { freshAccountData } from "@/lib/account-data";
import { DAY_MS } from "@/lib/dates";
import { aggregateCurrentRetention, buildRetentionSeries, estimateContentRetention, listRetentionTargets } from "@/lib/retention";
import { reviewItems, syncSessionReviewProgress } from "@/lib/review";
import type { Session, StudyContentRef } from "@/lib/types";

const start = new Date("2026-12-01T09:00:00.000Z");
const intervals = [1, 7, 15, 30];

function fixture() {
  const data = freshAccountData();
  const subject = data.subjects.find((item) => item.id === "portugues")!;
  const topic = subject.topics.find((item) => item.subtopics.length > 1)!;
  const refs = topic.subtopics.slice(0, 2).map<StudyContentRef>((subtopic) => ({
    subjectId: subject.id, subjectName: subject.name, topicId: topic.id, topicName: topic.name,
    subtopicId: subtopic.id, subtopicName: subtopic.name,
  }));
  return { data, subject, topic, refs };
}

function session(id: string, refs: StudyContentRef[], overrides: Partial<Session> = {}): Session {
  const ref = refs[0];
  return {
    id, startedAt: start.toISOString(), subjectId: ref?.subjectId ?? null, topicId: ref?.topicId ?? null,
    kind: "teoria", startDelayMin: 0, studiedMin: 40, interruptions: 0, questions: 0, correct: 0,
    sleep: 6, anxiety: 3, fatigue: 3,
    diary: { easeStart: 5, attention: 5, distractions: 0, source: "nenhuma", comprehension: 5, recall: 8, finishDifficulty: 5, energy: 5, focusQuality: 5 },
    notes: "", contents: refs, ...overrides,
  };
}

function targetsWithSessions(refs: StudyContentRef[], sessions: Session[]) {
  const { data } = fixture();
  return listRetentionTargets(syncSessionReviewProgress(data.subjects, sessions, intervals)).filter((target) => refs.some((ref) => ref.subtopicId === target.subtopicId));
}

describe("curva estimada de retenção", () => {
  it("decai pela meia-vida R(t) = R0 × 2^(-t/h)", () => {
    const { refs } = fixture();
    const target = targetsWithSessions([refs[0]!], [session("study", [refs[0]!])])[0]!;
    const model = estimateContentRetention(target, new Date(start.getTime() + DAY_MS), intervals)!;
    expect(model.current).toBeCloseTo(0.45, 3);
    expect(model.halfLifeDays).toBe(1);
  });

  it("usa desempenho para ajustar R0 sem fixar 100% após revisão", () => {
    const { refs } = fixture();
    const study = session("study", [refs[0]!]);
    const good = session("good-review", [refs[0]!], { kind: "revisao", startedAt: new Date(start.getTime() + DAY_MS).toISOString(), questions: 10, correct: 9 });
    const poor = session("poor-review", [refs[0]!], { id: "poor-review", kind: "revisao", startedAt: new Date(start.getTime() + DAY_MS).toISOString(), questions: 10, correct: 2 });
    const goodModel = estimateContentRetention(targetsWithSessions([refs[0]!], [study, good])[0]!, new Date(good.startedAt), intervals)!;
    const poorModel = estimateContentRetention(targetsWithSessions([refs[0]!], [study, poor])[0]!, new Date(poor.startedAt), intervals)!;
    expect(goodModel.current).toBeGreaterThan(poorModel.current);
    expect(goodModel.current).toBeLessThan(1);
    expect(poorModel.current).toBeGreaterThanOrEqual(0);
  });

  it("mantém estimativas independentes por subtópico", () => {
    const { refs } = fixture();
    const first = session("first", [refs[0]!]);
    const second = session("second", [refs[1]!], { startedAt: new Date(start.getTime() + 3 * DAY_MS).toISOString() });
    const targets = targetsWithSessions(refs, [first, second]);
    const now = new Date(start.getTime() + 4 * DAY_MS);
    const values = targets.map((target) => estimateContentRetention(target, now, intervals)!.current);
    expect(targets).toHaveLength(2);
    expect(values[0]).not.toBe(values[1]);
  });

  it("não estima conteúdos sem evento real de estudo ou revisão", () => {
    const { data, subject, topic } = fixture();
    const targets = listRetentionTargets(data.subjects);
    expect(targets.some((target) => target.subjectId === subject.id && target.topicId === topic.id)).toBe(false);
    const item = { key: "empty", subjectId: subject.id, subjectName: subject.name, topicId: topic.id, topicName: topic.name, subtopicId: null, subtopicName: null, progress: { learnedAt: null, stage: 0, ease: 1, lastReview: null, nextReview: null, flagged: false, reviews: [] } };
    expect(estimateContentRetention(item, start, intervals)).toBeNull();
  });

  it("projeta revisões futuras apenas na curva com revisões", () => {
    const { refs } = fixture();
    const target = targetsWithSessions([refs[0]!], [session("study", [refs[0]!])])[0]!;
    const now = new Date(start.getTime() + DAY_MS / 2);
    const future = new Date(start.getTime() + 2 * DAY_MS);
    const model = estimateContentRetention(target, now, intervals)!;
    expect(model.withReviewsAt(future)!).toBeGreaterThan(model.valueAt(future)!);
    expect(model.markers.some((marker) => marker.kind === "projecao")).toBe(true);
  });

  it("agrega por subtópicos sem contar o estado do tópico pai duas vezes", () => {
    const { data, subject, topic, refs } = fixture();
    const state = syncSessionReviewProgress(data.subjects, [
      session("first", [refs[0]!]),
      session("second", [refs[1]!], { startedAt: new Date(start.getTime() + 2 * DAY_MS).toISOString() }),
    ], intervals);
    const targets = listRetentionTargets(state).filter((target) => target.subjectId === subject.id && target.topicId === topic.id);
    const now = new Date(start.getTime() + 3 * DAY_MS);
    const leaves = targets.filter((target) => target.subtopicId !== null);
    const expected = leaves.reduce((sum, target) => sum + estimateContentRetention(target, now, intervals)!.current, 0) / leaves.length;
    expect(aggregateCurrentRetention(targets, now, intervals)).toBeCloseTo(expected, 8);
  });

  it("preserva uma revisão legítima do tópico pai ao iniciar o rastreamento dos filhos", () => {
    const { data, subject, topic, refs } = fixture();
    const due = new Date(start.getTime() - DAY_MS).toISOString();
    const withLegacyParent = data.subjects.map((item) => item.id !== subject.id ? item : ({
      ...item,
      topics: item.topics.map((entry) => entry.id !== topic.id ? entry : ({ ...entry, learnedAt: due, nextReview: due, lastReview: due })),
    }));
    const updated = syncSessionReviewProgress(withLegacyParent, [session("leaf-study", [refs[0]!])], intervals);
    const items = reviewItems(updated, start);
    expect(items.some((item) => item.subject.id === subject.id && item.topic.id === topic.id && item.subtopic === null)).toBe(true);
    expect(items.some((item) => item.subtopic?.id === refs[0]!.subtopicId)).toBe(true);
  });

  it("permanece entre 0% e 100% mesmo após períodos longos", () => {
    const { refs } = fixture();
    const target = targetsWithSessions([refs[0]!], [session("study", [refs[0]!])])[0]!;
    const model = estimateContentRetention(target, new Date(start.getTime() + 3650 * DAY_MS), intervals)!;
    expect(model.current).toBeGreaterThanOrEqual(0);
    expect(model.current).toBeLessThanOrEqual(1);
  });

  it("mantém curva para progresso legado com datas reais e não inventa histórico", () => {
    const { data, subject, topic } = fixture();
    const oldDate = start.toISOString();
    const subjects = data.subjects.map((item) => item.id !== subject.id ? item : ({ ...item, topics: item.topics.map((entry) => entry.id !== topic.id ? entry : ({ ...entry, learnedAt: oldDate, lastReview: oldDate, nextReview: oldDate, reviews: [{ date: oldDate, accuracy: 75 }] })) }));
    const target = listRetentionTargets(subjects).find((item) => item.subjectId === subject.id && item.topicId === topic.id && item.subtopicId === null)!;
    expect(estimateContentRetention(target, new Date(start.getTime() + DAY_MS), intervals)?.current).not.toBeNull();
    expect(listRetentionTargets(data.subjects).some((item) => item.topicId === topic.id)).toBe(false);
  });

  it("recalcula sem evento excluído e atualiza o marcador após edição", () => {
    const { data, refs } = fixture();
    const first = session("editable", [refs[0]!]);
    const original = listRetentionTargets(syncSessionReviewProgress(data.subjects, [first], intervals)).find((target) => target.subtopicId === refs[0]!.subtopicId)!;
    const editedSession = { ...first, contents: [refs[1]!] };
    const edited = listRetentionTargets(syncSessionReviewProgress(data.subjects, [editedSession], intervals));
    expect(estimateContentRetention(original, start, intervals)).not.toBeNull();
    expect(edited.some((target) => target.subtopicId === refs[0]!.subtopicId)).toBe(false);
    expect(edited.some((target) => target.subtopicId === refs[1]!.subtopicId)).toBe(true);
    expect(buildRetentionSeries(edited, start, intervals).some((point) => point.studyEvent)).toBe(true);
  });
});
