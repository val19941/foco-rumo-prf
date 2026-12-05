import content from './prf-content.json';
import type { Subject, Topic } from './types';

export const PRF_GUIDE_URL = 'https://www.qconcursos.com/questoes-de-concursos/guias/prf-2021-policial-rodoviario-federal-edital-n-1-1850';
export const PRF_EDITAL_URL = 'https://cdn.cebraspe.org.br/concursos/prf_21/arquivos/ED_1_PRF_2021_ABERTURA.PDF';
const normalize = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Add verified syllabus content without replacing IDs, edits, selections or review progress. */
export function completePrfSubjects(existing: Subject[]): Subject[] {
  const result = existing.map(subject => ({ ...subject, topics: [...subject.topics] }));
  for (const source of content) {
    let subject = result.find(s => s.id === source.id || normalize(s.name) === normalize(source.name));
    if (!subject) {
      subject = { id: source.id, name: source.name, importance: 3, difficulty: 3, mastery: 3, topics: [] };
      result.push(subject);
    }
    for (const item of source.topics) {
      const id = `prf2021-${source.id}-${item.number}`;
      const index = subject.topics.findIndex(t => t.id === id || t.id === item.legacyId || normalize(t.name) === normalize(item.name));
      const previous = index >= 0 ? subject.topics[index] : undefined;
      const topic: Topic = previous ? { ...previous, subtopics: [...previous.subtopics] } : {
        id, name: item.name, subtopics: [], learnedAt: null, stage: 0, ease: 1,
        lastReview: null, nextReview: null, flagged: false, reviews: [],
      };
      const entries = previous && normalize(previous.name) !== normalize(item.name)
        ? [{ number: 'root', name: item.name }, ...item.subtopics] : item.subtopics;
      for (const entry of entries) {
        const subId = `${id}-s${entry.number}`;
        if (!topic.subtopics.some(s => s.id === subId || normalize(s.name) === normalize(entry.name))) {
          topic.subtopics.push({ id: subId, name: entry.name, done: false });
        }
      }
      if (index >= 0) subject.topics[index] = topic;
      else subject.topics.push(topic);
    }
  }
  return result;
}