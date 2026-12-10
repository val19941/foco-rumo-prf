import type { QuestionPerformanceRecord, StudyContentRef } from "./types";

export const QUESTION_REVIEW_MIN_SAMPLE = 3;
export const QUESTION_REVIEW_PRIOR_ACCURACY = 75;
export const QUESTION_REVIEW_PRIOR_WEIGHT = 12;
export const CONTENT_METRIC_MIN_SAMPLE = 5;

export type QuestionPerformanceDraft = Omit<QuestionPerformanceRecord, "id" | "createdAt" | "updatedAt">;

export interface QuestionPerformanceFilters {
  from?: string;
  to?: string;
  platform?: string;
  contentId?: string;
}

export interface QuestionContentMetric {
  key: string;
  content: StudyContentRef;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  attempted: number;
  accuracy: number | null;
}

export function questionContentKey(content: StudyContentRef): string {
  return `${content.subjectId}:${content.topicId}:${content.subtopicId ?? "topic"}`;
}

export function validateQuestionPerformance(input: QuestionPerformanceDraft): string | null {
  const date = new Date(`${input.date}T12:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.date)
    return "Informe uma data válida.";
  if (!input.platform.trim()) return "Informe a plataforma.";
  const quantities = [input.total, input.correct, input.wrong, input.unanswered];
  if (quantities.some((value) => !Number.isInteger(value) || value < 0)) return "As quantidades devem ser números inteiros não negativos.";
  if (input.total < 1) return "Informe ao menos uma questão.";
  if (input.correct + input.wrong + input.unanswered !== input.total) return "Acertos, erros e não respondidas devem somar o total de questões.";
  if (!input.contents.length) return "Selecione ao menos um conteúdo.";
  return null;
}

export function questionAccuracy(record: Pick<QuestionPerformanceRecord, "correct" | "wrong">): number | null {
  const attempted = record.correct + record.wrong;
  return attempted ? (record.correct / attempted) * 100 : null;
}

/**
 * Para n questões respondidas, usa 75% + (observado - 75%)·n/(n+12).
 * Resultados individuais com n >= 3 atualizam a revisão; amostras agregadas
 * por vários conteúdos permanecem apenas nas métricas gerais. O intervalo
 * continua usando os limiares existentes em review.ts (80/60%).
 */
export function dampenedQuestionAccuracy(accuracy: number, sampleSize: number): number {
  const observed = Math.max(0, Math.min(100, accuracy));
  const count = Math.max(0, sampleSize);
  const weight = count / (count + QUESTION_REVIEW_PRIOR_WEIGHT);
  return QUESTION_REVIEW_PRIOR_ACCURACY + (observed - QUESTION_REVIEW_PRIOR_ACCURACY) * weight;
}

export function performanceContentMetrics(
  records: QuestionPerformanceRecord[],
  contentIdByKey: ReadonlyMap<string, string>,
): QuestionContentMetric[] {
  const metrics = new Map<string, QuestionContentMetric>();
  // Multi-content totals stay aggregate-only; no score is spread over its selected leaves.
  for (const record of records) {
    if (record.contents.length !== 1) continue;
    const content = record.contents[0]!;
    const key = questionContentKey(content);
    const metricKey = contentIdByKey.get(key) ?? key;
    const current = metrics.get(metricKey) ?? { key: metricKey, content, total: 0, correct: 0, wrong: 0, unanswered: 0, attempted: 0, accuracy: null };
    current.total += record.total;
    current.correct += record.correct;
    current.wrong += record.wrong;
    current.unanswered += record.unanswered;
    current.attempted += record.correct + record.wrong;
    current.accuracy = current.attempted ? current.correct / current.attempted * 100 : null;
    metrics.set(metricKey, current);
  }
  return [...metrics.values()];
}

export function filterQuestionRecords(
  records: QuestionPerformanceRecord[],
  filters: QuestionPerformanceFilters,
  contentIdByKey: ReadonlyMap<string, string>,
): QuestionPerformanceRecord[] {
  return records.filter((record) => {
    if (filters.from && record.date < filters.from) return false;
    if (filters.to && record.date > filters.to) return false;
    if (filters.platform && record.platform !== filters.platform) return false;
    if (filters.contentId) {
      if (record.contents.length !== 1) return false;
      if ((contentIdByKey.get(questionContentKey(record.contents[0]!)) ?? questionContentKey(record.contents[0]!)) !== filters.contentId) return false;
    }
    return true;
  });
}

export function questionPerformanceSummary(records: QuestionPerformanceRecord[]) {
  const total = records.reduce((sum, record) => sum + record.total, 0);
  const correct = records.reduce((sum, record) => sum + record.correct, 0);
  const wrong = records.reduce((sum, record) => sum + record.wrong, 0);
  const unanswered = records.reduce((sum, record) => sum + record.unanswered, 0);
  const attempted = correct + wrong;
  return { records: records.length, total, attempted, correct, wrong, unanswered, accuracy: attempted ? correct / attempted * 100 : null };
}

export function questionPerformanceEvolution(records: QuestionPerformanceRecord[]) {
  const byDate = new Map<string, { date: string; correct: number; wrong: number; unanswered: number; attempted: number; accuracy: number | null }>();
  for (const record of records) {
    const item = byDate.get(record.date) ?? { date: record.date, correct: 0, wrong: 0, unanswered: 0, attempted: 0, accuracy: null };
    item.correct += record.correct;
    item.wrong += record.wrong;
    item.unanswered += record.unanswered;
    item.attempted += record.correct + record.wrong;
    item.accuracy = item.attempted ? item.correct / item.attempted * 100 : null;
    byDate.set(record.date, item);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
