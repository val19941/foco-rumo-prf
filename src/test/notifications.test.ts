import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotificationPopup } from '@/lib/notification-popup';
import { useApp } from '@/lib/store';
import { notify } from '@/lib/notifications';
import { playNotificationSound } from '@/lib/notification-sound';
vi.mock('@/lib/notification-sound', () => ({ playNotificationSound: vi.fn(async () => true) }));
beforeEach(() => { useNotificationPopup.setState({ notices: [] }); vi.clearAllMocks(); });
describe('Notificações', () => {
  it('mostra pop-up mesmo com permissão do sistema negada', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' });
    await notify('Hora de estudar', '2 blocos planejados', { url: '/planejador' });
    expect(useNotificationPopup.getState().notices[0]?.url).toBe('/planejador');
    expect(useNotificationPopup.getState().notices).toHaveLength(1);
  });
  it('silenciar não toca o som e continua exibindo o aviso', async () => {
    useApp.getState().setSettings({ notifications: { enabled: true, medication: true, study: true, reviews: true, sound: false } });
    await notify('Revisão', 'Conteúdo pendente');
    expect(playNotificationSound).not.toHaveBeenCalled();
    expect(useNotificationPopup.getState().notices).toHaveLength(1);
  });
  it('som ativado executa o toque próprio', async () => {
    useApp.getState().setSettings({ notifications: { enabled: true, medication: true, study: true, reviews: true, sound: true } });
    await notify('Estudo', 'Bloco concluído');
    expect(playNotificationSound).toHaveBeenCalledOnce();
  });
  it('avisos aguardam fechamento e preservam a ordem', async () => {
    await notify('Estudo', 'Primeiro'); await notify('Revisão', 'Segundo');
    const first = useNotificationPopup.getState().notices[0];
    if (!first) throw new Error('Aviso ausente');
    useNotificationPopup.getState().dismiss(first.id);
    expect(useNotificationPopup.getState().notices.map(n => n.title)).toEqual(['Revisão']);
  });
});
