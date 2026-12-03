import { useEffect } from 'react';
import { BellRing, ArrowRight, X } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { useNotificationPopup } from '@/lib/notification-popup';
import { unlockNotificationSound } from '@/lib/notification-sound';

export function NotificationPopup() {
  const notices = useNotificationPopup(s => s.notices);
  const dismiss = useNotificationPopup(s => s.dismiss);
  const current = notices[0];
  const navigate = useNavigate();
  useEffect(() => {
    const unlock = () => { void unlockNotificationSound(); };
    document.addEventListener('pointerdown', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
    return () => { document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock); };
  }, []);
  if (!current) return null;
  return <aside className="notification-popup fixed inset-x-3 top-3 z-[100] mx-auto max-w-md overflow-hidden rounded-lg border border-primary/30 bg-card shadow-float" role="alert" aria-live="assertive" aria-atomic="true">
    <div className="flex items-center gap-2 border-b bg-primary-soft px-4 py-2 text-primary"><BellRing className="size-4 shrink-0" /><span className="flex-1 text-xs font-semibold">FocusStudy · {new Date(current.time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span><Button variant="ghost" size="icon" className="size-7" aria-label="Fechar notificação" onClick={() => dismiss(current.id)}><X className="size-4" /></Button></div>
    <div className="px-4 py-3"><h2 className="text-base font-semibold text-card-foreground">{current.title}</h2><p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">{current.body}</p>
      <div className="mt-3 flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{notices.length > 1 ? `${notices.length - 1} aviso(s) aguardando` : ''}</span><Button size="sm" onClick={() => { dismiss(current.id); void navigate({ to: current.url }); }}>Ver no app<ArrowRight className="size-4" /></Button></div>
    </div>
  </aside>;
}
