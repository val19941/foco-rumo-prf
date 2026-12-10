import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContentSelectionTree, StudyContentPicker } from "@/components/app/ContentSelectionTree";
import { freshAccountData, mergeInitialData, needsInitialMerge } from "@/lib/account-data";
import { buildBackup, parseBackup } from "@/lib/backup";
import { assignSelectedContent, contentIdsForTarget, effectiveContentSelection, listSelectableContents, planBlockContentSelectionIds, selectionState, setPlanBlockContents, setSelectionBranch, studyContentRefs } from "@/lib/content-selection";
import { generateWeekPlan, subjectStats } from "@/lib/planner";
import { useApp } from "@/lib/store";
import type { PlanBlock, Session } from "@/lib/types";

const start = new Date("2026-12-07T00:00:00");

function sampleSession(overrides: Partial<Session> = {}): Session {
  return {
    id: "session-multi",
    startedAt: start.toISOString(),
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

describe("seleção hierárquica de conteúdos", () => {
  it("calcula seleção parcial e permite selecionar ou limpar uma disciplina inteira", () => {
    const subjects = freshAccountData().subjects;
    const contents = listSelectableContents(subjects);
    const disciplineIds = contents.filter((content) => content.subjectId === "portugues").map((content) => content.id);
    const selected = new Set([disciplineIds[0]!]);

    expect(selectionState(disciplineIds, selected)).toBe("indeterminate");
    expect(selectionState(disciplineIds, setSelectionBranch(selected, disciplineIds, true))).toBe(true);
    expect(selectionState(disciplineIds, setSelectionBranch(selected, disciplineIds, false))).toBe(false);
  });

  it("renderiza árvore expansível e seleciona um tópico pela caixa superior", () => {
    const subject = freshAccountData().subjects.find((item) => item.id === "portugues")!;
    const topic = subject.topics[0]!;
    const onChange = vi.fn();
    render(<ContentSelectionTree subjects={[subject]} selectedContentIds={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: `Expandir ${subject.name}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Selecionar todos os subtópicos de ${topic.name}` }));

    expect(onChange).toHaveBeenCalledWith(topic.subtopics.map((subtopic) => subtopic.catalogId ?? subtopic.id));
  });

  it("abre a seleção no seletor compacto da aba Estudar e permite marcar subtópicos", () => {
    const subject = freshAccountData().subjects.find((item) => item.id === "portugues")!;
    const topic = subject.topics[0]!;
    const onChange = vi.fn();
    render(<StudyContentPicker subjects={[subject]} selectedContentIds={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Conteúdos da sessão: Selecionar conteúdos" }));
    fireEvent.click(screen.getByRole("button", { name: `Expandir ${subject.name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Expandir ${topic.name}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Selecionar subtópico ${topic.subtopics[0]!.name}` }));

    expect(onChange).toHaveBeenCalledWith([topic.subtopics[0]!.catalogId ?? topic.subtopics[0]!.id]);
  });

  it("seleciona todos os subtópicos de um tópico sem alterar seu progresso done", () => {
    const subjects = freshAccountData().subjects;
    const topic = subjects.find((subject) => subject.id === "portugues")!.topics[0]!;
    const topicContents = listSelectableContents(subjects).filter((content) => content.topicId === topic.id);
    const selected = setSelectionBranch(new Set(), topicContents.map((content) => content.id), true);

    expect(topicContents.every((content) => selected.has(content.id))).toBe(true);
    expect(topic.subtopics.every((subtopic) => !subtopic.done)).toBe(true);
  });

  it("trata conta antiga sem seleção salva como todos os conteúdos disponíveis", () => {
    const subjects = freshAccountData().subjects;
    const defaults = effectiveContentSelection(subjects);
    expect(defaults.size).toBe(listSelectableContents(subjects).length);
    expect(effectiveContentSelection(subjects, []).size).toBe(0);
  });

  it("pré-seleciona o conteúdo do bloco do planejador e os subtópicos de um bloco legado por tópico", () => {
    const subjects = freshAccountData().subjects;
    const target = listSelectableContents(subjects).find((item) => item.subjectId === "portugues")!;
    expect(contentIdsForTarget(subjects, { subjectId: target.subjectId, topicId: target.topicId, subtopicId: target.subtopicId })).toEqual([target.id]);
    expect(contentIdsForTarget(subjects, { subjectId: target.subjectId, topicId: target.topicId })).toEqual(
      listSelectableContents(subjects).filter((item) => item.subjectId === target.subjectId && item.topicId === target.topicId).map((item) => item.id),
    );
  });

  it("edita vários conteúdos só no bloco selecionado e restaura a seleção ao reabrir", () => {
    const subjects = freshAccountData().subjects;
    const options = listSelectableContents(subjects).filter((item) => item.subjectId === "portugues");
    const firstTopic = options[0]!;
    const anotherTopic = options.find((item) => item.topicId !== firstTopic.topicId)!;
    const block: PlanBlock = { id: "edit-me", date: "2026-12-07", order: 0, subjectId: "portugues", topicId: firstTopic.topicId, minutes: 50, kind: "teoria", done: false };
    const untouched: PlanBlock = { ...block, id: "keep-me", date: "2026-12-08", order: 1 };
    const chosenIds = [firstTopic.id, anotherTopic.id];
    const edited = setPlanBlockContents(block, subjects, chosenIds);

    expect(edited.contents).toEqual(studyContentRefs(subjects, chosenIds));
    expect(planBlockContentSelectionIds(edited, subjects)).toEqual(chosenIds);
    expect(untouched).toEqual({ ...block, id: "keep-me", date: "2026-12-08", order: 1 });
    expect(edited).toMatchObject({ id: block.id, date: block.date, order: block.order, minutes: block.minutes, kind: block.kind });
  });

  it("captura nomes completos como snapshot histórico", () => {
    const subjects = freshAccountData().subjects;
    const content = listSelectableContents(subjects).find((item) => item.subjectId === "portugues")!;
    const snapshot = studyContentRefs(subjects, [content.id])[0]!;
    const subject = subjects.find((item) => item.id === content.subjectId)!;
    const topic = subject.topics.find((item) => item.id === content.topicId)!;
    subject.name = "Nome atualizado";
    topic.name = "Tópico atualizado";

    expect(snapshot).toMatchObject({ subjectName: "Língua Portuguesa", topicName: content.topicName, subtopicName: content.subtopicName });
  });

  it("persiste seleção em Settings do Zustand e restaura o estado prévio do teste", () => {
    const key = "focusstudy-v1";
    const previousStorage = localStorage.getItem(key);
    const previousState = useApp.getState();
    const selectedContentIds = [listSelectableContents(previousState.subjects)[0]!.id];
    const plannerSelection = ["planner-only-id"];
    try {
      useApp.getState().setSettings({ selectedContentIds: plannerSelection, studySelectedContentIds: selectedContentIds });
      const persisted = JSON.parse(localStorage.getItem(key) ?? "{}") as { state?: { settings?: { selectedContentIds?: string[]; studySelectedContentIds?: string[] } } };
      expect(persisted.state?.settings?.selectedContentIds).toEqual(plannerSelection);
      expect(persisted.state?.settings?.studySelectedContentIds).toEqual(selectedContentIds);
      expect(persisted.state?.settings?.studySelectedContentIds).not.toBe(persisted.state?.settings?.selectedContentIds);
    } finally {
      useApp.setState(previousState, true);
      if (previousStorage === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previousStorage);
    }
  });

  it("mantém a seleção granular em backups novos e aceita backups sem essa opção", () => {
    const data = freshAccountData();
    const selectedContentIds = [listSelectableContents(data.subjects)[0]!.id];
    data.settings.selectedContentIds = selectedContentIds;
    data.settings.studySelectedContentIds = selectedContentIds;
    const content = studyContentRefs(data.subjects, selectedContentIds)[0]!;
    data.sessions = [sampleSession({ contents: [content] })];
    const currentBackup = parseBackup(JSON.stringify(buildBackup(data)));
    expect(currentBackup.ok && currentBackup.data.settings.selectedContentIds).toEqual(selectedContentIds);
    expect(currentBackup.ok && currentBackup.data.settings.studySelectedContentIds).toEqual(selectedContentIds);
    expect(currentBackup.ok && currentBackup.data.sessions[0]?.contents).toEqual([content]);

    delete data.settings.selectedContentIds;
    const legacyBackup = parseBackup(JSON.stringify(buildBackup(data)));
    expect(legacyBackup.ok).toBe(true);
  });

  it("sincroniza seleções e une conteúdos da mesma sessão sem duplicar seu tempo por disciplina", () => {
    const remote = freshAccountData();
    const local = freshAccountData();
    const contentRefs = listSelectableContents(remote.subjects);
    const portuguese = studyContentRefs(remote.subjects, [contentRefs.find((item) => item.subjectId === "portugues")!.id])[0]!;
    const transit = studyContentRefs(remote.subjects, [contentRefs.find((item) => item.subjectId === "transito")!.id])[0]!;
    remote.sessions = [sampleSession({ contents: [portuguese] })];
    local.sessions = [sampleSession({ contents: [transit] })];
    const selectedForStudy = [transit.subtopicId ?? transit.topicId];
    local.settings.studySelectedContentIds = selectedForStudy;

    expect(needsInitialMerge(local)).toBe(true);
    const merged = mergeInitialData(remote, local);
    expect(merged.settings.studySelectedContentIds).toEqual(selectedForStudy);
    expect(merged.sessions[0]?.contents).toEqual([portuguese, transit]);
    const portugueseSubject = merged.subjects.find((subject) => subject.id === "portugues")!;
    const transitSubject = merged.subjects.find((subject) => subject.id === "transito")!;
    expect(subjectStats(portugueseSubject, merged.sessions).minutes).toBe(50);
    expect(subjectStats(transitSubject, merged.sessions).minutes).toBe(0);
  });

  it("integra subtópicos selecionados sem alterar a distribuição, datas, duração ou ordem dos blocos", () => {
    const data = freshAccountData();
    let id = 0;
    const generated = generateWeekPlan({
      subjects: data.subjects.slice(0, 3),
      sessions: [],
      settings: { ...data.settings, availability: [120, 120, 120, 120, 120, 120, 120], blockMin: 60, subjectsPerDay: [2, 2, 2, 2, 2, 2, 2] },
      adjustments: {},
      start,
      now: start,
      idFactory: () => `block-${id++}`,
    });
    const selectedContents = listSelectableContents(data.subjects).filter((content) => content.subjectId === "portugues");
    const assigned = assignSelectedContent(generated, data.subjects, selectedContents.map((content) => content.id));
    const distribution = (blocks: PlanBlock[]) => blocks.reduce<Record<string, number>>((counts, block) => {
      counts[block.subjectId] = (counts[block.subjectId] ?? 0) + block.minutes;
      return counts;
    }, {});

    expect(assigned).toHaveLength(generated.length);
    expect(distribution(assigned)).toEqual(distribution(generated));
    expect(assigned.map(({ id, date, order, minutes, kind, subjectId }) => ({ id, date, order, minutes, kind, subjectId }))).toEqual(
      generated.map(({ id, date, order, minutes, kind, subjectId }) => ({ id, date, order, minutes, kind, subjectId })),
    );
    for (const block of assigned.filter((item) => item.subjectId === "portugues")) {
      expect(selectedContents.some((content) => content.subtopicId === block.subtopicId && content.subtopicName === block.subtopicName && content.topicId === block.topicId)).toBe(true);
    }
    expect(assigned.filter((block) => block.subjectId !== "portugues").every((block) => block.topicId === null && block.subtopicId === null)).toBe(true);
  });

  it("mantém compatibilidade de blocos antigos sem subtópico e da atribuição padrão", () => {
    const subjects = freshAccountData().subjects;
    const legacyBlock: PlanBlock = { id: "old", date: "2026-12-07", order: 0, subjectId: "portugues", topicId: null, minutes: 50, kind: "teoria", done: false };
    const assigned = assignSelectedContent([legacyBlock], subjects);
    expect(assigned[0]).toMatchObject({ id: "old", date: legacyBlock.date, minutes: 50, subtopicId: expect.any(String), subtopicName: expect.any(String) });
    expect(legacyBlock.subtopicId).toBeUndefined();
  });
});
