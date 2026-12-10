import { describe, expect, it } from "vitest";
import { parseBackup, buildBackup } from "@/lib/backup";
import { freshAccountData, mergeInitialData, upgradeAccountCatalog } from "@/lib/account-data";
import { createSeedSubjects } from "@/lib/seed";
import { expandReferenceSubjects, PRF_CONTENTS } from "@/lib/prf-catalog";
import { useApp } from "@/lib/store";
import type { AppData, Session, Subject, Topic } from "@/lib/types";

function normalized(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
}

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: "session-1",
    startedAt: "2026-12-01T10:00:00.000Z",
    subjectId: "portugues",
    topicId: null,
    kind: "teoria",
    startDelayMin: 0,
    studiedMin: 50,
    interruptions: 0,
    questions: 0,
    correct: 0,
    sleep: 6,
    anxiety: 3,
    fatigue: 4,
    diary: { easeStart: 5, attention: 5, distractions: 0, source: "nenhuma", comprehension: 5, recall: 5, finishDifficulty: 5, energy: 5, focusQuality: 5 },
    notes: "",
    ...overrides,
  };
}

function customTopic(id: string, name: string): Topic {
  return { id, name, subtopics: [], learnedAt: null, stage: 0, ease: 1, lastReview: null, nextReview: null, flagged: false, reviews: [] };
}

function legacyData(data: AppData): AppData {
  const legacy = JSON.parse(JSON.stringify(data)) as AppData;
  delete legacy.deletedContentIds;
  for (const subject of legacy.subjects) {
    for (const topic of subject.topics) {
      delete topic.catalogId;
      for (const subtopic of topic.subtopics) {
        delete subtopic.catalogId;
        delete subtopic.doneUpdatedAt;
      }
    }
  }
  return legacy;
}

describe("catálogo hierárquico de conteúdos", () => {
  it("mantém IDs determinísticos e únicos, inclusive ao expandir novamente o catálogo", () => {
    const first = createSeedSubjects();
    const second = expandReferenceSubjects(createSeedSubjects());
    const ids = (subjects: ReturnType<typeof createSeedSubjects>) => subjects.map((subject) => ({
      id: subject.id,
      topics: subject.topics.map((topic) => ({ id: topic.id, subtopics: topic.subtopics.map((subtopic) => subtopic.id) })),
    }));

    expect(ids(first)).toEqual(ids(second));
    for (const subject of first) {
      expect(new Set(subject.topics.map((topic) => topic.id)).size).toBe(subject.topics.length);
      for (const topic of subject.topics) expect(new Set(topic.subtopics.map((subtopic) => subtopic.id)).size).toBe(topic.subtopics.length);
    }
    expect(first.find((subject) => subject.id === "portugues")?.topics[0]?.id).toBe("portugues-t1");
    expect(first.find((subject) => subject.id === "portugues")?.topics.find((topic) => topic.name === "Interpretação de texto")?.subtopics[0]?.id).toBe("portugues-t1-s1");
    expect(first.find((subject) => subject.id === "portugues")?.topics.find((topic) => topic.name === "Coesão e coerência")?.id).toBe("portugues-ref-t8");
    expect(first.find((subject) => subject.id === "portugues")?.topics.find((topic) => topic.name === "Fonética, fonologia e ortoépia")?.id).toBe("portugues-ref-fonetica-fonologia-e-ortoepia");
  });

  it("não adiciona tópicos nem subtópicos duplicados ao expandir o catálogo", () => {
    const subjects = createSeedSubjects();
    for (const subject of subjects) {
      expect(new Set(subject.topics.map((topic) => normalized(topic.name))).size).toBe(subject.topics.length);
      for (const topic of subject.topics) {
        expect(new Set(topic.subtopics.map((subtopic) => normalized(subtopic.name))).size).toBe(topic.subtopics.length);
      }
    }
    expect(expandReferenceSubjects(subjects)).toEqual(subjects);
  });

  it("mantém conteúdos catalogados para todas as disciplinas iniciais", () => {
    const subjects = createSeedSubjects();
    expect(subjects.map((subject) => subject.id).sort()).toEqual(Object.keys(PRF_CONTENTS).sort());
    for (const subject of subjects) {
      for (const topicName of Object.keys(PRF_CONTENTS[subject.id] ?? {})) {
        expect(subject.topics.some((topic) => normalized(topic.name) === normalized(topicName))).toBe(true);
      }
    }
  });

  it("mantém IDs de tópicos e subtópicos novos após reordenar as entradas do catálogo", () => {
    const subject: Subject = { id: "portugues", name: "Língua Portuguesa", importance: 5, difficulty: 3, mastery: 3, topics: [] };
    const portuguese = PRF_CONTENTS["portugues"]!;
    const reordered = Object.fromEntries(Object.entries(portuguese).reverse());
    const normal = expandReferenceSubjects([subject]);
    const reversed = expandReferenceSubjects([subject], [], { portugues: reordered });
    const shape = (result: Subject[]) => result[0]!.topics
      .map((topic) => [topic.name, topic.id, ...topic.subtopics.flatMap((subtopic) => [subtopic.name, subtopic.id])])
      .sort(([a], [b]) => String(a).localeCompare(String(b)));

    expect(shape(normal)).toEqual(shape(reversed));
  });
});

