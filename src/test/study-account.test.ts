import { describe, expect, it } from 'vitest';
import { changeStudyMode, finishStudy, studyTimes } from '@/lib/study-timing';
import { generateWeekPlan } from '@/lib/planner';
import { freshAccountData, mergeInitialData } from '@/lib/account-data';
import { parseBackup, buildBackup } from '@/lib/backup';
import type { ActiveStudy } from '@/lib/types';

function active(): ActiveStudy {
  return { subjectId: 'portugues', topicId: null, kind: 'teoria', blockId: null, preparedAt: '2026-12-01T10:00:00Z', startedAt: '2026-12-01T10:00:00Z', pausedAt: null, pausedMs: 0, interruptions: 0, targetMin: 50, mode: 'estudo', periods: [{ mode: 'estudo', startedAt: '2026-12-01T10:00:00Z', endedAt: null }] };
}
const time = (minutes: number) => new Date(Date.parse('2026-12-01T10:00:00Z') + minutes * 60000);

describe('Tempos separados', () => {
  it('desconta descanso do estudo e mede o descanso ao vivo', () => {
    const a = changeStudyMode(active(), 'descanso', time(20));
    expect(studyTimes(a, time(25))).toEqual({ estudo: 1200000, descanso: 300000, interrupcao: 0 });
  });
  it('mede interrupção separadamente e só conta uma entrada', () => {
    const a = changeStudyMode(active(), 'interrupcao', time(10));
    const repeated = changeStudyMode(a, 'interrupcao', time(12));
    expect(repeated.interruptions).toBe(1);
    expect(studyTimes(repeated, time(15))).toEqual({ estudo: 600000, descanso: 0, interrupcao: 300000 });
  });
  it('retoma estudo sem somar descanso ou interrupção', () => {
    let a = changeStudyMode(active(), 'descanso', time(20));
    a = changeStudyMode(a, 'interrupcao', time(25));
    a = changeStudyMode(a, 'estudo', time(28));
    expect(studyTimes(a, time(40))).toEqual({ estudo: 1920000, descanso: 300000, interrupcao: 180000 });
  });
  it('finalizar congela os tempos antes do diário', () => {
    const a = finishStudy(changeStudyMode(active(), 'descanso', time(20)), time(25));
    expect(studyTimes(a, time(55))).toEqual({ estudo: 1200000, descanso: 300000, interrupcao: 0 });
  });
});

