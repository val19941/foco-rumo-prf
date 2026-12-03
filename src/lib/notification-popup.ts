import { create } from 'zustand';
export interface PopupNotice { id: number; title: string; body: string; url: string; time: string }
export const useNotificationPopup = create<{ notices: PopupNotice[]; add: (notice: Omit<PopupNotice, 'id'>) => void; dismiss: (id: number) => void }>((set) => ({
  notices: [],
  add: notice => set(state => ({ notices: [...state.notices, { ...notice, id: (state.notices.at(-1)?.id ?? 0) + 1 }] })),
  dismiss: id => set(state => ({ notices: state.notices.filter(n => n.id !== id) })),
}));
