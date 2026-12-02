import type { AppData } from './types';
import { createDefaultMed, createDefaultSettings, createSeedSubjects } from './seed';

export function freshAccountData(): AppData {
  return { version: 1, subjects: createSeedSubjects(), sessions: [], doses: [], med: createDefaultMed(), plan: null, settings: createDefaultSettings() };
}

export function mergeInitialData(remote: AppData, local: AppData): AppData {
  const union = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter(x => !a.some(y => y.id === x.id))];
  const localEdited = JSON.stringify(local.subjects) !== JSON.stringify(createSeedSubjects());
  return { ...remote, sessions: union(remote.sessions, local.sessions), doses: union(remote.doses, local.doses),
    subjects: localEdited ? union(remote.subjects, local.subjects).map(s => {
      const other = local.subjects.find(x => x.id === s.id);
      return other ? { ...s, topics: union(s.topics, other.topics) } : s;
    }) : remote.subjects,
  };
}

export function needsInitialMerge(local: AppData) {
  return local.sessions.length > 0 || local.doses.length > 0 || JSON.stringify(local.subjects) !== JSON.stringify(createSeedSubjects());
}
