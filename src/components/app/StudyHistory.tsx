import { Coffee, Clock, Timer, TriangleAlert } from 'lucide-react';
import { dayKey, fmt } from '@/lib/dates';
import { REVIEW_MODALITY_LABEL } from '@/lib/review';
import { useNow } from '@/lib/use-now';
import { useApp } from '@/lib/store';
import { clock, studyPeriods, studyTimes } from '@/lib/study-timing';
import type { StudyContentRef, StudyPeriod } from '@/lib/types';

const labels = { estudo: 'Estudo', descanso: 'Descanso', interrupcao: 'Interrupção' };

export function groupStudyContentLines(contents: readonly StudyContentRef[], headingSubjectName?: string): string[] {
  const subjects = new Map<string, { name: string; topics: Map<string, { name: string; subtopics: Map<string, string> }> }>();
  for (const content of contents) {
    let subject = subjects.get(content.subjectId);
    if (!subject) {
      subject = { name: content.subjectName, topics: new Map() };
      subjects.set(content.subjectId, subject);
    }
    let topic = subject.topics.get(content.topicId);
    if (!topic) {
      topic = { name: content.topicName, subtopics: new Map() };
      subject.topics.set(content.topicId, topic);
    }
    if (content.subtopicName) topic.subtopics.set(content.subtopicId ?? content.subtopicName, content.subtopicName);
  }

  const lines: string[] = [];
  for (const subject of subjects.values()) {
    if (subject.name !== headingSubjectName) lines.push(subject.name);
    for (const topic of subject.topics.values()) {
      const names = [...topic.subtopics.values()];
      lines.push(`${topic.name}${names.length ? ` > ${names.join(', ')}` : ''}`);
    }
  }
  return lines;
}

function legacyContentLine(topicName?: string, subtopicName?: string): string {
  return [topicName, subtopicName].filter(Boolean).join(' > ') || 'Sem conteúdo específico';
}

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
        const headingSubjectName = s.subjectName ?? subject?.name ?? 'Estudo livre';
        const contentLines = s.contents?.length
          ? groupStudyContentLines(s.contents, headingSubjectName)
          : [legacyContentLine(s.topicName ?? topic?.name, s.subtopicName)];
        const end = s.endedAt ?? new Date(new Date(s.startedAt).getTime() + (s.studyMs ?? s.studiedMin * 60000) + (s.restMs ?? 0) + (s.interruptionMs ?? 0)).toISOString();
        return <article key={s.id} className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h4 className="text-sm font-semibold">{headingSubjectName}</h4><div className="break-words text-xs text-muted-foreground">{contentLines.map((line, index) => <span className="block" key={`${line}-${index}`}>{line}</span>)}</div></div>
            <span className="flex items-center gap-1 text-xs tabular text-muted-foreground"><Clock className="size-3" />{fmt(s.startedAt, 'HH:mm')} – {fmt(end, 'HH:mm')}</span>
          </div>
          {s.kind === 'revisao' && <p className="mt-1 text-xs text-muted-foreground">{s.reviewModality ? REVIEW_MODALITY_LABEL[s.reviewModality] : 'Revisão'}</p>}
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
  const contentLines = a.contents?.length
    ? groupStudyContentLines(a.contents)
    : [[subject?.name ?? 'Estudo livre', topic?.name, a.subtopicName].filter(Boolean).join(' › ') || 'Sem conteúdo específico'];
  const totals = studyTimes(a, date);
  return <section className="space-y-2"><h2 className="text-base font-semibold">Histórico desta sessão · {fmt(a.startedAt, 'dd/MM')}</h2><div className="break-words text-xs text-muted-foreground">{contentLines.map((line, index) => <span className="block" key={`${line}-${index}`}>{line}</span>)}</div><PeriodList periods={a.periods ?? studyPeriods(a, date)} now={date} /><p className="text-xs text-muted-foreground">Estudo {clock(totals.estudo)} · descanso {clock(totals.descanso)} · interrupção {clock(totals.interrupcao)}</p></section>;
}
