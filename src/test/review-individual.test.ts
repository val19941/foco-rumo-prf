import { describe, expect, it } from "vitest";
import { mergeInitialData, freshAccountData } from "@/lib/account-data";
import { buildBackup, parseBackup } from "@/lib/backup";
import { reviewStateWithEvents, syncSessionReviewProgress } from "@/lib/review";
import { createDefaultSettings } from "@/lib/seed";
import { useApp } from "@/lib/store";
import type { Session, StudyContentRef } from "@/lib/types";

const day = 86_400_000;
const start = new Date("2026-12-01T09:00:00.000Z");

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

function session(refs: StudyContentRef[], overrides: Partial<Session> = {}): Session {
  const first = refs[0];
  return {
    id: "session-1", startedAt: start.toISOString(), subjectId: first?.subjectId ?? null,
    topicId: first?.topicId ?? null, kind: "teoria", startDelayMin: 0, studiedMin: 45,
    interruptions: 0, questions: 0, correct: 0, sleep: 6, anxiety: 3, fatigue: 3,
    diary: { easeStart: 5, attention: 5, distractions: 0, source: "nenhuma", comprehension: 5, recall: 8, finishDifficulty: 5, energy: 5, focusQuality: 5 },
    notes: "", contents: refs, ...overrides,
  };
}

function synced(subjects: ReturnType<typeof freshAccountData>["subjects"], sessions: Session[]) {
  return syncSessionReviewProgress(subjects, sessions, createDefaultSettings().reviewIntervals);
}

