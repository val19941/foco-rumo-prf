import { describe, expect, it } from "vitest";
import { groupStudyContentLines } from "@/components/app/StudyHistory";
import type { StudyContentRef } from "@/lib/types";

const item = (topicId: string, topicName: string, subtopicId: string, subtopicName: string, subjectId = "portugues", subjectName = "Língua Portuguesa"): StudyContentRef => ({
  subjectId,
  subjectName,
  topicId,
  topicName,
  subtopicId,
  subtopicName,
});

describe("formatação dos conteúdos no histórico", () => {
  it("agrupa subtópicos por disciplina e tópico, separa tópicos em linhas e remove duplicidades", () => {
    const contents = [
      item("classes", "Classe de palavras", "adjetivo", "Adjetivo"),
      item("classes", "Classe de palavras", "pronome", "Pronome"),
      item("classes", "Classe de palavras", "adjetivo", "Adjetivo"),
      item("sintaxe", "Sintaxe", "concordancia", "Concordância verbal"),
      item("sintaxe", "Sintaxe", "regencia", "Regência nominal"),
      item("ctb", "CTB", "sinalizacao", "Sinalização", "transito", "Legislação de Trânsito"),
    ];

    expect(groupStudyContentLines(contents, "Língua Portuguesa")).toEqual([
      "Classe de palavras > Adjetivo, Pronome",
      "Sintaxe > Concordância verbal, Regência nominal",
      "Legislação de Trânsito",
      "CTB > Sinalização",
    ]);
  });
});
