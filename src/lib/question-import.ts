import type { QuestionImportChannel, QuestionImportReference, StudyContentRef } from "./types";

export interface QuestionImportFingerprint {
  channel: QuestionImportChannel;
  provider: string;
  externalId?: string;
  date: string;
  platform: string;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  contentLabels: Array<{ subject: string; topic: string; subtopic?: string }>;
}

export interface ImportedContentLabel {
  subject: string;
  topic: string;
  subtopic?: string;
}

export type ContentMappingResult =
  | { status: "matched"; label: ImportedContentLabel; content: StudyContentRef }
  | { status: "ambiguous"; label: ImportedContentLabel; options: StudyContentRef[] }
  | { status: "unmatched"; label: ImportedContentLabel };

export interface DeduplicatedImportReference {
  reference: QuestionImportReference;
  duplicate: boolean;
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
}

function hash32(value: string, seed: number): string {
  let hash = seed;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Stable import identity; an external ID is preferred, with a normalized record fingerprint fallback. */
export function createQuestionImportReference(input: QuestionImportFingerprint): QuestionImportReference {
  const provider = normalize(input.provider);
  const externalId = input.externalId?.trim();
  const fingerprint = JSON.stringify({
    date: input.date,
    platform: normalize(input.platform),
    total: input.total,
    correct: input.correct,
    wrong: input.wrong,
    unanswered: input.unanswered,
    contentLabels: input.contentLabels.map((label) => [normalize(label.subject), normalize(label.topic), normalize(label.subtopic ?? "")]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  });
  const dedupKey = externalId
    ? `${input.channel}:${provider}:id:${encodeURIComponent(externalId)}`
    : `${input.channel}:${provider}:fp:${hash32(fingerprint, 0x811c9dc5)}${hash32(fingerprint, 0x9747b28c)}`;
  return { channel: input.channel, provider, ...(externalId ? { externalId } : {}), dedupKey };
}

/** Exact hierarchy matching only. Ambiguous or unknown paths must be resolved by the user during a future import review. */
export function mapImportedContentLabel(label: ImportedContentLabel, available: StudyContentRef[]): ContentMappingResult {
  const subject = normalize(label.subject);
  const topic = normalize(label.topic);
  const subtopic = normalize(label.subtopic ?? "");
  const options = available.filter((content) =>
    normalize(content.subjectName) === subject &&
    normalize(content.topicName) === topic &&
    (!subtopic || normalize(content.subtopicName ?? "") === subtopic),
  );
  if (options.length === 1) return { status: "matched", label, content: options[0]! };
  return options.length ? { status: "ambiguous", label, options } : { status: "unmatched", label };
}

/** Marks known and within-batch duplicates without persisting or importing anything. */
export function markDuplicateQuestionImports(
  references: QuestionImportReference[],
  existing: readonly QuestionImportReference[] = [],
): DeduplicatedImportReference[] {
  const seen = new Set(existing.map((reference) => reference.dedupKey));
  return references.map((reference) => {
    const duplicate = seen.has(reference.dedupKey);
    seen.add(reference.dedupKey);
    return { reference, duplicate };
  });
}
