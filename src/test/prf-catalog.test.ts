import { describe, expect, it } from 'vitest';
import content from '@/lib/prf-content.json';
import { completePrfSubjects } from '@/lib/prf-catalog';
import { createSeedSubjects } from '@/lib/seed';
import { buildBackup, parseBackup } from '@/lib/backup';
import { exportData, useApp } from '@/lib/store';

describe('PRF syllabus completion', () => {
  it('includes all 15 Qconcursos sections, including both alternative languages and geopolitics', () => {
    const subjects = completePrfSubjects([]);
    expect(subjects).toHaveLength(15);
    expect(subjects.map(s => s.id)).toEqual(expect.arrayContaining(['geopolitica', 'ingles', 'espanhol']));
    expect(subjects.reduce((n, s) => n + s.topics.length, 0)).toBe(103);
    for (const section of content) {
      const subject = subjects.find(s => s.id === section.id);
      expect(subject?.topics).toHaveLength(section.topics.length);
      for (const entry of section.topics) {
        expect(subject?.topics.find(t => t.name === entry.name)?.subtopics.map(s => s.name)).toEqual(entry.subtopics.map(s => s.name));
      }
    }
  });

  it('uses the official edital corrections for security and all 39 CONTRAN resolutions', () => {
    const subjects = completePrfSubjects([]);
    const resolutions = subjects.find(s => s.id === 'transito')?.topics[2]?.subtopics.map(s => s.name);
    expect(resolutions).toHaveLength(39);
    expect(resolutions).toEqual(expect.arrayContaining(['Resolução CONTRAN nº 92/1998, exceto os anexos', 'Resolução CONTRAN nº 210/2011', 'Resolução CONTRAN nº 268/2008', 'Resolução CONTRAN nº 292/2008', 'Resolução CONTRAN nº 453/2013', 'Resolução CONTRAN nº 619/2016', 'Resolução CONTRAN nº 723/2018']));
    const security = subjects.find(s => s.id === 'informatica')?.topics[3]?.subtopics;
    expect(security?.[0]?.name).toContain('phishing');
    expect(security?.[1]?.name).toContain('VPN');
  });

  it('preserves existing selections, names, IDs and reviews and is idempotent', () => {
    const subjects = createSeedSubjects();
    const first = subjects[0]?.topics[0];
    const sub = first?.subtopics[0];
    if (!first || !sub) throw new Error('Missing initial topic');
    first.name = 'Meu conteúdo personalizado'; first.selected = true;
    first.learnedAt = '2026-12-01T10:00:00Z'; first.nextReview = '2026-12-08T10:00:00Z'; first.stage = 2;
    first.reviews = [{ date: '2026-12-02T10:00:00Z', accuracy: 85 }]; sub.done = true;
    const original = structuredClone(first);
    const completed = completePrfSubjects(subjects);
    expect(completed[0]?.topics[0]).toEqual(original);
    expect(first).toEqual(original);
    expect(completePrfSubjects(completed)).toEqual(completed);
  });

  it('completes an existing account without touching its sessions, and survives JSON backup', () => {
    useApp.getState().resetAll();
    useApp.setState({ subjects: [{ id: 'portugues', name: 'Língua Portuguesa', importance: 5, difficulty: 3, mastery: 7, topics: [] }] });
    const sessions = useApp.getState().sessions;
    useApp.getState().completePrf();
    expect(useApp.getState().subjects).toHaveLength(15);
    expect(useApp.getState().subjects[0]?.mastery).toBe(7);
    expect(useApp.getState().sessions).toBe(sessions);
    const result = parseBackup(JSON.stringify(buildBackup(exportData(useApp.getState()))));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.subjects).toEqual(useApp.getState().subjects);
  });
});