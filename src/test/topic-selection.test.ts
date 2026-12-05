import { beforeEach, describe, expect, it } from "vitest";
import { exportData, useApp } from "@/lib/store";
import { buildBackup, parseBackup } from "@/lib/backup";

describe("Subject checklists", () => {
  beforeEach(() => useApp.getState().resetAll());

  it("selects a topic without changing study or review progress", () => {
    const original = useApp.getState().subjects[0]?.topics[0];
    if (!original) throw new Error("Missing initial topic");
    useApp.getState().updateTopic("portugues", original.id, { selected: true });
    const updated = useApp.getState().subjects[0]?.topics[0];
    expect(updated?.selected).toBe(true);
    expect(updated?.learnedAt).toBe(null);
    expect(updated?.nextReview).toBe(null);
    expect(updated?.reviews).toEqual([]);
    useApp.getState().updateTopic("portugues", original.id, { selected: false });
    expect(useApp.getState().subjects[0]?.topics[0]?.selected).toBe(false);
  });

  it("preserves topic and subtopic selections in JSON backup", () => {
    const topic = useApp.getState().subjects[0]?.topics[0];
    const sub = topic?.subtopics[0];
    if (!topic || !sub) throw new Error("Missing initial checklist");
    useApp.getState().updateTopic("portugues", topic.id, { selected: true });
    useApp.getState().toggleSubtopic("portugues", topic.id, sub.id);
    const result = parseBackup(JSON.stringify(buildBackup(exportData(useApp.getState()))));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.subjects[0]?.topics[0]?.selected).toBe(true);
    expect(result.data.subjects[0]?.topics[0]?.subtopics[0]?.done).toBe(true);
  });
});