describe("compatibilidade e mesclagem de dados de conteúdo", () => {
  it("aceita backups antigos sem subtopicId ou subtopicName", () => {
    const data = legacyData(freshAccountData());
    data.sessions = [session()];
    data.plan = {
      generatedAt: "2026-12-01T10:00:00.000Z",
      startDate: "2026-12-01",
      blocks: [{ id: "block-1", date: "2026-12-01", order: 0, subjectId: "portugues", topicId: null, minutes: 50, kind: "teoria", done: false }],
    };

    const result = parseBackup(JSON.stringify(buildBackup(data)));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessions[0]?.subtopicId).toBeUndefined();
    expect(result.data.plan?.blocks[0]?.subtopicId).toBeUndefined();
  });

  it("preserva os novos campos opcionais de sessão e bloco no backup", () => {
    const data = freshAccountData();
    data.deletedContentIds = ["deleted-content"];
    data.sessions = [session({ subtopicId: "portugues-gramatica-substantivo", subtopicName: "Substantivo" })];
    data.plan = {
      generatedAt: "2026-12-01T10:00:00.000Z",
      startDate: "2026-12-01",
      blocks: [{ id: "block-1", date: "2026-12-01", order: 0, subjectId: "portugues", topicId: "portugues-t1", subtopicId: "portugues-substantivo", subtopicName: "Substantivo", minutes: 50, kind: "teoria", done: false }],
    };

    const result = parseBackup(JSON.stringify(buildBackup(data)));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sessions[0]?.subtopicName).toBe("Substantivo");
    expect(result.data.plan?.blocks[0]?.subtopicId).toBe("portugues-substantivo");
    expect(result.data.deletedContentIds).toEqual(["deleted-content"]);
  });

  it("atualiza dados antigos importados e preserva progresso e conteúdos personalizados", () => {
    const old = legacyData(freshAccountData());
    const portuguese = old.subjects.find((subject) => subject.id === "portugues")!;
    const knownTopic = portuguese.topics.find((topic) => topic.id === "portugues-t1")!;
    const preservedSubtopic = knownTopic.subtopics[0]!;
    preservedSubtopic.done = true;
    knownTopic.stage = 2;
    const custom = customTopic("custom-topic", "Conteúdo personalizado");
    custom.subtopics.push({ id: "custom-subtopic", name: "Subtópico próprio", done: true });
    portuguese.topics.push(custom);
    portuguese.topics = portuguese.topics.filter((topic) => topic.name !== "Fonética, fonologia e ortoépia");

    const upgraded = upgradeAccountCatalog(old);
    const upgradedPortuguese = upgraded.subjects.find((subject) => subject.id === "portugues")!;
    const upgradedTopic = upgradedPortuguese.topics.find((topic) => topic.id === knownTopic.id)!;

    expect(upgradedPortuguese.topics.some((topic) => topic.name === "Fonética, fonologia e ortoépia")).toBe(true);
    expect(upgradedTopic.id).toBe(knownTopic.id);
    expect(upgradedTopic.stage).toBe(2);
    expect(upgradedTopic.subtopics.find((subtopic) => subtopic.name === preservedSubtopic.name)).toMatchObject({ id: preservedSubtopic.id, done: true });
    expect(upgradedPortuguese.topics.find((topic) => topic.id === "custom-topic")?.subtopics[0]).toMatchObject({ id: "custom-subtopic", done: true });
  });

  it("migra estado antigo pela hidratação persistida do Zustand", async () => {
    const old = legacyData(freshAccountData());
    const portuguese = old.subjects.find((subject) => subject.id === "portugues")!;
    portuguese.topics = portuguese.topics.filter((topic) => topic.name !== "Fonética, fonologia e ortoépia");
    const storageKey = "focusstudy-v1";
    const previousStorage = localStorage.getItem(storageKey);
    const previousState = useApp.getState();

    try {
      localStorage.setItem(storageKey, JSON.stringify({ state: old, version: 1 }));
      await useApp.persist.rehydrate();
      expect(useApp.getState().subjects.find((subject) => subject.id === "portugues")?.topics.some((topic) => topic.name === "Fonética, fonologia e ortoépia")).toBe(true);
    } finally {
      useApp.setState(previousState, true);
      if (previousStorage === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, previousStorage);
    }
  });

  it("une subtópicos remotos e locais, conserva marcações e conteúdo personalizado", () => {
    const remote = freshAccountData();
    const local = freshAccountData();
    const remoteSubject = remote.subjects.find((subject) => subject.id === "portugues")!;
    const localSubject = local.subjects.find((subject) => subject.id === "portugues")!;
    const remoteTopic = remoteSubject.topics.find((topic) => topic.id === "portugues-t1")!;
    const localTopic = localSubject.topics.find((topic) => topic.id === "portugues-t1")!;
    const sharedId = remoteTopic.subtopics[0]!.id;

    remoteTopic.subtopics[0] = { ...remoteTopic.subtopics[0]!, name: "Nome remoto", done: true, doneUpdatedAt: "2026-12-02T10:00:00.000Z" };
    remoteTopic.subtopics.push({ id: "remote-custom-sub", name: "Subtópico remoto", done: true });
    remoteTopic.learnedAt = "2026-11-01T10:00:00.000Z";
    remoteTopic.lastReview = "2026-12-02T10:00:00.000Z";
    remoteTopic.stage = 2;
    remoteTopic.reviews = [{ date: remoteTopic.lastReview, accuracy: 80 }];
    remote.sessions = [session({ id: "shared-session" })];

    localTopic.subtopics[0] = { ...localTopic.subtopics[0]!, name: "Nome personalizado", done: false, doneUpdatedAt: "2026-12-03T10:00:00.000Z" };
    localTopic.subtopics.push({ id: "local-custom-sub", name: "Subtópico personalizado", done: false });
    localTopic.learnedAt = "2026-11-01T10:00:00.000Z";
    localTopic.lastReview = "2026-12-03T10:00:00.000Z";
    localTopic.stage = 3;
    localTopic.reviews = [{ date: localTopic.lastReview, accuracy: 90 }];
    localTopic.name = "Tópico renomeado localmente";
    localSubject.topics.push(customTopic("local-custom-topic", "Tópico personalizado"));
    local.sessions = [session({ id: "shared-session", subtopicId: "local-subtopic", subtopicName: "Subtópico local" })];

    const merged = mergeInitialData(remote, local);
    const resultSubject = merged.subjects.find((subject) => subject.id === "portugues")!;
    const resultTopic = resultSubject.topics.find((topic) => topic.id === "portugues-t1")!;
    const subtopicsById = new Map(resultTopic.subtopics.map((subtopic) => [subtopic.id, subtopic]));

    expect(resultTopic.name).toBe("Tópico renomeado localmente");
    expect(resultTopic.stage).toBe(3);
    expect(resultTopic.reviews).toHaveLength(2);
    expect(subtopicsById.get(sharedId)).toMatchObject({ name: "Nome personalizado", done: false, doneUpdatedAt: "2026-12-03T10:00:00.000Z" });
    expect(subtopicsById.has("remote-custom-sub")).toBe(true);
    expect(subtopicsById.has("local-custom-sub")).toBe(true);
    expect(resultSubject.topics.some((topic) => topic.id === "local-custom-topic")).toBe(true);
    expect(merged.sessions[0]).toMatchObject({ subtopicId: "local-subtopic", subtopicName: "Subtópico local" });
  });

  it("não inventa data e mantém o estado remoto quando registros antigos divergem sem timestamp", () => {
    const remote = freshAccountData();
    const local = freshAccountData();
    const remoteSubtopic = remote.subjects.find((subject) => subject.id === "portugues")!.topics[0]!.subtopics[0]!;
    const localSubtopic = local.subjects.find((subject) => subject.id === "portugues")!.topics[0]!.subtopics[0]!;
    remoteSubtopic.done = false;
    localSubtopic.done = true;
    delete remoteSubtopic.doneUpdatedAt;
    delete localSubtopic.doneUpdatedAt;

    const merged = mergeInitialData(remote, local);
    const result = merged.subjects.find((subject) => subject.id === "portugues")!.topics[0]!.subtopics[0]!;
    expect(result.done).toBe(false);
    expect(result.doneUpdatedAt).toBeUndefined();
  });

  it("mantém exclusões de tópicos e subtópicos durante mesclagem e atualização do catálogo", () => {
    const remote = freshAccountData();
    const local = freshAccountData();
    const remotePortuguese = remote.subjects.find((subject) => subject.id === "portugues")!;
    const localPortuguese = local.subjects.find((subject) => subject.id === "portugues")!;
    const removedTopic = localPortuguese.topics.find((topic) => topic.name === "Fonética, fonologia e ortoépia")!;
    const removedSubtopic = localPortuguese.topics.find((topic) => topic.id === "portugues-t1")!.subtopics[0]!;
    local.deletedContentIds = [removedTopic.id, removedTopic.catalogId!, removedSubtopic.id, removedSubtopic.catalogId!];
    localPortuguese.topics = localPortuguese.topics
      .filter((topic) => topic.id !== removedTopic.id)
      .map((topic) => topic.id === "portugues-t1" ? { ...topic, subtopics: topic.subtopics.filter((subtopic) => subtopic.id !== removedSubtopic.id) } : topic);

    const merged = mergeInitialData(remote, local);
    const finalData = upgradeAccountCatalog(merged);
    const finalPortuguese = finalData.subjects.find((subject) => subject.id === "portugues")!;

    expect(finalPortuguese.topics.some((topic) => topic.catalogId === removedTopic.catalogId)).toBe(false);
    expect(finalPortuguese.topics.find((topic) => topic.id === "portugues-t1")?.subtopics.some((subtopic) => subtopic.catalogId === removedSubtopic.catalogId)).toBe(false);
  });

  it("não converte progresso de tópico em progresso dos subtópicos", () => {
    const remote = freshAccountData();
    const local = freshAccountData();
    const topic = local.subjects.find((subject) => subject.id === "portugues")!.topics.find((item) => item.id === "portugues-t1")!;
    topic.stage = 4;
    topic.learnedAt = "2026-11-01T10:00:00.000Z";
    const merged = mergeInitialData(remote, local);
    const result = merged.subjects.find((subject) => subject.id === "portugues")!.topics.find((item) => item.id === "portugues-t1")!;

    expect(result.stage).toBe(4);
    expect(result.subtopics.every((subtopic) => !subtopic.done)).toBe(true);
  });
});
