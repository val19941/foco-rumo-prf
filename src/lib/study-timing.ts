import type { ActiveStudy, StudyPeriod, StudyMode } from './types';

export function studyPeriods(a: ActiveStudy, now: Date): StudyPeriod[] {
  if (!a.startedAt) return [];
  const periods = a.periods ?? [{ mode: 'estudo' as const, startedAt: a.startedAt, endedAt: a.pausedAt }];
  return periods.map(p => ({ ...p, endedAt: p.endedAt ?? a.endedAt ?? now.toISOString() }));
}

export function studyTimes(a: ActiveStudy, now: Date) {
  const totals = { estudo: 0, descanso: 0, interrupcao: 0 };
  for (const p of studyPeriods(a, now)) {
    totals[p.mode] += Math.max(0, new Date(p.endedAt ?? now).getTime() - new Date(p.startedAt).getTime());
  }
  if (!a.periods) {
    totals.estudo = Math.max(0, totals.estudo - a.pausedMs);
    totals.descanso = a.pausedMs + (a.pausedAt ? Math.max(0, now.getTime() - new Date(a.pausedAt).getTime()) : 0);
  }
  return totals;
}

export function changeStudyMode(a: ActiveStudy, mode: StudyMode, now: Date): ActiveStudy {
  if (!a.startedAt || a.endedAt) return a;
  const periods = studyPeriods(a, now);
  if ((a.mode ?? (a.pausedAt ? 'descanso' : 'estudo')) === mode) return a;
  return { ...a, mode, pausedAt: mode === 'estudo' ? null : now.toISOString(),
    interruptions: a.interruptions + (mode === 'interrupcao' ? 1 : 0),
    periods: [...periods, { mode, startedAt: now.toISOString(), endedAt: null }] };
}

export function finishStudy(a: ActiveStudy, now: Date): ActiveStudy {
  return { ...a, periods: studyPeriods(a, now), endedAt: now.toISOString(), pausedAt: now.toISOString() };
}

export function clock(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
}
