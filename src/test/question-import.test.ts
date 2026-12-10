import { describe, expect, it } from "vitest";
import { freshAccountData } from "@/lib/account-data";
import { buildBackup, parseBackup } from "@/lib/backup";
import { createQuestionImportReference, mapImportedContentLabel, markDuplicateQuestionImports } from "@/lib/question-import";
import type { StudyContentRef } from "@/lib/types";

const label = { subject: "Língua Portuguesa", topic: "Morfologia", subtopic: "Adjetivo" };
const content: StudyContentRef = {
  subjectId: "portugues", subjectName: "Língua Portuguesa", topicId: "morfologia", topicName: "Morfologia",
  subtopicId: "adjetivo", subtopicName: "Adjetivo",
};
const sibling: StudyContentRef = { ...content, subtopicId: "pronome", subtopicName: "Pronome" };

function fingerprint(overrides: Partial<Parameters<typeof createQuestionImportReference>[0]> = {}) {
  return {
    channel: "file" as const, provider: "Plataforma X", date: "2026-12-10", platform: "Plataforma X",
    total: 10, correct: 8, wrong: 1, unanswered: 1, contentLabels: [label], ...overrides,
  };
}

describe("preparação futura da importação de questões", () => {
  it("gera chave estável por ID externo e impressão normalizada sem ID", () => {
    const externalA = createQuestionImportReference(fingerprint({ externalId: "q-123" }));
    const externalB = createQuestionImportReference(fingerprint({ externalId: "q-123", correct: 1 }));
    expect(externalA).toEqual(externalB);
    expect(createQuestionImportReference(fingerprint())).toEqual(createQuestionImportReference(fingerprint({
      provider: " plataforma x ", platform: "PLATAFORMA X", contentLabels: [{ subject: "LINGUA PORTUGUESA", topic: "morfologia", subtopic: "adjetivo" }],
    })));
    expect(createQuestionImportReference(fingerprint()).dedupKey).not.toBe(createQuestionImportReference(fingerprint({ wrong: 2 })).dedupKey);
  });

  it("mapeia caminho hierárquico exato, aponta ambiguidades e mantém conteúdos desconhecidos para revisão", () => {
    expect(mapImportedContentLabel({ subject: "lingua portuguesa", topic: "morfologia", subtopic: "ADJETIVO" }, [content])).toMatchObject({ status: "matched", content });
    expect(mapImportedContentLabel({ subject: "Língua Portuguesa", topic: "Morfologia" }, [content, sibling])).toMatchObject({ status: "ambiguous", options: [content, sibling] });
    expect(mapImportedContentLabel({ subject: "Língua Portuguesa", topic: "Sintaxe", subtopic: "Concordância" }, [content])).toMatchObject({ status: "unmatched", label: { topic: "Sintaxe" } });
  });

  it("marca duplicatas já importadas e repetições dentro do lote", () => {
    const first = createQuestionImportReference(fingerprint({ externalId: "q-1" }));
    const second = createQuestionImportReference(fingerprint({ externalId: "q-2" }));
    expect(markDuplicateQuestionImports([first, second, first], [second]).map((item) => item.duplicate)).toEqual([false, true, true]);
  });

  it("aceita metadados de importação em backup sem exigir esses campos nos registros antigos", () => {
    const account = freshAccountData();
    const reference = createQuestionImportReference(fingerprint({ externalId: "q-backup" }));
    account.questionRecords = [{
      id: "record-imported", date: "2026-12-10", platform: "Plataforma X", total: 10, correct: 8, wrong: 1, unanswered: 1,
      contents: [content], origin: "external", importRef: reference,
      createdAt: "2026-12-10T12:00:00.000Z", updatedAt: "2026-12-10T12:00:00.000Z",
    }];
    expect(parseBackup(JSON.stringify(buildBackup(account))).ok).toBe(true);
    const legacy = freshAccountData();
    const legacyRecord = { ...account.questionRecords[0]!, id: "legacy-record", origin: "manual" as const };
    delete legacyRecord.importRef;
    legacy.questionRecords = [legacyRecord];
    expect(parseBackup(JSON.stringify(buildBackup(legacy))).ok).toBe(true);
  });
});
