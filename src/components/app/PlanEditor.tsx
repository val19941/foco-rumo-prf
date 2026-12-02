import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Chips, NumberField } from './kit';
import { KIND_LABEL } from '@/lib/planner';
import { useApp } from '@/lib/store';
import type { PlanBlock, SessionKind } from '@/lib/types';

export function PlanEditor({ block, onClose }: { block: PlanBlock; onClose: () => void }) {
  const subjects = useApp(s => s.subjects);
  const [draft, setDraft] = useState(block);
  const subject = subjects.find(s => s.id === draft.subjectId);
  const save = () => {
    const state = useApp.getState();
    if (!state.plan || !subject) return;
    state.setPlan({ ...state.plan, blocks: state.plan.blocks.map(b => b.id === draft.id ? draft : b) });
    onClose();
  };
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent><DialogHeader><DialogTitle>Editar bloco</DialogTitle></DialogHeader>
    <label className="text-sm font-medium">Disciplina</label>
    <Select value={draft.subjectId} onValueChange={subjectId => setDraft({ ...draft, subjectId, topicId: null })}><SelectTrigger aria-label="Disciplina do bloco"><SelectValue /></SelectTrigger><SelectContent>{subjects.map(s => <SelectItem value={s.id} key={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
    <label className="text-sm font-medium">Conteúdo</label>
    <Select value={draft.topicId ?? 'none'} onValueChange={topicId => setDraft({ ...draft, topicId: topicId === 'none' ? null : topicId })}><SelectTrigger aria-label="Conteúdo do bloco"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sem conteúdo específico</SelectItem>{subject?.topics.map(t => <SelectItem value={t.id} key={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
    <Chips<SessionKind> value={draft.kind} onChange={kind => setDraft({ ...draft, kind })} options={(['teoria','questoes','revisao'] as const).map(value => ({ value, label: KIND_LABEL[value] }))} />
    <NumberField label="Duração do bloco" suffix="min" min={5} max={180} step={5} value={draft.minutes} onChange={minutes => setDraft({ ...draft, minutes })} />
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={save} disabled={!subject}>Salvar alterações</Button></div>
  </DialogContent></Dialog>;
}
