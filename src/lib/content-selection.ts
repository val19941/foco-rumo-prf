import type { ID, PlanBlock, StudyContentRef, Subject } from "./types";

export interface SelectableContent {
  id: ID;
  subjectId: ID;
  topicId: ID;
  topicName: string;
  subtopicId: ID | null;
  subtopicName: string | null;
}

export type SelectionState = boolean | "indeterminate";

export function listSelectableContents(subjects: Subject[]): SelectableContent[] {
  return subjects.flatMap((subject) => subject.topics.flatMap<SelectableContent>((topic) =>
    topic.subtopics.length
      ? topic.subtopics.map((subtopic) => ({
          id: subtopic.catalogId ?? subtopic.id,
          subjectId: subject.id,
          topicId: topic.id,
          topicName: topic.name,
          subtopicId: subtopic.id,
          subtopicName: subtopic.name,
        }))
      : [{
          id: topic.catalogId ?? topic.id,
          subjectId: subject.id,
          topicId: topic.id,
          topicName: topic.name,
          subtopicId: null,
          subtopicName: null,
        }],
  ));
}

export function effectiveContentSelection(subjects: Subject[], selectedContentIds?: ID[]): Set<ID> {
  const available = listSelectableContents(subjects);
  if (selectedContentIds === undefined) return new Set(available.map((content) => content.id));
  const selected = new Set(selectedContentIds);
  return new Set(available.filter((content) => selected.has(content.id) || selected.has(content.subtopicId ?? content.topicId)).map((content) => content.id));
}

export function contentIdsForTarget(
  subjects: Subject[],
  target: { subjectId: ID | null; topicId: ID | null; subtopicId?: ID | null },
): ID[] {
  const contents = listSelectableContents(subjects);
  if (target.subtopicId) {
    const exact = contents.find((content) => content.subtopicId === target.subtopicId && (!target.subjectId || content.subjectId === target.subjectId));
    if (exact) return [exact.id];
    return [target.subtopicId];
  }
  if (!target.topicId) return [];
  const topicContents = contents.filter((content) =>
    content.topicId === target.topicId && (!target.subjectId || content.subjectId === target.subjectId),
  );
  return topicContents.length ? topicContents.map((content) => content.id) : [target.topicId];
}

export function studyContentRefs(subjects: Subject[], selectedContentIds: ID[]): StudyContentRef[] {
  const selected = effectiveContentSelection(subjects, selectedContentIds);
  const subjectsById = new Map(subjects.map((subject) => [subject.id, subject]));
  return listSelectableContents(subjects)
    .filter((content) => selected.has(content.id))
    .flatMap((content) => {
      const subject = subjectsById.get(content.subjectId);
      if (!subject) return [];
      return [{
        subjectId: subject.id,
        subjectName: subject.name,
        topicId: content.topicId,
        topicName: content.topicName,
        subtopicId: content.subtopicId,
        subtopicName: content.subtopicName,
      }];
    });
}

export function planBlockContentSelectionIds(block: PlanBlock, subjects: Subject[]): ID[] {
  if (block.contents?.length) {
    const available = listSelectableContents(subjects);
    return block.contents.map((content) => available.find((item) =>
      item.subjectId === content.subjectId && item.topicId === content.topicId && item.subtopicId === content.subtopicId,
    )?.id ?? content.subtopicId ?? content.topicId);
  }
  return contentIdsForTarget(subjects, block);
}

export function setPlanBlockContents(block: PlanBlock, subjects: Subject[], selectedContentIds: ID[]): PlanBlock {
  const subject = subjects.find((item) => item.id === block.subjectId);
  const contents = subject ? studyContentRefs([subject], selectedContentIds) : [];
  const primary = contents[0];
  const updated: PlanBlock = {
    ...block,
    topicId: primary?.topicId ?? null,
    subtopicId: primary?.subtopicId ?? null,
    contents,
  };
  if (primary?.subtopicName) updated.subtopicName = primary.subtopicName;
  else delete updated.subtopicName;
  return updated;
}

export function selectionState(ids: ID[], selected: ReadonlySet<ID>): SelectionState {
  const count = ids.reduce((total, id) => total + Number(selected.has(id)), 0);
  return count === 0 ? false : count === ids.length ? true : "indeterminate";
}

export function setSelectionBranch(selected: ReadonlySet<ID>, ids: ID[], checked: boolean): Set<ID> {
  const next = new Set(selected);
  for (const id of ids) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  return next;
}

/** Adds selected leaf content to prebuilt blocks without changing their dates, order, duration, or discipline quotas. */
export function assignSelectedContent(
  blocks: PlanBlock[],
  subjects: Subject[],
  selectedContentIds?: ID[],
): PlanBlock[] {
  const selected = effectiveContentSelection(subjects, selectedContentIds);
  const contentsBySubject = new Map<ID, SelectableContent[]>();
  for (const content of listSelectableContents(subjects)) {
    if (!selected.has(content.id)) continue;
    const values = contentsBySubject.get(content.subjectId) ?? [];
    values.push(content);
    contentsBySubject.set(content.subjectId, values);
  }

  const cursors = new Map<string, number>();
  return blocks.map((block) => {
    const available = contentsBySubject.get(block.subjectId) ?? [];
    const matchingTopic = available.filter((content) => content.topicId === block.topicId);
    const candidates = matchingTopic.length ? matchingTopic : available;
    if (!candidates.length) return { ...block, topicId: null, subtopicId: null };

    const cursorKey = matchingTopic.length ? `${block.subjectId}:${block.topicId ?? ""}` : block.subjectId;
    const cursor = cursors.get(cursorKey) ?? 0;
    const content = candidates[cursor % candidates.length]!;
    cursors.set(cursorKey, cursor + 1);
    const assigned: PlanBlock = { ...block, topicId: content.topicId };
    if (content.subtopicId) {
      assigned.subtopicId = content.subtopicId;
      if (content.subtopicName) assigned.subtopicName = content.subtopicName;
    } else {
      assigned.subtopicId = null;
      delete assigned.subtopicName;
    }
    return assigned;
  });
}