describe("revisão espaçada individual por subtópico", () => {
  it("agenda o subtópico estudado sem alterar done nem o progresso do tópico", () => {
    const { data, subject, topic, refs } = fixture();
    const updated = synced(data.subjects, [session([refs[0]!])]);
    const resultTopic = updated.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;
    const subtopic = resultTopic.subtopics.find((item) => item.id === refs[0]!.subtopicId)!;

    expect(subtopic.done).toBe(false);
    expect(reviewStateWithEvents(subtopic.reviewProgress!, [1, 7, 15, 30]).nextReview).toBe(new Date(start.getTime() + day).toISOString());
    expect(resultTopic.learnedAt).toBeNull();
  });

  it("agenda múltiplos subtópicos sem aplicar o resultado agregado de questões", () => {
    const { data, subject, topic, refs } = fixture();
    const multi = session(refs, { questions: 20, correct: 0 });
    const updated = synced(data.subjects, [multi]);
    const resultTopic = updated.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;
    const leaves = refs.map((ref) => resultTopic.subtopics.find((item) => item.id === ref.subtopicId)!);

    expect(leaves.every((item) => item.reviewProgress?.current?.nextReview)).toBe(true);
    expect(leaves.every((item) => item.reviewProgress?.events[0]?.questionCount === 0)).toBe(true);
    expect(leaves.every((item) => !item.reviewProgress?.current?.flagged)).toBe(true);
    expect(resultTopic.reviewProgress).toBeUndefined();
  });

  it("preserva o agendamento antigo por tópico e não inventa progresso nos filhos", () => {
    const { data, subject, topic } = fixture();
    const oldDate = "2025-06-01T09:00:00.000Z";
    const oldSubjects = data.subjects.map((item) => item.id !== subject.id ? item : ({ ...item, topics: item.topics.map((entry) => entry.id !== topic.id ? entry : ({ ...entry, learnedAt: oldDate, nextReview: oldDate, stage: 2 })) }));
    const legacy = session([], { startedAt: oldDate });
    const updated = synced(oldSubjects, [legacy]);
    const resultTopic = updated.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;

    expect(resultTopic.learnedAt).toBe(oldDate);
    expect(resultTopic.nextReview).toBe(oldDate);
    expect(resultTopic.subtopics.every((item) => item.reviewProgress === undefined)).toBe(true);
  });

  it("reconhece sessões antigas com um subtópico explícito sem depender de contents", () => {
    const { data, subject, topic, refs } = fixture();
    const legacyLeafSession = session([], { subtopicId: refs[0]!.subtopicId });
    const updated = synced(data.subjects, [legacyLeafSession]);
    const result = updated.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;
    expect(result.subtopics.find((item) => item.id === refs[0]!.subtopicId)?.reviewProgress?.current?.nextReview).not.toBeNull();
    expect(result.reviewProgress).toBeUndefined();
  });

  it("conclui uma revisão individual usando o desempenho daquela sessão", () => {
    const { data, subject, topic, refs } = fixture();
    const selected = refs[0]!;
    const study = session([selected]);
    const review = session([selected], { id: "session-review", kind: "revisao", startedAt: new Date(start.getTime() + day).toISOString(), endedAt: new Date(start.getTime() + day).toISOString(), questions: 10, correct: 9 });
    const updated = synced(data.subjects, [study, review]);
    const subtopic = updated.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!.subtopics.find((item) => item.id === selected.subtopicId)!;

    expect(subtopic.reviewProgress?.current?.stage).toBe(1);
    expect(subtopic.reviewProgress?.current?.reviews.at(-1)).toMatchObject({ id: `session:${review.id}:${subject.id}:${topic.id}:${selected.subtopicId}`, accuracy: 90 });
  });

  it("registra a avaliação individual da aba Revisões sem alterar done", () => {
    const { data, subject, topic, refs } = fixture();
    const previous = useApp.getState();
    try {
      useApp.setState({ subjects: data.subjects });
      useApp.getState().reviewSubtopic(subject.id, topic.id, refs[0]!.subtopicId!, 90);
      const result = useApp.getState().subjects.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!.subtopics.find((item) => item.id === refs[0]!.subtopicId)!;
      expect(result.done).toBe(false);
      expect(result.reviewProgress?.current?.stage).toBe(1);
      expect(result.reviewProgress?.events[0]?.id).toMatch(/^manual-review:/);
    } finally {
      useApp.setState(previous, true);
    }
  });

  it("mantém eventos únicos e IDs determinísticos após sincronizar a mesma sessão novamente", () => {
    const { data, subject, topic, refs } = fixture();
    const single = session([refs[0]!], { reviewTracked: true });
    const once = synced(data.subjects, [single]);
    const twice = synced(once, [single]);
    const subtopic = twice.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!.subtopics.find((item) => item.id === refs[0]!.subtopicId)!;

    expect(subtopic.reviewProgress?.events.map((event) => event.id)).toEqual([`session:${single.id}:${subject.id}:${topic.id}:${refs[0]!.subtopicId}`]);
  });

  it("recalcula eventos ao editar ou excluir uma sessão", () => {
    const { data, subject, topic, refs } = fixture();
    const original = session([refs[0]!], { reviewTracked: true });
    const afterAdd = synced(data.subjects, [original]);
    const previous = useApp.getState();
    try {
      useApp.setState({ subjects: afterAdd, sessions: [original], deletedSessionIds: [] });
      useApp.getState().updateSession(original.id, { contents: [refs[1]!] });
      const topicAfterEdit = useApp.getState().subjects.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;
      expect(topicAfterEdit.subtopics.find((item) => item.id === refs[0]!.subtopicId)!.reviewProgress?.current?.nextReview).toBeNull();
      expect(topicAfterEdit.subtopics.find((item) => item.id === refs[1]!.subtopicId)!.reviewProgress?.current?.nextReview).not.toBeNull();

      useApp.getState().deleteSession(original.id);
      const topicAfterDelete = useApp.getState().subjects.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!;
      expect(topicAfterDelete.subtopics.every((item) => item.reviewProgress?.current?.nextReview == null)).toBe(true);
      expect(useApp.getState().deletedSessionIds).toContain(original.id);
    } finally {
      useApp.setState(previous, true);
    }
  });

  it("aceita backups legados e preserva o novo progresso em backups atuais", () => {
    const { data, subject, topic, refs } = fixture();
    const current = { ...data, subjects: synced(data.subjects, [session([refs[0]!])]) };
    const parsedCurrent = parseBackup(JSON.stringify(buildBackup(current)));
    expect(parsedCurrent.ok).toBe(true);
    expect(parsedCurrent.ok && parsedCurrent.data.subjects.find((item) => item.id === subject.id)?.topics.find((item) => item.id === topic.id)?.subtopics[0]?.reviewProgress?.events).toHaveLength(1);

    const oldBackup = buildBackup(data);
    delete oldBackup.data.deletedSessionIds;
    const parsedOld = parseBackup(JSON.stringify(oldBackup));
    expect(parsedOld.ok).toBe(true);
  });

  it("mescla dispositivos por ID de sessão e respeita exclusões sincronizadas", () => {
    const { data, subject, topic, refs } = fixture();
    const tracked = session([refs[0]!], { reviewTracked: true });
    const local = { ...data, sessions: [tracked], subjects: synced(data.subjects, [tracked]) };
    const remote = { ...data, sessions: [tracked] };
    const merged = mergeInitialData(remote, local);
    const subtopic = merged.subjects.find((item) => item.id === subject.id)!.topics.find((item) => item.id === topic.id)!.subtopics.find((item) => item.id === refs[0]!.subtopicId)!;
    expect(merged.sessions).toHaveLength(1);
    expect(subtopic.reviewProgress?.events).toHaveLength(1);

    const deleted = mergeInitialData(remote, { ...data, deletedSessionIds: [tracked.id] });
    expect(deleted.sessions).toHaveLength(0);
    expect(deleted.deletedSessionIds).toContain(tracked.id);
  });
});
