import { beforeEach, describe, expect, it } from "vitest";
import { freshAccountData, mergeInitialData, mergeQuestionRecords } from "@/lib/account-data";
import { buildBackup, parseBackup } from "@/lib/backup";
import { listSelectableContents } from "@/lib/content-selection";
import { dampenedQuestionAccuracy, filterQuestionRecords, performanceContentMetrics, questionAccuracy, questionContentKey, questionPerformanceEvolution, questionPerformanceSummary, validateQuestionPerformance, type QuestionPerformanceDraft } from "@/lib/performance";
import { DEFAULT_INTERVALS, syncSessionReviewProgress } from "@/lib/review";
import { estimateContentRetention, listRetentionTargets } from "@/lib/retention";
import { exportData, useApp } from "@/lib/store";
import type { QuestionPerformanceRecord, StudyContentRef } from "@/lib/types";

const date = "2026-12-08";
let cachedRefs: StudyContentRef[] | undefined;

function refs(count = 2): StudyContentRef[] {
  if (!cachedRefs) {
    const subject = freshAccountData().subjects.find((item) => item.id === "portugues")!;
    const topic = subject.topics.find((item) => item.subtopics.length >= 2)!;
    cachedRefs = topic.subtopics.slice(0, 2).map((subtopic) => ({
      subjectId: subject.id, subjectName: subject.name, topicId: topic.id, topicName: topic.name,
      subtopicId: subtopic.id, subtopicName: subtopic.name,
    }));
  }
  return cachedRefs.slice(0, count);
}

function record(contents = refs(1), overrides: Partial<QuestionPerformanceDraft> = {}): QuestionPerformanceDraft {
  return { date, platform: "Plataforma A", total: 10, correct: 7, wrong: 2, unanswered: 1, contents, origin: "manual", ...overrides };
}

function savedRecord(contents = refs(1), overrides: Partial<QuestionPerformanceRecord> = {}): QuestionPerformanceRecord {
  return { ...record(contents), id: "result-1", createdAt: `${date}T12:00:00.000Z`, updatedAt: `${date}T12:00:00.000Z`, ...overrides };
}

