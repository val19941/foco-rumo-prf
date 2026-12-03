import { Coffee, Clock, Timer, TriangleAlert } from 'lucide-react';
import { dayKey, fmt } from '@/lib/dates';
import { useNow } from '@/lib/use-now';
import { useApp } from '@/lib/store';
import { clock, studyPeriods, studyTimes } from '@/lib/study-timing';
import type { StudyPeriod } from '@/lib/types';

const labels = { estudo: 'Estudo', descanso: 'Descanso', interrupcao: 'Interrupção' };
export function PeriodList({ periods, now }: { periods: StudyPeriod[]; now: Date }) {
  return <ol className="divide-y text-xs">{periods.map((p, i) => <li key={`${p.startedAt}-${i}`} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${p.mode === 'interrupcao' ? 'text-destructive' : 'text-muted-foreground'}`}>
    <span>{fmt(p.startedAt, 'HH:mm:ss')} – {p.endedAt ? fmt(p.endedAt, 'HH:mm:ss') : 'agora'} · {labels[p.mode]}</span>
    <span className="tabular font-semibold">{clock(new Date(p.endedAt ?? now).getTime() - new Date(p.startedAt).getTime())}</span>
  </li>)}</ol>;
}

export function StudyHistory() {
  const sessions = useApp(s => s.sessions);
  const subjects = useApp(s => s.subjects);
  const sorted = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const days = [...new Set(sorted.map(s => dayKey(new Date(s.startedAt))))];
  return <section className="space-y-4" aria-label="Histórico de estudo">
    <h2 className="text-lg font-semibold">Histórico de estudo</h2>
    {!days.length && <p className="text-sm text-muted-foreground">Nenhuma sessão registrada.</p>}
    {days.map(day => <div key={day} className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">{fmt(`${day}T12:00:00`, 'EEEE, dd/MM/yyyy')}</h3>
      {sorted.filter(s => dayKey(new Date(s.startedAt)) === day).map(s => {
        const subject = subjects.find(x => x.id === s.subjectId);
        const topic = subject?.topics.find(t => t.id === s.topicId);
        const end = s.endedAt ?? new Date(new Date(s.startedAt).getTime() + (s.studyMs ?? s.studiedMin * 60000) + (s.restMs ?? 0) + (s.interruptionMs ?? 0)).toISOString();
        return <article key={s.id} className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h4 className="text-sm font-semibold">{s.subjectName ?? subject?.name ?? 'Estudo livre'}</h4><p className="text-xs text-muted-foreground">{s.topicName ?? topic?.name ?? 'Sem conteúdo específico'}</p></div>
            <span className="flex items-center gap-1 text-xs tabular text-muted-foreground"><Clock className="size-3" />{fmt(s.startedAt, 'HH:mm')} – {fmt(end, 'HH:mm')}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <span className="text-primary"><Timer className="mb-1 size-4" />Estudo<strong className="block tabular">{clock(s.studyMs ?? s.studiedMin * 60000)}</strong></span>
            <span className="text-muted-foreground"><Coffee className="mb-1 size-4" />Descanso<strong className="block tabular">{clock(s.restMs ?? 0)}</strong></span>
            <span className="text-destructive"><TriangleAlert className="mb-1 size-4" />Interrupções ({s.interruptions})<strong className="block tabular">{clock(s.interruptionMs ?? 0)}</strong></span>
          </div>
          {s.periods?.length ? <details className="mt-3"><summary className="cursor-pointer text-xs font-medium">Horários da sessão</summary><PeriodList periods={s.periods} now={new Date(end)} /></details> : <p className="mt-2 text-xs text-muted-foreground">Registro sem detalhamento dos períodos.</p>}
        </article>;
      })}
    </div>)}
  </section>;
}

export function CurrentHistory() {
  const a = useApp(s => s.active);
  const now = useNow(1000);
  const subjects = useApp(s => s.subjects);
  if (!a?.startedAt) return null;
  const date = a.endedAt ? new Date(a.endedAt) : now;
  const subject = subjects.find(s => s.id === a.subjectId);
  const topic = subject?.topics.find(t => t.id === a.topicId);
  const totals = studyTimes(a, date);
  return <section className="space-y-2"><h2 className="text-base font-semibold">Histórico desta sessão · {fmt(a.startedAt, 'dd/MM')}</h2><p className="text-xs text-muted-foreground">{subject?.name ?? 'Estudo livre'}{topic ? ` · ${topic.name}` : ''}</p><PeriodList periods={a.periods ?? studyPeriods(a, date)} now={date} /><p className="text-xs text-muted-foreground">Estudo {clock(totals.estudo)} · descanso {clock(totals.descanso)} · interrupção {clock(totals.interrupcao)}</p></section>;
}
