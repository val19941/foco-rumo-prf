import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freshAccountData, mergeInitialData } from "@/lib/account-data";
import { buildBackup, parseBackup } from "@/lib/backup";
import { REVIEW_MODALITY_LABEL } from "@/lib/review";
import { useApp } from "@/lib/store";
import type { PlanBlock, ReviewModality } from "@/lib/types";
import { Route as StudyRoute } from "@/routes/estudar";
import { Route as PlannerRoute } from "@/routes/planejador";

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...await importOriginal<typeof import("@tanstack/react-router")>(),
  Link: () => null,
  useNavigate: () => navigate,
}));

const StudyPage = StudyRoute.options.component!;
const PlannerPage = PlannerRoute.options.component!;
const storageKey = "focusstudy-v1";
let previousState: ReturnType<typeof useApp.getState>;
let previousStorage: string | null;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  previousState = useApp.getState();
  previousStorage = localStorage.getItem(storageKey);
  const data = freshAccountData();
  const subject = data.subjects[0]!;
  useApp.setState({ ...data, subjects: [{ ...subject, topics: subject.topics.slice(0, 1) }], active: null, pendingStudy: null });
  navigate.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useApp.setState(previousState, true);
  if (previousStorage === null) localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, previousStorage);
});

describe("alterações no plano e registro de revisão", () => {
  it("adiciona conteúdo a um dia vazio, atualiza o total e permite estudar o bloco", () => {
    const { subjects, setPlan } = useApp.getState();
    const subject = subjects[0]!;
    const topic = subject.topics[0]!;
    const existing: PlanBlock = {
      id: "existing", date: "2026-12-07", order: 0, minutes: 50,
      subjectId: subject.id, topicId: null, kind: "teoria", done: true,
    };
    setPlan({ startDate: existing.date, generatedAt: "2026-12-07T12:00:00Z", blocks: [existing] });
    render(<PlannerPage />);

    fireEvent.click(screen.getByRole("button", { name: /08.*0 matérias/ }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar matéria" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Selecionar conteúdos/ }));
    fireEvent.click(screen.getByRole("button", { name: `Expandir ${subject.name}` }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Selecionar todos os subtópicos de ${topic.name}` }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Duração do bloco" }), { target: { value: "35" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Adicionar bloco" }));

    const plan = useApp.getState().plan!;
    const [untouched, added] = plan.blocks;
    expect(untouched).toBe(existing);
    expect(added).toMatchObject({ date: "2026-12-08", order: 0, minutes: 35, subjectId: subject.id, topicId: topic.id, done: false });
    expect(added?.contents).toHaveLength(topic.subtopics.length);
    expect(JSON.parse(localStorage.getItem(storageKey)!).state.plan).toEqual(plan);
    expect(screen.getByText("Total do dia · 35 min")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Editar bloco" }));
    const editDialog = screen.getByRole("dialog");
    fireEvent.change(within(editDialog).getByRole("spinbutton", { name: "Duração do bloco" }), { target: { value: "40" } });
    fireEvent.click(within(editDialog).getByRole("button", { name: "Salvar alterações" }));
    expect(useApp.getState().plan?.blocks[1]).toMatchObject({ minutes: 40, contents: added?.contents });
    expect(screen.getByText("Total do dia · 40 min")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Estudar este bloco" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/estudar" });
    expect(useApp.getState().pendingStudy).toMatchObject({ blockId: added?.id, minutes: 40, contents: added?.contents });
  }, 15000);

  it("exclui apenas o bloco escolhido e preserva os demais", () => {
    const { subjects, setPlan } = useApp.getState();
    const subjectId = subjects[0]!.id;
    const blocks: PlanBlock[] = [
      { id: "remove-me", date: "2026-12-08", order: 0, minutes: 25, subjectId, topicId: null, kind: "teoria", done: false },
      { id: "keep-me", date: "2026-12-08", order: 1, minutes: 45, subjectId, topicId: null, kind: "questoes", done: true },
    ];
    setPlan({ startDate: "2026-12-07", generatedAt: "2026-12-07T12:00:00Z", blocks });
    render(<PlannerPage />);
    fireEvent.click(screen.getByRole("button", { name: /08.*1 matérias/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "Excluir bloco" })[0]!);
    const confirmation = screen.getByRole("alertdialog");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Excluir bloco" }));

    const plan = useApp.getState().plan!;
    expect(plan.blocks).toEqual([blocks[1]]);
    expect(plan.startDate).toBe("2026-12-07");
    expect(plan.generatedAt).toBe("2026-12-07T12:00:00Z");
    expect(screen.getByText("Total do dia · 45 min")).toBeVisible();
  });

  it.each<ReviewModality>(["teorica", "flashcards"])("registra a modalidade %s com um evento por conteúdo", (modality) => {
    const { subjects, addTopic, setSettings } = useApp.getState();
    const subject = subjects[0]!;
    addTopic(subject.id, "Tópico de teste");
    let topic = useApp.getState().subjects[0]!.topics.at(-1)!;
    useApp.getState().addSubtopic(subject.id, topic.id, "Subtópico A");
    useApp.getState().addSubtopic(subject.id, topic.id, "Subtópico B");
    topic = useApp.getState().subjects[0]!.topics.at(-1)!;
    setSettings({ studySelectedContentIds: topic.subtopics.map((subtopic) => subtopic.id) });
    render(<StudyPage />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Revisão" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitemradio", { name: REVIEW_MODALITY_LABEL[modality] }));
    const reviewButton = screen.getByRole("button", { name: `Revisão: ${REVIEW_MODALITY_LABEL[modality]}` });
    expect(reviewButton).toHaveTextContent(/^Revisão$/);
    fireEvent.keyDown(reviewButton, { key: "Enter" });
    expect(screen.getByRole("menuitemradio", { name: REVIEW_MODALITY_LABEL[modality] })).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Já vou começar agora" }));

    const active = useApp.getState().active!;
    expect(JSON.parse(localStorage.getItem(storageKey)!).state.active).toMatchObject({ reviewModality: modality, contents: active.contents });
    const startedAt = new Date(Date.now() - 60_000).toISOString();
    act(() => useApp.setState({ active: { ...active, preparedAt: startedAt, startedAt, periods: [{ mode: "estudo", startedAt, endedAt: null }] } }));
    fireEvent.click(screen.getByRole("button", { name: "Finalizar sessão" }));
    fireEvent.click(screen.getByRole("button", { name: "Diário de concentração" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar sessão" }));

    expect(screen.getByText(REVIEW_MODALITY_LABEL[modality])).toBeVisible();
    const state = useApp.getState();
    const [session] = state.sessions;
    expect(session).toMatchObject({ kind: "revisao", reviewModality: modality, questions: 0, correct: 0 });
    expect(session?.contents).toHaveLength(2);
    const events = state.subjects[0]!.topics.at(-1)!.subtopics.flatMap((subtopic) => subtopic.reviewProgress?.events ?? []);
    expect(events).toHaveLength(2);
    expect(events?.every((event) => event.kind === "revisao" && event.reviewModality === modality && event.sourceSessionId === session?.id && event.questionCount === 0)).toBe(true);

    const backup = parseBackup(JSON.stringify(buildBackup(state)));
    expect(backup.ok).toBe(true);
    if (!backup.ok) return;
    expect(backup.data.sessions).toEqual(state.sessions);
    const legacySessions = state.sessions.map(({ reviewModality: _reviewModality, ...s }) => s);
    const legacy = parseBackup(JSON.stringify(buildBackup({ ...backup.data, sessions: legacySessions })));
    expect(legacy.ok).toBe(true);
    if (!legacy.ok) return;
    const merged = mergeInitialData(legacy.data, backup.data);
    expect(merged.sessions).toHaveLength(1);
    expect(merged.sessions[0]).toMatchObject({ reviewModality: modality, contents: active.contents });
  }, 15_000);
});
