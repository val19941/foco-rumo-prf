import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, Notice, NumberField, PageHeader, Panel } from "@/components/app/kit";
import { DAY_MS, endOfDay, fmt } from "@/lib/dates";
import { DEFAULT_INTERVALS, reviewItems, stageLabel, type ReviewItem } from "@/lib/review";
import { aggregateCurrentRetention, buildRetentionSeries, estimateContentRetention, listRetentionTargets, lowestRetentionContents, retentionDashboardCounts, type RetentionTarget } from "@/lib/retention";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/revisoes")({
  head: () => ({
    meta: [
      { title: "Revisão espaçada — FocusStudy" },
      { name: "description", content: "Revisões em 24 h, 7, 15 e 30 dias, ajustadas pelo seu desempenho e priorizando assuntos com erros." },
      { property: "og:title", content: "Revisão espaçada — FocusStudy" },
      { property: "og:description", content: "Revisões automáticas ajustadas pelo desempenho." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReviewsPage,
});

function ReviewsPage() {
  const subjects = useApp((s) => s.subjects);
  const intervals = useApp((s) => s.settings.reviewIntervals);
  const setSettings = useApp((s) => s.setSettings);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [topicFilter, setTopicFilter] = useState("all");
  const [subtopicFilter, setSubtopicFilter] = useState("all");
  const now = new Date();
  const retentionTargets = useMemo(() => listRetentionTargets(subjects), [subjects]);
  const targetByKey = new Map(retentionTargets.map((target) => [target.key, target]));
  const filteredTargets = retentionTargets.filter((target) =>
    (subjectFilter === "all" || target.subjectId === subjectFilter) &&
    (topicFilter === "all" || target.topicId === topicFilter) &&
    (subtopicFilter === "all" || target.subtopicId === subtopicFilter),
  );
  const topicsForFilter = subjects.filter((subject) => subjectFilter === "all" || subject.id === subjectFilter).flatMap((subject) => subject.topics);
  const selectedTopic = topicsForFilter.find((topic) => topic.id === topicFilter);
  const filteredIntervals = intervals.length ? intervals : DEFAULT_INTERVALS;
  const retention = aggregateCurrentRetention(filteredTargets, now, filteredIntervals);
  const lowest = lowestRetentionContents(filteredTargets, now, filteredIntervals);
  const counts = retentionDashboardCounts(filteredTargets, now, filteredIntervals);
  const chartData = buildRetentionSeries(filteredTargets, now, filteredIntervals);
  const nextReview = filteredTargets.flatMap((target) => {
    const model = estimateContentRetention(target, now, filteredIntervals);
    const time = model?.nextReview ? new Date(model.nextReview).getTime() : Infinity;
    return Number.isFinite(time) && time > now.getTime() ? [time] : [];
  }).sort((a, b) => a - b)[0];
  const all = reviewItems(subjects, now).flatMap((item) => {
    if ((subjectFilter !== "all" && item.subject.id !== subjectFilter) ||
      (topicFilter !== "all" && item.topic.id !== topicFilter) ||
      (subtopicFilter !== "all" && item.subtopic?.id !== subtopicFilter)) return [];
    const key = `${item.subject.id}:${item.topic.id}:${item.subtopic?.id ?? "topic"}`;
    const model = targetByKey.get(key) ? estimateContentRetention(targetByKey.get(key)!, now, filteredIntervals) : null;
    return [{ ...item, retention: model?.current ?? null }];
  }).sort((a, b) => Number(b.progress.flagged) - Number(a.progress.flagged) ||
    (a.retention ?? 1) - (b.retention ?? 1) || a.due.getTime() - b.due.getTime());
  const limit = endOfDay(now).getTime();
  const today = all.filter((r) => r.due.getTime() <= limit);
  const upcoming = all.filter((r) => r.due.getTime() > limit && r.due.getTime() <= limit + 14 * DAY_MS);
  const flagged = all.filter((r) => r.progress.flagged);

  return (
    <div className="space-y-5">
      <PageHeader title="Revisões" subtitle="Revisão espaçada ajustada pelo seu desempenho." />
      <Panel title="Curva de retenção estimada">
        <div className="grid gap-2 sm:grid-cols-3">
          <Select value={subjectFilter} onValueChange={(value) => { setSubjectFilter(value); setTopicFilter("all"); setSubtopicFilter("all"); }}>
            <SelectTrigger aria-label="Filtrar por disciplina"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas as disciplinas</SelectItem>{subjects.map((subject) => <SelectItem key={subject.id} value={subject.id}>{subject.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={topicFilter} onValueChange={(value) => { setTopicFilter(value); setSubtopicFilter("all"); }}>
            <SelectTrigger aria-label="Filtrar por tópico"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos os tópicos</SelectItem>{topicsForFilter.map((topic) => <SelectItem key={topic.id} value={topic.id}>{topic.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={subtopicFilter} onValueChange={setSubtopicFilter} disabled={!selectedTopic}>
            <SelectTrigger aria-label="Filtrar por subtópico"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos os subtópicos</SelectItem>{selectedTopic?.subtopics.map((subtopic) => <SelectItem key={subtopic.id} value={subtopic.id}>{subtopic.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <RetentionStat label="Retenção atual estimada" value={retention === null ? "—" : formatRetention(retention)} />
          <RetentionStat label="Revisões pendentes" value={String(counts.pending)} />
          <RetentionStat label="Atrasadas" value={String(counts.overdue)} />
          <RetentionStat label="Concluídas · 30 dias" value={String(counts.completed)} />
        </div>

        {chartData.length ? (
          <>
            <div className="mt-4 h-64 min-w-0 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 12, bottom: 4, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" dataKey="time" domain={["dataMin", "dataMax"]} tickFormatter={(value) => fmt(new Date(Number(value)), "dd/MM")} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis domain={[0, 1]} tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <Tooltip labelFormatter={(value) => fmt(new Date(Number(value)), "dd/MM HH:mm")} formatter={(value, name) => [formatRetention(Number(value)), String(name)]} />
                  <ReferenceLine x={now.getTime()} stroke="var(--foreground)" strokeDasharray="4 3" label={{ value: "Hoje", position: "insideTopRight", fontSize: 10 }} />
                  <Line type="monotone" dataKey="withoutReviews" name="Sem revisões futuras" stroke="var(--chart-2)" strokeWidth={2} dot={false} connectNulls />
                  <Line type="monotone" dataKey="withReviews" name="Com revisões programadas" stroke="var(--chart-1)" strokeWidth={2.5} dot={false} connectNulls />
                  {chartData.filter((point) => point.studyEvent && point.withReviews !== null).map((point) => <ReferenceDot key={`study-${point.time}`} x={point.time} y={point.withReviews!} r={4} fill="var(--chart-3)" stroke="var(--background)" />)}
                  {chartData.filter((point) => point.reviewEvent && point.withReviews !== null).map((point) => <ReferenceDot key={`review-${point.time}`} x={point.time} y={point.withReviews!} r={4} fill="var(--success)" stroke="var(--background)" />)}
                  {chartData.filter((point) => point.questionEvent && point.withReviews !== null).map((point) => <ReferenceDot key={`questions-${point.time}`} x={point.time} y={point.withReviews!} r={4} fill="var(--chart-4)" stroke="var(--background)" />)}
                  {chartData.filter((point) => point.projectedEvent && point.withReviews !== null).map((point) => <ReferenceDot key={`projection-${point.time}`} x={point.time} y={point.withReviews!} r={4} fill="var(--warning)" stroke="var(--background)" />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[var(--chart-3)]" />Estudo</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[var(--success)]" />Revisão realizada</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[var(--chart-4)]" />Resultado de questões</span>
              <span><i className="mr-1 inline-block size-2 rounded-full bg-[var(--warning)]" />Revisão projetada</span>
              <span>Próxima revisão: {nextReview ? fmt(new Date(nextReview), "dd/MM HH:mm") : "sem agendamento futuro"}</span>
            </div>
          </>
        ) : <Empty title="Sem histórico válido" text="As estimativas aparecem após um estudo ou revisão registrado para os conteúdos selecionados." />}

        {lowest.length ? <div className="mt-4 rounded-xl border p-3">
          <p className="text-xs font-semibold">Menores retenções estimadas</p>
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {lowest.map(({ target, retention: value }) => <li key={target.key} className="break-words">{target.subjectName} › {target.topicName}{target.subtopicName ? ` › ${target.subtopicName}` : ""} · {formatRetention(value)}</li>)}
          </ul>
        </div> : null}
        <div className="mt-4">
          <Notice>A curva usa R(t) = R0 × 2^(-t/h), com meia-vida ajustada pelo estágio, desempenho e atraso. A projeção com revisões assume 80% de desempenho futuro e não altera seus registros ou agendamentos. A agregação usa média simples; subtópicos com histórico representam o tópico para evitar contar o pai duas vezes. Retenção é uma estimativa matemática, não uma medição da memória.</Notice>
        </div>
      </Panel>

      <Tabs defaultValue="hoje">
        <TabsList className="grid w-full grid-cols-3 rounded-xl">
          <TabsTrigger value="hoje" className="rounded-lg">Hoje ({today.length})</TabsTrigger>
          <TabsTrigger value="proximas" className="rounded-lg">Próximas ({upcoming.length})</TabsTrigger>
          <TabsTrigger value="prioritarias" className="rounded-lg">Com erros ({flagged.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="hoje" className="mt-4">
          <List items={today} empty="Nada para revisar hoje. Conteúdos estudados entram aqui automaticamente após 24 h." />
        </TabsContent>
        <TabsContent value="proximas" className="mt-4">
          <List items={upcoming} empty="Nenhuma revisão nos próximos 14 dias." />
        </TabsContent>
        <TabsContent value="prioritarias" className="mt-4">
          <List items={flagged} empty="Nenhum assunto marcado por erros. Assuntos com menos de 60% de acertos aparecem aqui." />
        </TabsContent>
      </Tabs>

      <Panel title="Intervalos de revisão">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {intervals.map((v, i) => (
            <NumberField
              key={i}
              label={`${i + 1}ª revisão`}
              suffix="dias"
              min={1}
              max={180}
              value={v}
              onChange={(n) => {
                const next = [...intervals];
                next[i] = n;
                setSettings({ reviewIntervals: next });
              }}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setSettings({ reviewIntervals: [...DEFAULT_INTERVALS] })}>Restaurar 1 · 7 · 15 · 30</Button>
        </div>
        <div className="mt-4">
          <Notice>
            Como o desempenho ajusta as revisões: com 80% ou mais de acertos você avança para o próximo intervalo (com 90%
            ou mais, os próximos intervalos ficam 10% maiores); entre 60% e 79% o intervalo atual se repete; abaixo de 60% o assunto volta uma etapa, é
            marcado como prioritário e reaparece no dia seguinte. Errar questões em uma sessão também antecipa a revisão.
          </Notice>
        </div>
      </Panel>
    </div>
  );
}

type ReviewDisplayItem = ReviewItem & { retention: number | null };

function formatRetention(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

function RetentionStat({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl border bg-card p-3"><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-1 font-display text-lg font-bold tabular">{value}</p></div>;
}

function List({ items, empty }: { items: ReviewDisplayItem[]; empty: string }) {
  if (!items.length) return <Empty title="Tudo em dia" text={empty} />;
  return (
    <ul className="space-y-2.5">
      {items.map((r) => <Item key={`${r.subject.id}:${r.topic.id}:${r.subtopic?.id ?? "topic"}`} r={r} />)}
    </ul>
  );
}

function Item({ r }: { r: ReviewDisplayItem }) {
  const reviewTopic = useApp((s) => s.reviewTopic);
  const reviewSubtopic = useApp((s) => s.reviewSubtopic);
  const planStudy = useApp((s) => s.planStudy);
  const blockMin = useApp((s) => s.settings.blockMin);
  const navigate = useNavigate();
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const rate = (acc: number, label: string) => {
    if (r.subtopic) reviewSubtopic(r.subject.id, r.topic.id, r.subtopic.id, acc);
    else reviewTopic(r.subject.id, r.topic.id, acc);
    setDoneMsg(label);
    toast.success("Revisão registrada", { description: `${r.subtopic?.name ?? r.topic.name}: ${label}` });
  };
  return (
    <li className={cn("rounded-2xl border bg-card p-3.5 shadow-card", r.progress.flagged && "border-warning")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{r.subject.name}</p>
          <p className="font-semibold text-foreground">{r.topic.name}{r.subtopic ? ` › ${r.subtopic.name}` : ""}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {stageLabel(r.progress)} · {r.overdueDays > 0 ? <span className="font-semibold text-destructive">atrasada {r.overdueDays} dia(s)</span> : `prevista para ${fmt(r.due, "dd/MM")}`}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Retenção estimada: {r.retention === null ? "—" : formatRetention(r.retention)}</p>
        </div>
        {r.progress.flagged ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-label="Prioritária" /> : null}
      </div>
      {doneMsg ? null : (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">Como foi a revisão?</p>
          <div className="grid grid-cols-3 gap-1.5">
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => rate(40, "errei muito")}>Errei muito</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => rate(70, "parcial")}>Parcial</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => rate(90, "acertei bem")}>Acertei bem</Button>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="w-full rounded-xl"
            onClick={() => {
              planStudy({
                subjectId: r.subject.id,
                topicId: r.topic.id,
                ...(r.subtopic ? { subtopicId: r.subtopic.id, subtopicName: r.subtopic.name } : {}),
                contents: [{ subjectId: r.subject.id, subjectName: r.subject.name, topicId: r.topic.id, topicName: r.topic.name, subtopicId: r.subtopic?.id ?? null, subtopicName: r.subtopic?.name ?? null }],
                kind: "revisao",
                blockId: null,
                minutes: Math.min(30, blockMin),
              });
              void navigate({ to: "/estudar" });
            }}
          >
            <Play /> Revisar no modo estudo (com questões)
          </Button>
        </div>
      )}
    </li>
  );
}
