import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Chips, NumberField } from './kit';
import { StudyContentPicker } from './ContentSelectionTree';
import { appendPlanBlock, KIND_LABEL } from '@/lib/planner';
import { planBlockContentSelectionIds, setPlanBlockContents } from '@/lib/content-selection';
import { fmt, parseDayKey } from '@/lib/dates';
import { useApp } from '@/lib/store';
import type { PlanBlock, SessionKind } from '@/lib/types';

export function PlanEditor({ block, addToPlan, onClose }: { block: PlanBlock; addToPlan?: string; onClose: () => void }) {
  const subjects = useApp(s => s.subjects);
  const [draft, setDraft] = useState(block);
  const [selectedContentIds, setSelectedContentIds] = useState(() => planBlockContentSelectionIds(block, subjects));
  const subject = subjects.find(s => s.id === draft.subjectId);
  const save = () => {
    const state = useApp.getState();
    if (!state.plan || !state.subjects.some(s => s.id === draft.subjectId)) return;
    if (addToPlan !== undefined) {
      if (state.plan.generatedAt !== addToPlan || state.plan.blocks.some(b => b.id === draft.id)) return;
      state.setPlan(appendPlanBlock(state.plan, draft));
    } else {
      state.setPlan({ ...state.plan, blocks: state.plan.blocks.map(b => b.id === draft.id ? draft : b) });
    }
    onClose();
  };
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent><DialogHeader>
    <DialogTitle>{addToPlan !== undefined ? 'Adicionar matéria' : 'Editar bloco'}</DialogTitle>
    <DialogDescription>{fmt(parseDayKey(draft.date), 'EEEE, dd/MM')}</DialogDescription>
  </DialogHeader>
    <label className="text-sm font-medium">Disciplina</label>
    <Select value={draft.subjectId} onValueChange={subjectId => {
      setSelectedContentIds([]);
      setDraft(({ subtopicName: _subtopicName, ...current }) => ({ ...current, subjectId, topicId: null, subtopicId: null, contents: [] }));
    }}><SelectTrigger aria-label="Disciplina do bloco"><SelectValue /></SelectTrigger><SelectContent>{subjects.map(s => <SelectItem value={s.id} key={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
    <label className="text-sm font-medium">Conteúdo</label>
    <StudyContentPicker subjects={subject ? [subject] : []} selectedContentIds={selectedContentIds} onChange={ids => {
      setSelectedContentIds(ids);
      setDraft(current => setPlanBlockContents(current, subjects, ids));
    }} />
    <Chips<SessionKind> value={draft.kind} onChange={kind => setDraft({ ...draft, kind })} options={(['teoria','questoes','revisao'] as const).map(value => ({ value, label: KIND_LABEL[value] }))} />
    <NumberField label="Duração do bloco" suffix="min" min={5} max={180} step={5} value={draft.minutes} onChange={minutes => setDraft({ ...draft, minutes })} />
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={save} disabled={!subject}>{addToPlan !== undefined ? 'Adicionar bloco' : 'Salvar alterações'}</Button></div>
  </DialogContent></Dialog>;
}
