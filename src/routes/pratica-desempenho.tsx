import { createFileRoute } from "@tanstack/react-router";
import { Link2, Pencil, Save, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ContentSelectionTree } from "@/components/app/ContentSelectionTree";
import { Empty, Notice, PageHeader, Panel } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dayKey, fmt } from "@/lib/dates";
import { listSelectableContents, studyContentRefs } from "@/lib/content-selection";
import { CONTENT_METRIC_MIN_SAMPLE, filterQuestionRecords, performanceContentMetrics, questionAccuracy, questionContentKey, questionPerformanceEvolution, questionPerformanceSummary, validateQuestionPerformance, type QuestionPerformanceDraft } from "@/lib/performance";
import { useApp } from "@/lib/store";
import type { QuestionPerformanceRecord, StudyContentRef } from "@/lib/types";

export const Route = createFileRoute("/pratica-desempenho")({
  head: () => ({ meta: [
    { title: "Prática e Desempenho — FocusStudy" },
    { name: "description", content: "Registre questões e acompanhe seu aproveitamento por conteúdo." },
  ] }),
  component: PracticePerformancePage,
});

type Draft = { date: string; platform: string; total: string; correct: string; wrong: string; unanswered: string; contentIds: string[]; orphanContents: StudyContentRef[] };
const PLATFORM_OPTIONS = ["TEC Concursos", "Qconcursos", "Gran Cursos", "Estratégia Concursos", "Projeto Caveira", "AlfaCon", "Questões de provas anteriores"] as const;
const OTHER_PLATFORM = "__other__";
function emptyDraft(): Draft { return { date: dayKey(new Date()), platform: "", total: "", correct: "", wrong: "", unanswered: "", contentIds: [], orphanContents: [] }; }
function pathOf(content: StudyContentRef): string { return `${content.subjectName} › ${content.topicName}${content.subtopicName ? ` › ${content.subtopicName}` : ""}`; }
function dateLabel(date: string): string { return fmt(new Date(`${date}T12:00:00`), "dd/MM/yyyy"); }
function numberValue(value: string): number { return value.trim() === "" ? 0 : Number(value); }