describe("registros de prática e desempenho", () => {
  beforeEach(() => useApp.getState().resetAll());

  it("valida as quantidades e calcula aproveitamento sobre questões respondidas", () => {
    expect(validateQuestionPerformance(record())).toBeNull();
    expect(validateQuestionPerformance(record(refs(1), { total: 8 }))).toContain("devem somar");
    expect(validateQuestionPerformance(record(refs(1), { correct: -1 }))).toContain("inteiros não negativos");
    expect(validateQuestionPerformance(record(refs(1), { wrong: 1.5 }))).toContain("inteiros não negativos");
    expect(validateQuestionPerformance(record(refs(1), { platform: " " }))).toContain("plataforma");
    expect(validateQuestionPerformance(record([]))).toContain("Selecione");
    expect(questionAccuracy(savedRecord())).toBeCloseTo(77.777, 2);
    expect(questionAccuracy(savedRecord(refs(1), { correct: 0, wrong: 0, unanswered: 10, total: 10 }))).toBeNull();
  });

  it("agrega resultados por data, conta erros e não mistura questões de sessões", () => {
    const first = savedRecord(refs(1));
    const second = savedRecord(refs(1), { id: "result-2", date: "2026-12-09", total: 5, correct: 2, wrong: 3, unanswered: 0 });
    const summary = questionPerformanceSummary([first, second]);
    expect(summary).toMatchObject({ records: 2, total: 15, attempted: 14, correct: 9, wrong: 5, unanswered: 1 });
    expect(summary.accuracy).toBeCloseTo(9 / 14 * 100);
    expect(questionPerformanceEvolution([first, second])).toHaveLength(2);
    // Session counters are intentionally not an input to these manual-record aggregates.
    expect(questionPerformanceSummary([first]).total).toBe(10);
  });

  it("filtra plataforma, período e conteúdo sem atribuir resultados agregados a cada seleção", () => {
    const [one, two] = refs(2) as [StudyContentRef, StudyContentRef];
    const individual = savedRecord([one]);
    const aggregate = savedRecord([one, two], { id: "aggregate" });
    const key = questionContentKey(one);
    const idMap = new Map([[key, key], [questionContentKey(two), questionContentKey(two)]]);
    expect(filterQuestionRecords([individual, aggregate], { contentId: key }, idMap)).toEqual([individual]);
    expect(performanceContentMetrics([individual, aggregate], idMap)).toHaveLength(1);
    expect(filterQuestionRecords([individual], { platform: "Plataforma B" }, idMap)).toHaveLength(0);
  });

  it("amortece amostras pequenas rumo a 75%", () => {
    expect(dampenedQuestionAccuracy(100, 3)).toBe(80);
    expect(dampenedQuestionAccuracy(0, 3)).toBe(60);
    expect(dampenedQuestionAccuracy(100, 120)).toBeGreaterThan(95);
    expect(dampenedQuestionAccuracy(0, 120)).toBeLessThan(10);
  });

  it("integra um resultado individual à revisão e retenção somente no conteúdo selecionado", () => {
    const account = freshAccountData();
    const [selected, sibling] = refs(2) as [StudyContentRef, StudyContentRef];
    const result = savedRecord([selected], { total: 6, correct: 6, wrong: 0, unanswered: 0 });
    const subjects = syncSessionReviewProgress(account.subjects, [], DEFAULT_INTERVALS, [result]);
    const subject = subjects.find((item) => item.id === selected.subjectId)!;
    const topic = subject.topics.find((item) => item.id === selected.topicId)!;
    const selectedProgress = topic.subtopics.find((item) => item.id === selected.subtopicId)!.reviewProgress;
    expect(selectedProgress?.events).toHaveLength(1);
    expect(selectedProgress?.events[0]).toMatchObject({ source: "questions", kind: "desempenho", id: `questions:${result.id}:${selected.subjectId}:${selected.topicId}:${selected.subtopicId}` });
    expect(selectedProgress?.current?.nextReview).not.toBeNull();
    expect(topic.subtopics.find((item) => item.id === sibling.subtopicId)?.reviewProgress).toBeUndefined();
    const target = listRetentionTargets(subjects).find((item) => item.subtopicId === selected.subtopicId)!;
    const model = estimateContentRetention(target, new Date("2026-12-10T00:00:00Z"), DEFAULT_INTERVALS)!;
    expect(model.markers.some((marker) => marker.kind === "questoes")).toBe(true);
  });

  it("não espalha resultados agregados nem usa amostras menores que três para rever intervalos", () => {
    const account = freshAccountData();
    const [one, two] = refs(2) as [StudyContentRef, StudyContentRef];
    const aggregate = savedRecord([one, two]);
    const small = savedRecord([one], { id: "small", total: 2, correct: 2, wrong: 0, unanswered: 0 });
    const subjects = syncSessionReviewProgress(account.subjects, [], DEFAULT_INTERVALS, [aggregate, small]);
    const topic = subjects.find((item) => item.id === one.subjectId)!.topics.find((item) => item.id === one.topicId)!;
    expect(topic.subtopics.every((item) => !item.reviewProgress)).toBe(true);
  });

  it("edita e exclui resultados recalculando eventos e preservando o restante", () => {
    const account = freshAccountData();
    const selected = refs(1)[0]!;
    const original = savedRecord([selected], { total: 10, correct: 10, wrong: 0, unanswered: 0 });
    const originalSubjects = syncSessionReviewProgress(account.subjects, [], DEFAULT_INTERVALS, [original]);
    const edited = { ...original, correct: 0, wrong: 10, updatedAt: "2026-12-09T12:00:00.000Z" };
    const editedSubjects = syncSessionReviewProgress(originalSubjects, [], DEFAULT_INTERVALS, [edited]);
    const editedTopic = editedSubjects.find((item) => item.id === selected.subjectId)!.topics.find((item) => item.id === selected.topicId)!;
    const editedProgress = editedTopic.subtopics.find((item) => item.id === selected.subtopicId)!.reviewProgress!;
    expect(editedProgress.events).toHaveLength(1);
    expect(editedProgress.current?.flagged).toBe(true);
    const deletedSubjects = syncSessionReviewProgress(editedSubjects, [], DEFAULT_INTERVALS, []);
    const deletedTopic = deletedSubjects.find((item) => item.id === selected.subjectId)!.topics.find((item) => item.id === selected.topicId)!;
    expect(deletedTopic.subtopics.find((item) => item.id === selected.subtopicId)?.reviewProgress?.events).toEqual([]);
  });

  it("deduplica o evento derivado por ID estável ao sincronizar o mesmo registro repetido", () => {
    const account = freshAccountData();
    const result = savedRecord(refs(1));
    const subjects = syncSessionReviewProgress(account.subjects, [], DEFAULT_INTERVALS, [result, result]);
    const content = result.contents[0]!;
    const topic = subjects.find((item) => item.id === content.subjectId)!.topics.find((item) => item.id === content.topicId)!;
    expect(topic.subtopics.find((item) => item.id === content.subtopicId)?.reviewProgress?.events).toHaveLength(1);
  });

  it("cria, edita, exporta e exclui registros com tombstone sem alterar sessões ou minutos", () => {
    const ref = refs(1)[0]!;
    const id = useApp.getState().addQuestionRecord(record([ref]));
    expect(useApp.getState().questionRecords).toHaveLength(1);
    expect(exportData(useApp.getState()).questionRecords?.[0]?.id).toBe(id);
    useApp.getState().updateQuestionRecord(id, { platform: "Plataforma B" });
    expect(useApp.getState().questionRecords?.[0]?.platform).toBe("Plataforma B");
    expect(useApp.getState().sessions).toEqual([]);
    useApp.getState().deleteQuestionRecord(id);
    expect(useApp.getState().questionRecords).toEqual([]);
    expect(useApp.getState().deletedQuestionRecordIds).toContain(id);
    const state = useApp.getState();
    const topic = state.subjects.find((item) => item.id === ref.subjectId)!.topics.find((item) => item.id === ref.topicId)!;
    expect(topic.subtopics.find((item) => item.id === ref.subtopicId)?.reviewProgress?.events).toEqual([]);
  });

  it("não ressuscita um registro tombstonado ao importar ou mesclar dados", () => {
    const deleted = savedRecord(refs(1));
    const data = { ...freshAccountData(), questionRecords: [deleted], deletedQuestionRecordIds: [deleted.id] };
    useApp.getState().importData(data);
    expect(useApp.getState().questionRecords).toEqual([]);
    expect(mergeInitialData(data, freshAccountData()).questionRecords).toEqual([]);
  });

  it("mescla entre dispositivos deterministicamente e faz tombstone vencer", () => {
    const first = savedRecord(refs(1), { correct: 5, wrong: 5, unanswered: 0 });
    const second = { ...first, correct: 8, wrong: 2, updatedAt: "2026-12-09T12:00:00.000Z" };
    expect(mergeQuestionRecords([first], [second])).toEqual(mergeQuestionRecords([second], [first]));
    expect(mergeQuestionRecords([first], [], new Set([first.id]))).toEqual([]);
    const remote = { ...freshAccountData(), questionRecords: [first] };
    const local = { ...freshAccountData(), questionRecords: [second] };
    expect(mergeInitialData(remote, local).questionRecords?.[0]?.correct).toBe(8);
  });

  it("aceita backups antigos sem registros e valida os registros novos", () => {
    const oldData = freshAccountData();
    delete oldData.questionRecords;
    delete oldData.deletedQuestionRecordIds;
    expect(parseBackup(JSON.stringify(buildBackup(oldData))).ok).toBe(true);
    const current = freshAccountData();
    const newData = { ...current, questionRecords: [savedRecord()] };
    expect(parseBackup(JSON.stringify(buildBackup(newData))).ok).toBe(true);
    expect(parseBackup(JSON.stringify(buildBackup({ ...newData, questionRecords: [{ ...savedRecord(), total: 9 }] }))).ok).toBe(false);
  });
});
