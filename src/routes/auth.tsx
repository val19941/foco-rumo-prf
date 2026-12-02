import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { CloudCheck, LogOut, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/app/kit';
import { useAccount } from '@/components/app/AccountProvider';
import { lovable } from '@/integrations/lovable/index';

export const Route = createFileRoute('/auth')({
  head: () => ({ meta: [
    { title: 'Minha conta — FocusStudy' },
    { name: 'description', content: 'Entre no FocusStudy com Google para guardar seus estudos e planejamento em uma conta privada.' },
    { property: 'og:title', content: 'Minha conta — FocusStudy' },
    { property: 'og:description', content: 'Seus registros de estudo disponíveis na sua conta FocusStudy.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: AccountPage,
});

function GoogleLogo() {
  return <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="size-[18px] shrink-0"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}
function AccountPage() {
  const account = useAccount();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const signIn = async () => {
    setPending(true); setError('');
    try {
      const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: `${window.location.origin}/auth`, extraParams: { prompt: 'select_account' } });
      if (result.error) setError('Não foi possível entrar com Google. Tente novamente.');
    } catch { setError('Não foi possível abrir o acesso Google. Tente novamente.'); }
    finally { setPending(false); }
  };
  return <div className="mx-auto max-w-lg space-y-6">
    <PageHeader title="Minha conta" />
    {account.user ? <>
      <div className="flex items-start gap-3 border-b pb-5"><CloudCheck className="mt-1 size-6 text-primary" /><div className="min-w-0"><p className="break-all font-semibold">{account.user.email}</p><p className="mt-1 text-sm text-muted-foreground" role="status">{account.status}</p></div></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void account.sync(); }}><RefreshCw />Sincronizar agora</Button><Button variant="outline" onClick={() => { void account.signOut(); }}><LogOut />Sair da conta</Button></div>
      <Link to="/" className="block text-sm font-medium text-primary">Voltar ao painel</Link>
    </> : <>
      <p className="text-sm text-muted-foreground">Seus estudos, planejamento, ajustes e registros de medicação serão guardados de forma privada na sua conta. Na primeira entrada, os dados deste aparelho serão enviados à conta.</p>
      <Button variant="outline" className="google-sign-in h-11 w-full gap-[10px] px-3 text-sm font-medium" disabled={pending} onClick={() => { void signIn(); }}><GoogleLogo />{pending ? 'Conectando…' : 'Continuar com o Google'}</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Link to="/" className="block text-center text-sm font-medium text-primary">Continuar sem conta</Link>
      <p className="text-xs text-muted-foreground">Sem login, os dados ficam somente neste aparelho. Você pode fazer backup em Dados e ajustes.</p>
    </>}
  </div>;
}
