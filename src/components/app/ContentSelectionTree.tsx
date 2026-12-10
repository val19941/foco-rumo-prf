import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Panel } from "@/components/app/kit";
import { effectiveContentSelection, listSelectableContents, selectionState, setSelectionBranch } from "@/lib/content-selection";
import type { ID, Subject } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ContentSelectionTree({
  subjects,
  selectedContentIds,
  onChange,
  compact = false,
}: {
  subjects: Subject[];
  selectedContentIds?: ID[] | undefined;
  onChange: (ids: ID[]) => void;
  compact?: boolean;
}) {
  const contents = useMemo(() => listSelectableContents(subjects), [subjects]);
  const selected = useMemo(() => effectiveContentSelection(subjects, selectedContentIds), [subjects, selectedContentIds]);
  const [expanded, setExpanded] = useState<Set<ID>>(() => new Set());
  const setBranch = (ids: ID[], checked: boolean) => onChange([...setSelectionBranch(selected, ids, checked)]);
  const toggleExpanded = (id: ID) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const selectedCount = contents.filter((content) => selected.has(content.id)).length;

  return (
    <Panel {...(compact ? { className: "border-0 p-0 shadow-none" } : { title: "Conteúdos do planejamento" })}>
      <p className="mb-3 text-sm text-muted-foreground">
        {compact ? "Marque um ou mais conteúdos para registrar nesta sessão." : "Marque os conteúdos que poderão ocupar os blocos. A seleção fica salva e vale na próxima geração; ela não altera o progresso nem o cronograma atual. Se uma disciplina ficar sem conteúdo marcado, seus blocos continuam reservados pela distribuição atual e aparecem sem tópico específico."}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="min-h-10 rounded-lg border px-3 text-xs font-medium hover:bg-muted" onClick={() => onChange(contents.map((content) => content.id))}>
          Selecionar todos
        </button>
        <button type="button" className="min-h-10 rounded-lg border px-3 text-xs font-medium hover:bg-muted" onClick={() => onChange([])}>
          Limpar seleção
        </button>
        <span className="flex min-h-10 items-center text-xs text-muted-foreground" aria-live="polite">
          {selectedCount} de {contents.length} conteúdos selecionados
        </span>
      </div>
      <ul className="space-y-2">
        {subjects.map((subject) => {
          const subjectItems = contents.filter((content) => content.subjectId === subject.id);
          const subjectIds = subjectItems.map((content) => content.id);
          const isExpanded = expanded.has(subject.id);
          const count = subjectIds.filter((id) => selected.has(id)).length;
          return (
            <li key={subject.id} className="rounded-xl border">
              <div className="flex min-h-12 items-center gap-2 p-2">
                <button
                  type="button"
                  aria-label={`${isExpanded ? "Recolher" : "Expandir"} ${subject.name}`}
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpanded(subject.id)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isExpanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                </button>
                <Checkbox
                  aria-label={`Selecionar todos os conteúdos de ${subject.name}`}
                  checked={selectionState(subjectIds, selected)}
                  disabled={!subjectIds.length}
                  onCheckedChange={(value) => setBranch(subjectIds, value === true)}
                  className="size-5"
                />
                <button type="button" onClick={() => toggleExpanded(subject.id)} className="min-w-0 flex-1 py-1 text-left">
                  <span className="block break-words text-sm font-semibold">{subject.name}</span>
                </button>
                <span className="shrink-0 text-xs tabular text-muted-foreground">{count}/{subjectIds.length}</span>
              </div>
              {isExpanded ? (
                <ul className="space-y-1 border-t px-2 py-2 sm:pl-10">
                  {subject.topics.map((topic) => {
                    const topicItems = subjectItems.filter((content) => content.topicId === topic.id);
                    const topicIds = topicItems.map((content) => content.id);
                    const topicExpanded = expanded.has(topic.id);
                    const topicCount = topicIds.filter((id) => selected.has(id)).length;
                    const hasSubtopics = topic.subtopics.length > 0;
                    return (
                      <li key={topic.id} className="rounded-lg bg-muted/40">
                        <div className="flex min-h-11 items-center gap-2 px-2">
                          {hasSubtopics ? (
                            <button
                              type="button"
                              aria-label={`${topicExpanded ? "Recolher" : "Expandir"} ${topic.name}`}
                              aria-expanded={topicExpanded}
                              onClick={() => toggleExpanded(topic.id)}
                              className="grid h-9 w-8 shrink-0 place-items-center rounded-md hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {topicExpanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                            </button>
                          ) : <span className="w-8 shrink-0" />}
                          <Checkbox
                            aria-label={`Selecionar todos os subtópicos de ${topic.name}`}
                            checked={selectionState(topicIds, selected)}
                            disabled={!topicIds.length}
                            onCheckedChange={(value) => setBranch(topicIds, value === true)}
                            className="size-5"
                          />
                          <button type="button" onClick={() => hasSubtopics && toggleExpanded(topic.id)} className={cn("min-w-0 flex-1 py-1 text-left", !hasSubtopics && "cursor-default")}>
                            <span className="block break-words text-sm">{topic.name}</span>
                          </button>
                          <span className="shrink-0 text-xs tabular text-muted-foreground">{topicCount}/{topicIds.length}</span>
                        </div>
                        {hasSubtopics && topicExpanded ? (
                          <ul className="space-y-1 border-t px-2 py-2 sm:ml-10">
                            {topic.subtopics.map((subtopic) => {
                              const item = topicItems.find((content) => content.subtopicId === subtopic.id);
                              if (!item) return null;
                              return (
                                <li key={item.id} className="flex min-h-10 items-center gap-3 rounded-md px-2">
                                  <Checkbox
                                    aria-label={`Selecionar subtópico ${subtopic.name}`}
                                    checked={selected.has(item.id)}
                                    onCheckedChange={(value) => setBranch([item.id], value === true)}
                                    className="size-5"
                                  />
                                  <span className="min-w-0 break-words text-sm">{subtopic.name}</span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function StudyContentPicker({
  subjects,
  selectedContentIds,
  onChange,
}: {
  subjects: Subject[];
  selectedContentIds: ID[];
  onChange: (ids: ID[]) => void;
}) {
  const contents = listSelectableContents(subjects);
  const selected = effectiveContentSelection(subjects, selectedContentIds);
  const selectedItems = contents.filter((content) => selected.has(content.id));
  const summary = selectedItems.length === 1
    ? [subjects.find((subject) => subject.id === selectedItems[0]?.subjectId)?.name, selectedItems[0]?.topicName, selectedItems[0]?.subtopicName].filter(Boolean).join(" › ")
    : selectedItems.length
      ? `${selectedItems.length} conteúdos selecionados`
      : "Selecionar conteúdos";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="h-11 w-full justify-between rounded-xl font-normal" aria-label={`Conteúdos da sessão: ${summary}`}>
          <span className="min-w-0 truncate text-left">{summary}</span>
          <ChevronDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[min(75vh,34rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto p-2 sm:w-[var(--radix-popover-trigger-width)]">
        <ContentSelectionTree subjects={subjects} selectedContentIds={selectedContentIds} onChange={onChange} compact />
      </PopoverContent>
    </Popover>
  );
}
