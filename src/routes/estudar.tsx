import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Coffee, Flag, Pause, Play, TriangleAlert, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StudyContentPicker } from "@/components/app/ContentSelectionTree";
import { Chips, NumberField, PageHeader, Panel, Ring } from "@/components/app/kit";
import { MedStatus } from "@/components/app/MedStatus";
import { emptyDraft, SessionForm } from "@/components/app/SessionForm";
import { CurrentHistory, StudyHistory } from "@/components/app/StudyHistory";
import { clock, studyTimes } from "@/lib/study-timing";
import { KIND_LABEL } from "@/lib/planner";
import { REVIEW_MODALITY_LABEL } from "@/lib/review";
import { notify } from "@/lib/notifications";
import { contentIdsForTarget, studyContentRefs } from "@/lib/content-selection";
import { useApp, useNow } from "@/lib/store";
import type { ActiveStudy, ID, ReviewModality, SessionKind, StudyContentRef } from "@/lib/types";

export const Route = createFileRoute("/estudar")({
  head: () => ({
    meta: [
      { title: "Modo estudo — FocusStudy" },
      { name: "description", content: "Cronômetro de estudo com blocos, contagem de interrupções e diário de concentração ao final." },
      { property: "og:title", content: "Modo estudo — FocusStudy" },
      { property: "og:description", content: "Foque no bloco atual; o FocusStudy registra o resto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StudyPage,
});

function StudyPage() {
  const active = useApp((s) => s.active);
  const [finishing, setFinishing] = useState(false);
  if (active && (finishing || active.endedAt)) return <Finish active={active} onBack={() => setFinishing(false)} />;
  if (active) return <Running active={active} onFinish={() => setFinishing(true)} />;
  return <div className="space-y-6"><Setup /><StudyHistory /></div>;
}

function Setup() {
  const subjects = useApp((s) => s.subjects);
  const pending = useApp((s) => s.pendingStudy);
  const settings = useApp((s) => s.settings);
  const blockMin = settings.blockMin;
  const setSettings = useApp((s) => s.setSettings);
  const prepare = useApp((s) => s.prepare);
  const begin = useApp((s) => s.begin);
  const [subjectId, setSubjectId] = useState<ID | null>(pending?.subjectId ?? subjects[0]?.id ?? null);
  const [selectionEdited, setSelectionEdited] = useState(false);
  const [selectedContentIds, setSelectedContentIds] = useState<ID[]>(() => pending
    ? pending.contents?.length
      ? pending.contents.map((content) => content.subtopicId ?? content.topicId)
      : contentIdsForTarget(subjects, pending)
    : settings.studySelectedContentIds ?? []);
  const [kind, setKind] = useState<SessionKind>(pending?.kind ?? "teoria");
  const [reviewModality, setReviewModality] = useState<ReviewModality>();
  const [minutes, setMinutes] = useState(pending?.minutes ?? blockMin);
  const pendingSubject = subjects.find((item) => item.id === pending?.subjectId);
  const selectedContents = studyContentRefs(subjects, selectedContentIds);
  const pendingSnapshot: StudyContentRef | null = pending?.subjectId && pending.topicId
    ? {
        subjectId: pending.subjectId,
        subjectName: pendingSubject?.name ?? "Disciplina removida",
        topicId: pending.topicId,
        topicName: pendingSubject?.topics.find((item) => item.id === pending.topicId)?.name ?? "Tópico removido",
        subtopicId: pending.subtopicId ?? null,
        subtopicName: pending.subtopicName ?? null,
      }
    : null;
  const contents = pending && !selectionEdited
    ? pending.contents?.length ? pending.contents : selectedContents.length ? selectedContents : pendingSnapshot ? [pendingSnapshot] : []
    : selectedContents;
  const primaryContent = contents.find((content) => content.subjectId === subjectId);
  const topicId = primaryContent?.topicId ?? (pending && !selectionEdited ? pending.topicId : null);
  const subtopicId = primaryContent?.subtopicId ?? (pending && !selectionEdited ? pending.subtopicId : null);
  const subtopicName = primaryContent?.subtopicName ?? (pending && !selectionEdited ? pending.subtopicName : undefined);

  const updateContentSelection = (ids: ID[]) => {
    setSelectionEdited(true);
    setSelectedContentIds(ids);
    setSettings({ studySelectedContentIds: ids });
  };

  const go = (direct: boolean) => {
    setSettings({ studySelectedContentIds: selectedContentIds });
    prepare({
      subjectId,
      topicId,
      ...(subtopicId !== null && subtopicId !== undefined ? { subtopicId } : {}),
      ...(subtopicName ? { subtopicName } : {}),
      contents,
      kind,
      ...(kind === "revisao" && reviewModality ? { reviewModality } : {}),
      blockId: pending?.blockId ?? null,
      targetMin: minutes,
    });
    if (direct) begin();
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Modo estudo" subtitle="Escolha o que vai estudar e comece com uma meta pequena." />
      {pending?.blockId ? (
        <p className="rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary">Bloco do planejador selecionado{pending.subtopicName ? `: ${pendingSubject?.name ?? "Disciplina"} › ${pendingSubject?.topics.find((item) => item.id === pending.topicId)?.name ?? "Tópico"} › ${pending.subtopicName}` : ""}. Ao concluir, ele será marcado como feito.</p>
      ) : null}
      <Panel>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Disciplina</label>
              <Select value={subjectId ?? "livre"} onValueChange={(v) => setSubjectId(v === "livre" ? null : v)}>
                <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="livre">Estudo livre</SelectItem>
                  {subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Conteúdo</label>
              <StudyContentPicker subjects={subjects} selectedContentIds={selectedContentIds} onChange={updateContentSelection} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Atividade</label>
            <Chips<SessionKind> value={kind} onChange={setKind} options={[
              { value: "teoria", label: KIND_LABEL.teoria },
              { value: "questoes", label: KIND_LABEL.questoes },
              {
                value: "revisao",
                label: <span className="relative">
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-full top-1/2 mr-px size-2.5 -translate-y-1/2" />
                  {KIND_LABEL.revisao}
                </span>,
                wrap: (button) => (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild aria-label={kind === "revisao" && reviewModality ? `Revisão: ${REVIEW_MODALITY_LABEL[reviewModality]}` : "Revisão"}>
                      {button}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" sideOffset={3} aria-label="Modalidade de revisão" className="p-0.5">
                      <DropdownMenuRadioGroup value={kind === "revisao" ? (reviewModality ?? "") : ""}>
                        {(["teorica", "flashcards"] as const).map((modality) => (
                          <DropdownMenuRadioItem key={modality} value={modality} className="py-0.5 pl-6 pr-1.5 text-xs" onSelect={() => {
                            setReviewModality(modality);
                            setKind("revisao");
                          }}>
                            {REVIEW_MODALITY_LABEL[modality]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ),
              },
            ]} />
          </div>
          <NumberField label="Duração do bloco" suffix="min" step={5} min={5} max={180} value={minutes} onChange={setMinutes} />
          <div className="grid gap-2 sm:grid-cols-2">
            <Button className="h-12 rounded-xl text-base" onClick={() => go(false)}><Zap /> Preparar para começar</Button>
            <Button variant="outline" className="h-12 rounded-xl text-base" onClick={() => go(true)}><Play /> Já vou começar agora</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            “Preparar” mede quanto tempo você leva para começar de fato — um dado útil para o Diário de Concentração.
          </p>
        </div>
      </Panel>
      <MedStatus compact />
      <p className="text-center text-sm text-muted-foreground">
        Estudou sem o cronômetro? <Link to="/desempenho" className="font-medium text-primary">Registre a sessão manualmente</Link>.
      </p>
    </div>
  );
}

function Running({ active, onFinish }: { active: ActiveStudy; onFinish: () => void }) {
  const now = useNow(1000);
  const subjects = useApp((s) => s.subjects);
  const breakMin = useApp((s) => s.settings.breakMin);
  const { begin, pause, resume, interrupt, finishActive, cancelActive } = useApp.getState();
  const subject = subjects.find((s) => s.id === active.subjectId);
  const topic = subject?.topics.find((t) => t.id === active.topicId);
  const times = studyTimes(active, now);
  const ms = times.estudo;
  const mode = active.mode ?? (active.pausedAt ? "descanso" : "estudo");
  const target = active.targetMin * 60_000;
  const done = ms >= target;
  const notified = useRef(false);

  useEffect(() => {
    if (done && !notified.current && active.startedAt && !active.pausedAt) {
      notified.current = true;
      void notify("Bloco concluído!", `Você completou ${active.targetMin} min. Faça uma pausa de ${breakMin} min ou finalize a sessão.`, { url: "/estudar" });
    }
  }, [done, active, breakMin]);

  // Keep the screen on during the session where supported (Android Chrome).
  useEffect(() => {
    if (!active.startedAt || active.pausedAt) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      void lock?.release().catch(() => {});
    };
  }, [active.startedAt, active.pausedAt]);

  if (!active.startedAt) {
    const wait = now.getTime() - new Date(active.preparedAt).getTime();
    return (
      <div className="space-y-5">
        <PageHeader title="Preparando..." subtitle={`${subject?.name ?? "Estudo livre"}${topic ? ` · ${topic.name}` : ""}`} />
        <Panel className="text-center">
          <p className="text-sm text-muted-foreground">Tempo desde que você decidiu começar</p>
          <p className="mt-2 font-display text-5xl font-bold tabular text-foreground">{clock(wait)}</p>
          <p className="mx-auto mt-3 max-w-xs text-sm text-muted-foreground">Meta inicial: apenas 5 minutos. Abra o material e leia o primeiro parágrafo.</p>
          <Button className="mt-6 h-14 w-full max-w-xs rounded-2xl text-lg" onClick={begin}><Play /> Comecei a estudar</Button>
          <div className="mt-3">
            <Button variant="ghost" onClick={cancelActive}><X /> Cancelar</Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title={subject?.name ?? "Estudo livre"} subtitle={`${KIND_LABEL[active.kind]}${topic ? ` · ${topic.name}` : ""}`} />
      <Panel className="flex flex-col items-center py-8 text-center">
        <Ring value={ms / target} size={230} stroke={14}>
          <span className="font-display text-5xl font-bold tabular text-foreground">{clock(ms)}</span>
          <span className="mt-1 text-sm text-muted-foreground">de {active.targetMin} min</span>
          {active.pausedAt ? <span className="mt-2 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">{mode === "interrupcao" ? "Interrupção" : "Descanso"}</span> : null}
        </Ring>
        {done ? (
          <p className="mt-5 flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground">
            <Coffee className="h-4 w-4" /> Bloco concluído — pausa sugerida de {breakMin} min.
          </p>
        ) : null}
        <div className="mt-5 grid w-full max-w-sm grid-cols-3 gap-2 text-xs">
          <div className="text-primary">Estudo<p className="mt-1 text-lg font-semibold tabular" data-testid="study-time">{clock(times.estudo)}</p></div>
          <div className="text-muted-foreground">Descanso<p className="mt-1 text-lg font-semibold tabular" data-testid="rest-time">{clock(times.descanso)}</p></div>
          <div className="text-destructive">Interrupção<p className="mt-1 text-lg font-semibold tabular" data-testid="interruption-time">{clock(times.interrupcao)}</p></div>
        </div>
        <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2">
          {active.pausedAt ? (
            <Button className="h-12 rounded-xl" onClick={resume}><Play /> Retomar</Button>
          ) : (
            <Button variant="secondary" className="h-12 rounded-xl" onClick={pause}><Pause /> Descansar</Button>
          )}
          <Button variant="outline" className="h-12 rounded-xl text-destructive" disabled={mode === "interrupcao"} onClick={interrupt}>
            <TriangleAlert /> Interrupção ({active.interruptions})
          </Button>
          <Button className="col-span-2 h-12 rounded-xl" onClick={() => { finishActive(); onFinish(); }}><Flag /> Finalizar sessão</Button>
        </div>
        <button type="button" className="mt-4 text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => { if (confirm("Descartar esta sessão sem salvar?")) cancelActive(); }}>
          Descartar sessão
        </button>
      </Panel>
      <CurrentHistory />
      <StudyHistory />
      <MedStatus compact />
    </div>
  );
}

function Finish({ active, onBack }: { active: ActiveStudy; onBack: () => void }) {
  const subjects = useApp((s) => s.subjects);
  const addSession = useApp((s) => s.addSession);
  const cancelActive = useApp((s) => s.cancelActive);
  const resume = useApp((s) => s.resume);
  const navigate = useNavigate();
  const times = studyTimes(active, new Date(active.endedAt ?? Date.now()));
  const ms = times.estudo;
  const startedAt = active.startedAt ?? active.preparedAt;
  const delay = Math.round((new Date(startedAt).getTime() - new Date(active.preparedAt).getTime()) / 60_000);
  const initial = {
    ...emptyDraft(),
    startedAt,
    subjectId: active.subjectId,
    topicId: active.topicId,
    ...(active.subtopicId !== undefined ? { subtopicId: active.subtopicId } : {}),
    ...(active.subtopicName ? { subtopicName: active.subtopicName } : {}),
    kind: active.kind,
    startDelayMin: Math.max(0, delay),
    studiedMin: Number((ms / 60_000).toFixed(2)),
    interruptions: active.interruptions,
    studyMs: ms,
    restMs: times.descanso,
    interruptionMs: times.interrupcao,
    endedAt: active.endedAt ?? new Date().toISOString(),
    periods: active.periods ?? [],
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Como foi a sessão?" subtitle="Respostas rápidas alimentam o Diário de Concentração e o Meu Desempenho." />
      <Panel>
        <SessionForm
          subjects={subjects}
          initial={initial}
          lockTiming
          onCancel={() => { resume(); onBack(); }}
          onSubmit={(s) => {
            const subject = subjects.find(x => x.id === s.subjectId);
            const topic = subject?.topics.find(x => x.id === s.topicId);
            addSession({
              ...s,
              subjectName: subject?.name ?? "Estudo livre",
              topicName: topic?.name ?? "Sem conteúdo específico",
              ...(active.contents ? { contents: active.contents } : {}),
              ...(s.kind === "revisao" && active.reviewModality ? { reviewModality: active.reviewModality } : {}),
            }, active.blockId);
            cancelActive();
            toast.success("Sessão salva", { description: "Revisões e indicadores foram atualizados." });
            void navigate({ to: "/" });
          }}
        />
      </Panel>
    </div>
  );
}