function PracticePerformancePage() {
  const subjects = useApp((state) => state.subjects);
  const records = useApp((state) => state.questionRecords ?? []);
  const addRecord = useApp((state) => state.addQuestionRecord);
  const updateRecord = useApp((state) => state.updateQuestionRecord);
  const deleteRecord = useApp((state) => state.deleteQuestionRecord);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState("30");
  const [platform, setPlatform] = useState("all");
  const [contentFilter, setContentFilter] = useState("all");
  const [connectOpen, setConnectOpen] = useState(false);

  const options = useMemo(() => {
    const map = new Map<string, string>();
    for (const subject of subjects) for (const content of listSelectableContents([subject])) {
      const ref = studyContentRefs([subject], [content.id])[0];
      if (ref) map.set(questionContentKey(ref), pathOf(ref));
    }
    for (const record of records) for (const ref of record.contents) map.set(questionContentKey(ref), pathOf(ref));
    return map;
  }, [subjects, records]);
  const contentIdByKey = useMemo(() => new Map([...options.keys()].map((key) => [key, key])), [options]);
  const today = dayKey(new Date());
  const from = period === "all" ? undefined : (() => {
    const date = new Date();
    date.setDate(date.getDate() - Number(period) + 1);
    return dayKey(date);
  })();
  const filtered = filterQuestionRecords(records, {
    ...(from ? { from } : {}), to: today,
    ...(platform !== "all" ? { platform } : {}),
    ...(contentFilter !== "all" ? { contentId: contentFilter } : {}),
  }, contentIdByKey);
  const summary = questionPerformanceSummary(filtered);
  const evolution = questionPerformanceEvolution(filtered);
  const metrics = performanceContentMetrics(filtered, contentIdByKey)
    .filter((item) => item.attempted >= CONTENT_METRIC_MIN_SAMPLE)
    .sort((a, b) => (b.accuracy ?? -1) - (a.accuracy ?? -1));
  const contentChart = [...metrics].sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0)).slice(0, 10)
    .map((item) => ({ label: pathOf(item.content), accuracy: item.accuracy ?? 0 }));
  const platforms = [...new Set(records.map((record) => record.platform).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const attemptedDraft = numberValue(draft.correct) + numberValue(draft.wrong);
  const draftAccuracy = attemptedDraft ? numberValue(draft.correct) / attemptedDraft * 100 : null;
  const selectedDraftPlatform = PLATFORM_OPTIONS.some((option) => option === draft.platform)
    ? draft.platform
    : draft.platform.trim() ? OTHER_PLATFORM : "";

  const reset = () => { setDraft(emptyDraft()); setEditingId(null); setError(null); };
  const edit = (record: QuestionPerformanceRecord) => {
    const selectable = listSelectableContents(subjects);
    const matched = new Set<string>();
    const contentIds = selectable.flatMap((item) => {
      const key = `${item.subjectId}:${item.topicId}:${item.subtopicId ?? "topic"}`;
      if (!record.contents.some((content) => questionContentKey(content) === key)) return [];
      matched.add(key);
      return [item.id];
    });
    setDraft({
      date: record.date, platform: record.platform, total: String(record.total), correct: String(record.correct),
      wrong: String(record.wrong), unanswered: String(record.unanswered), contentIds,
      orphanContents: record.contents.filter((content) => !matched.has(questionContentKey(content))),
    });
    setEditingId(record.id);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const refs = studyContentRefs(subjects, draft.contentIds);
    const contents = [...refs, ...draft.orphanContents.filter((orphan) => !refs.some((ref) => questionContentKey(ref) === questionContentKey(orphan)))];
    const record: QuestionPerformanceDraft = {
      date: draft.date, platform: draft.platform.trim(), total: numberValue(draft.total),
      correct: numberValue(draft.correct), wrong: numberValue(draft.wrong), unanswered: numberValue(draft.unanswered),
      contents, origin: "manual",
    };
    const validation = validateQuestionPerformance(record);
    if (validation) { setError(validation); return; }
    if (editingId) updateRecord(editingId, record);
    else addRecord(record);
    reset();
  };

  return <div className="space-y-5">
    <PageHeader title="Prática e Desempenho" subtitle="Registre resultados e acompanhe sua evolução por conteúdo." />
    <Panel title={editingId ? "Editar registro" : "Registrar questões"}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Data"><Input aria-label="Data" type="date" max={today} required value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} /></Field>
          <Field label="Plataforma">
            <Select
              value={selectedDraftPlatform}
              onValueChange={(value) => setDraft({
                ...draft,
                platform: value === OTHER_PLATFORM
                  ? (PLATFORM_OPTIONS.some((option) => option === draft.platform) ? "" : draft.platform)
                  : value,
              })}
            >
              <SelectTrigger aria-label="Plataforma" className="py-1 text-base transition-colors focus-visible:ring-1 focus-visible:ring-ring md:text-sm">
                <SelectValue placeholder="Selecione uma plataforma" />
              </SelectTrigger>
              <SelectContent>
                {PLATFORM_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                <SelectItem value={OTHER_PLATFORM}>Outra</SelectItem>
              </SelectContent>
            </Select>
            {selectedDraftPlatform === OTHER_PLATFORM && (
              <Input
                aria-label="Nome da plataforma"
                placeholder="Informe a plataforma"
                required
                maxLength={100}
                value={draft.platform}
                onChange={(event) => setDraft({ ...draft, platform: event.target.value })}
              />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Quantity label="Total de questões" value={draft.total} onChange={(total) => setDraft({ ...draft, total })} />
          <Quantity label="Acertos" value={draft.correct} onChange={(correct) => setDraft({ ...draft, correct })} />
          <Quantity label="Erros" value={draft.wrong} onChange={(wrong) => setDraft({ ...draft, wrong })} />
          <Quantity label="Não respondidas" value={draft.unanswered} onChange={(unanswered) => setDraft({ ...draft, unanswered })} />
        </div>
        <p className="text-xs text-muted-foreground">Aproveitamento: {draftAccuracy === null ? "—" : `${draftAccuracy.toFixed(1).replace(".", ",")}%`} dos itens respondidos (acertos ÷ acertos + erros).</p>
        <ContentSelectionTree subjects={subjects} selectedContentIds={draft.contentIds} onChange={(contentIds) => setDraft({ ...draft, contentIds })} compact />
        {draft.orphanContents.length ? <div className="rounded-xl border p-3 text-xs text-muted-foreground">Conteúdos históricos preservados porque não estão mais no catálogo: {draft.orphanContents.map(pathOf).join("; ")}</div> : null}
        {error ? <p role="alert" className="text-sm font-medium text-destructive">{error}</p> : null}
        <Notice>Este painel soma somente os registros desta página; questões de sessões não são importadas nem somadas. Resultados vinculados a vários conteúdos entram nas métricas gerais, mas não são atribuídos individualmente aos subtópicos.</Notice>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="rounded-xl"><Save className="mr-2 size-4" />{editingId ? "Salvar alterações" : "Salvar registro"}</Button>
          {editingId ? <Button type="button" variant="outline" className="rounded-xl" onClick={reset}><X className="mr-2 size-4" />Cancelar</Button> : null}
        </div>
      </form>
    </Panel>

    <Panel title="Desempenho em questões">
      <div className="grid gap-2 sm:grid-cols-3">
        <Select value={period} onValueChange={setPeriod}><SelectTrigger aria-label="Filtrar período"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="7">Últimos 7 dias</SelectItem><SelectItem value="30">Últimos 30 dias</SelectItem><SelectItem value="90">Últimos 90 dias</SelectItem><SelectItem value="all">Todo o período</SelectItem></SelectContent></Select>
        <Select value={platform} onValueChange={setPlatform}><SelectTrigger aria-label="Filtrar plataforma"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as plataformas</SelectItem>{platforms.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
        <Select value={contentFilter} onValueChange={setContentFilter}><SelectTrigger aria-label="Filtrar conteúdo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os conteúdos</SelectItem>{[...options].sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Questões resolvidas" value={summary.attempted} /><Stat label="Acertos" value={summary.correct} /><Stat label="Erros" value={summary.wrong} /><Stat label="Não respondidas" value={summary.unanswered} /><Stat label="Aproveitamento geral" value={summary.accuracy === null ? "—" : `${summary.accuracy.toFixed(1).replace(".", ",")}%`} />
      </div>
      {filtered.length ? <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Chart title="Evolução do aproveitamento"><ResponsiveContainer width="100%" height="100%"><LineChart data={evolution} margin={{ top: 8, right: 8, bottom: 4, left: -16 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="date" tickFormatter={dateLabel} tick={{ fontSize: 10 }} /><YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fontSize: 10 }} /><Tooltip labelFormatter={(value) => dateLabel(String(value))} formatter={(value) => [`${Number(value).toFixed(1)}%`, "Aproveitamento"]} /><Line type="monotone" dataKey="accuracy" name="Aproveitamento" stroke="var(--chart-1)" strokeWidth={2.5} connectNulls dot={{ r: 3 }} /></LineChart></ResponsiveContainer></Chart>
        <Chart title="Acertos e erros"><ResponsiveContainer width="100%" height="100%"><BarChart data={evolution} margin={{ top: 8, right: 8, bottom: 4, left: -16 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="date" tickFormatter={dateLabel} tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip labelFormatter={(value) => dateLabel(String(value))} /><Bar dataKey="correct" name="Acertos" fill="var(--success)" radius={[4, 4, 0, 0]} /><Bar dataKey="wrong" name="Erros" fill="var(--destructive)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Chart>
      </div> : <div className="mt-5"><Empty title="Sem registros neste filtro" text="Cadastre um resultado acima para visualizar seus gráficos." /></div>}
    </Panel>

    <Panel title="Desempenho por conteúdo">
      {contentChart.length ? <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-72 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={contentChart} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis type="number" domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => [`${Number(value).toFixed(1)}%`, "Aproveitamento"]} /><Bar dataKey="accuracy" name="Aproveitamento" fill="var(--chart-1)" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        <div className="space-y-3 text-sm"><Leaders title="Maior aproveitamento" items={metrics.slice(0, 3)} /><Leaders title="Menor aproveitamento" items={[...metrics].reverse().slice(0, 3)} /><p className="text-xs text-muted-foreground">Cada conteúdo exige pelo menos {CONTENT_METRIC_MIN_SAMPLE} questões respondidas. Registros agregados não são divididos por conteúdo.</p></div>
      </div> : <Empty title="Ainda sem amostra por conteúdo" text={`Um registro individual com ao menos ${CONTENT_METRIC_MIN_SAMPLE} questões respondidas habilita esta análise.`} />}
    </Panel>

    <Panel title={`Histórico de resultados (${records.length})`}>
      {records.length ? <ul className="space-y-2">{[...records].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)).map((record) => <li key={record.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3">
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{dateLabel(record.date)} · {record.platform}</p><p className="mt-1 text-xs text-muted-foreground">{record.correct} acertos · {record.wrong} erros · {record.unanswered} em branco de {record.total} · {questionAccuracy(record) === null ? "sem aproveitamento calculável" : `${questionAccuracy(record)!.toFixed(1).replace(".", ",")}%`}</p><ul className="mt-1 space-y-0.5 break-words text-xs">{record.contents.map((content) => <li key={questionContentKey(content)}>{pathOf(content)}</li>)}</ul></div>
        <div className="flex gap-1"><Button type="button" size="icon" variant="ghost" aria-label="Editar registro" onClick={() => edit(record)}><Pencil className="size-4" /></Button><Button type="button" size="icon" variant="ghost" aria-label="Excluir registro" onClick={() => { if (confirm("Excluir este registro de questões?")) { deleteRecord(record.id); if (editingId === record.id) reset(); } }}><Trash2 className="size-4" /></Button></div>
      </li>)}</ul> : <Empty title="Nenhum resultado registrado" text="Seus registros de prática aparecerão aqui." />}
    </Panel>

    <div className="grid gap-4 sm:grid-cols-2">
      <Panel title="Integrar plataformas de questões">
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Conheça o Foco Rumo PRF Connect, a futura área para importar seus resultados e associá-los ao catálogo de conteúdos.</p>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="rounded-full border px-2.5 py-1">Extensão</span><span className="rounded-full border px-2.5 py-1">Arquivo</span><span className="rounded-full border px-2.5 py-1">API autorizada</span></div>
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => setConnectOpen(true)}><Link2 className="mr-2 size-4" />Conhecer o Connect</Button>
        </div>
      </Panel>
      <Panel title="Flashcards" action={<Badge variant="secondary">Em breve</Badge>}>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>Estamos preparando flashcards vinculados aos conteúdos do seu catálogo.</p>
          <p className="flex items-center gap-2"><Upload className="size-4 shrink-0" />Futura integração com AnkiDroid para importar e exportar cartões.</p>
          <p className="text-xs">Nenhum cartão ou sincronização está disponível nesta etapa.</p>
        </div>
      </Panel>
    </div>

    <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display">Foco Rumo PRF Connect</DialogTitle>
          <DialogDescription>Uma proposta para trazer resultados de questões ao seu painel, com revisão antes de salvar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <section className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><Link2 className="size-4" />Finalidade</h3><p className="text-muted-foreground">Centralizar resultados de plataformas de questões para acompanhar seu desempenho por disciplina, tópico e subtópico. As fontes previstas são extensão, arquivo e API autorizada.</p></section>
          <section className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><Upload className="size-4" />Dados previstos</h3><p className="text-muted-foreground">Data, plataforma, totais de questões, acertos, erros, não respondidas, rótulos de conteúdo e, quando fornecido, identificador externo para deduplicação. O fluxo foi pensado para importar resultados, não enunciados, alternativas ou gabaritos.</p></section>
          <section className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4" />Privacidade</h3><p className="text-muted-foreground">A conexão ainda não está ativa e nenhum dado é transmitido por este painel. Uma integração futura deverá mostrar os dados e permissões solicitados antes da autorização, importar somente o que você confirmar e não pedir sua senha da plataforma nem ler cookies.</p></section>
          <section className="space-y-1"><h3 className="font-semibold">Limitações previstas</h3><p className="text-muted-foreground">Cada plataforma pode disponibilizar campos diferentes ou não oferecer API. Conteúdos sem correspondência exata com o catálogo precisarão de mapeamento manual. Sem identificador de origem, a deduplicação dependerá de uma impressão dos dados e poderá exigir sua conferência.</p></section>
          <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">Fluxo preparado: pré-visualizar os registros, reconhecer duplicatas, mapear rótulos para o catálogo e só então permitir a confirmação. Extensão, leitura de arquivos e chamadas de API não estão implementadas.</div>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
function Quantity({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <Field label={label}><Input aria-label={label} type="number" min={0} step={1} inputMode="numeric" required value={value} onChange={(event) => onChange(event.target.value)} /></Field>; }
function Stat({ label, value }: { label: string; value: number | string }) { return <div className="min-w-0 rounded-xl border bg-card p-3"><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-1 font-display text-lg font-bold tabular">{value}</p></div>; }
function Chart({ title, children }: { title: string; children: ReactNode }) { return <section className="min-w-0 rounded-xl border p-3"><h3 className="mb-2 text-sm font-semibold">{title}</h3><div className="h-56 min-w-0">{children}</div></section>; }
function Leaders({ title, items }: { title: string; items: ReturnType<typeof performanceContentMetrics> }) { return <div><h3 className="font-semibold">{title}</h3>{items.length ? <ul className="mt-1 space-y-1 text-xs text-muted-foreground">{items.map((item) => <li key={item.key} className="break-words">{pathOf(item.content)} · {item.accuracy?.toFixed(1).replace(".", ",")}% ({item.attempted} respondidas)</li>)}</ul> : <p className="mt-1 text-xs text-muted-foreground">Sem dados suficientes.</p>}</div>; }