describe('Matérias por dia', () => {
  it('distribui exatamente duas matérias em cada dia com quatro blocos', () => {
    const data = freshAccountData(); const start = time(0); let n = 0;
    const blocks = generateWeekPlan({ subjects: data.subjects, sessions: [], settings: { availability: [240,240,240,240,240,240,240], blockMin: 60, subjectsPerDay: [2,2,2,2,2,2,2] }, adjustments: {}, now: start, start, idFactory: () => String(n++) });
    expect(blocks).toHaveLength(28);
    for (const day of new Set(blocks.map(b => b.date))) expect(new Set(blocks.filter(b => b.date === day).map(b => b.subjectId)).size).toBe(2);
  });
  it('usa as matérias escolhidas e preserva todos os blocos disponíveis', () => {
    const data = freshAccountData(); const start = time(0); let n = 0;
    const blocks = generateWeekPlan({ subjects: data.subjects, sessions: [], settings: { availability: [240,240,240,240,240,240,240], blockMin: 60, subjectsPerDay: [2,2,2,2,2,2,2], dailySubjects: { [String(start.getDay())]: ['portugues','transito'] } }, adjustments: {}, now: start, start, days: 1, idFactory: () => String(n++) });
    expect(blocks).toHaveLength(4);
    expect([...new Set(blocks.map(b => b.subjectId))].sort()).toEqual(['portugues','transito']);
  });
  it('respeita cotas semanais por prioridade com a configuração padrão de matérias por dia', () => {
    const data = freshAccountData(); const start = time(0); let n = 0;
    const subjects = data.subjects.slice(0, 5).map((subject, index) => ({
      ...subject,
      importance: index === 0 ? 5 : 1,
      difficulty: index === 0 ? 5 : 1,
      mastery: index === 0 ? 0 : 10,
      topics: index === 0 ? [] : subject.topics.map(topic => ({ ...topic, lastReview: start.toISOString() })),
    }));
    const blocks = generateWeekPlan({
      subjects,
      sessions: [],
      settings: { ...data.settings, availability: [240,240,240,240,240,240,240], blockMin: 60 },
      adjustments: {},
      now: start,
      start,
      idFactory: () => String(n++),
    });
    const counts = new Map<string, number>();
    for (const block of blocks) counts.set(block.subjectId, (counts.get(block.subjectId) ?? 0) + 1);
    expect(blocks).toHaveLength(28);
    for (const day of new Set(blocks.map(block => block.date))) {
      const dayBlocks = blocks.filter(block => block.date === day);
      expect(new Set(dayBlocks.map(block => block.subjectId)).size).toBe(3);
      for (let i = 1; i < dayBlocks.length; i++) expect(dayBlocks[i]!.subjectId).not.toBe(dayBlocks[i - 1]!.subjectId);
    }
    expect(counts.get(subjects[0]!.id)).toBeGreaterThan(Math.min(...counts.values()));
  });
  it('mantém as cotas prioritárias e preenche a semana quando há poucas disciplinas', () => {
    const data = freshAccountData(); const start = time(0); let n = 0;
    const subjects = data.subjects.slice(0, 3).map((subject, index) => ({
      ...subject,
      importance: index === 0 ? 5 : 1,
      difficulty: index === 0 ? 5 : 1,
      mastery: index === 0 ? 0 : 10,
      topics: index === 0 ? [] : subject.topics.map(topic => ({ ...topic, lastReview: start.toISOString() })),
    }));
    const blocks = generateWeekPlan({
      subjects,
      sessions: [],
      settings: { ...data.settings, availability: [240,240,240,240,240,240,240], blockMin: 60 },
      adjustments: {},
      now: start,
      start,
      idFactory: () => String(n++),
    });
    const counts = new Map<string, number>();
    for (const block of blocks) counts.set(block.subjectId, (counts.get(block.subjectId) ?? 0) + 1);
    expect(blocks).toHaveLength(28);
    expect([...counts.keys()].sort()).toEqual(subjects.map(subject => subject.id).sort());
    expect(counts.get(subjects[0]!.id)).toBeGreaterThan(Math.max(counts.get(subjects[1]!.id) ?? 0, counts.get(subjects[2]!.id) ?? 0));
    for (const day of new Set(blocks.map(block => block.date))) {
      const dayBlocks = blocks.filter(block => block.date === day);
      expect(dayBlocks.every(block => block.subjectId !== null)).toBe(true);
      expect(new Set(dayBlocks.map(block => block.subjectId)).size).toBe(3);
    }
  });
  it('usa as disciplinas disponíveis quando há menos do que a meta diária', () => {
    const data = freshAccountData(); const start = time(0); let n = 0;
    const blocks = generateWeekPlan({
      subjects: data.subjects.slice(0, 2),
      sessions: [],
      settings: { ...data.settings, availability: [240,240,240,240,240,240,240], blockMin: 60 },
      adjustments: {},
      now: start,
      start,
      days: 1,
      idFactory: () => String(n++),
    });
    expect(blocks).toHaveLength(4);
    expect(new Set(blocks.map(block => block.subjectId)).size).toBe(2);
  });
});

describe('Conta e backup', () => {
  it('envia os registros locais sem duplicar registros já presentes na conta', () => {
    const remote = freshAccountData(); const local = freshAccountData();
    remote.doses = [{ id: 'shared', takenAt: time(0).toISOString(), note: '' }];
    local.doses = [...remote.doses, { id: 'new', takenAt: time(10).toISOString(), note: '' }];
    expect(mergeInitialData(remote, local).doses.map(d => d.id)).toEqual(['shared','new']);
  });
  it('backup mantém os tempos separados e os horários dos períodos', () => {
    const data = freshAccountData();
    data.sessions = [{ id: 's', startedAt: time(0).toISOString(), endedAt: time(25).toISOString(), subjectId: 'portugues', topicId: null, kind: 'teoria', studiedMin: 20, studyMs: 1200000, restMs: 300000, interruptionMs: 0, interruptions: 0, startDelayMin: 0, questions: 0, correct: 0, sleep: 5, anxiety: 5, fatigue: 5, notes: '', diary: { easeStart: 5, attention: 5, distractions: 0, source: 'nenhuma', comprehension: 5, recall: 5, finishDifficulty: 5, energy: 5, focusQuality: 5 }, periods: [{ mode: 'descanso', startedAt: time(20).toISOString(), endedAt: time(25).toISOString() }] }];
    const result = parseBackup(JSON.stringify(buildBackup(data)));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.sessions[0]?.restMs).toBe(300000);
    expect(result.data.sessions[0]?.periods?.[0]?.endedAt).toBe(time(25).toISOString());
  });
});
