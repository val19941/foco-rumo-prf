import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { exportData, useApp } from '@/lib/store';
import { parseBackup } from '@/lib/backup';
import { freshAccountData, mergeInitialData, mergeQuestionRecords, needsInitialMerge, upgradeAccountCatalog } from '@/lib/account-data';
import type { AppData } from '@/lib/types';
import { Button } from '@/components/ui/button';

interface Cache { data: AppData; revision: number; dirty: boolean }
interface AccountState { user: User | null; status: string; busy: boolean; sync: () => Promise<void>; signOut: () => Promise<void> }
const AccountContext = createContext<AccountState | null>(null);
export function useAccount() { const value = useContext(AccountContext); if (!value) throw new Error('AccountProvider missing'); return value; }
const key = (owner: string) => `focusstudy-cache:${owner}`;
function readCache(owner: string): Cache | null {
  try {
    const raw = localStorage.getItem(key(owner));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cache;
    const valid = parseBackup(JSON.stringify({ app: 'FocusStudy', exportedAt: '', data: parsed.data }));
    return valid.ok ? { ...parsed, data: valid.data } : null;
  } catch { return null; }
}
function writeCache(owner: string, cache: Cache) { localStorage.setItem(key(owner), JSON.stringify(cache)); }

export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(true);
  const [status, setStatus] = useState('Carregando conta…');
  const [conflict, setConflict] = useState(false);
  const [retry, setRetry] = useState(0);
  const identity = useRef<string | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => {});
  const resolveRef = useRef<(choice: 'local' | 'remote' | 'mergeQuestions') => Promise<void>>(async () => {});
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let alive = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
      if (identity.current !== (session?.user.id ?? null)) setBusy(true);
      identity.current = session?.user.id ?? null;
      setUser(session?.user ?? null);
      setLoaded(true);
      void router.invalidate();
      if (event !== 'SIGNED_OUT') void queryClient.invalidateQueries();
    });
    void supabase.auth.getUser().then(({ data: auth }) => { if (alive) { identity.current = auth.user?.id ?? null; setUser(auth.user); setLoaded(true); } });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [router, queryClient]);

  useEffect(() => {
    if (!loaded) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe = () => {};
    let saving = false;
    let blocked = false;
    let change = 0;
    const owner = user?.id ?? 'guest';
    let cache: Cache;
    const save = async () => {
      if (!user || !alive || saving || blocked || !cache?.dirty) return;
      saving = true;
      const version = change;
      const payload = exportData(useApp.getState());
      setStatus('Salvando na conta…');
      try {
        const result = cache.revision === 0
          ? await supabase.from('account_data').insert({ user_id: user.id, payload: payload as unknown as NonNullable<Json> }).select('revision').single()
          : await supabase.from('account_data').update({ payload: payload as unknown as NonNullable<Json>, revision: cache.revision + 1, updated_at: new Date().toISOString() }).eq('user_id', user.id).eq('revision', cache.revision).select('revision').maybeSingle();
        if (!alive) return;
        if (result.error) throw result.error;
        if (!result.data) { blocked = true; setConflict(true); setStatus('Há alterações em outro aparelho'); return; }
        cache = { data: exportData(useApp.getState()), revision: result.data.revision, dirty: version !== change };
        writeCache(owner, cache);
        setStatus(cache.dirty ? 'Alterações pendentes' : 'Dados sincronizados');
      } catch {
        if (alive) setStatus('Não foi possível salvar — dados seguros neste aparelho');
      } finally {
        saving = false;
        if (alive && cache?.dirty && change !== version && !blocked) timer = setTimeout(() => { void save(); }, 800);
      }
    };
    saveRef.current = save;
    const start = async () => {
      setBusy(true); setConflict(false);
      const previous = localStorage.getItem('focusstudy-owner') ?? 'guest';
      const current = exportData(useApp.getState());
      const currentActive = useApp.getState().active;
      if (previous !== owner) {
        const old = readCache(previous);
        writeCache(previous, { data: current, revision: old?.revision ?? 0, dirty: old?.dirty ?? true });
      }
      const existing = readCache(owner);
      const candidate = existing?.data ?? (owner === 'guest' ? freshAccountData() : readCache('guest')?.data ?? (previous === 'guest' ? current : freshAccountData()));
      const upgradedCandidate = upgradeAccountCatalog(candidate);
      const catalogChanged = JSON.stringify(upgradedCandidate) !== JSON.stringify(candidate);
      cache = existing
        ? { ...existing, data: upgradedCandidate, dirty: existing.dirty || catalogChanged }
        : { data: upgradeAccountCatalog(previous === owner ? current : candidate), revision: 0, dirty: true };
      if (!user) {
        if (previous !== owner) useApp.getState().importData(cache.data);
        localStorage.setItem('focusstudy-owner', owner);
        setStatus('Salvo neste aparelho'); setBusy(false); return;
      }
      // Hide the prior account's data until the target account has been restored.
      if (previous !== owner) useApp.getState().importData(cache.data);
      localStorage.setItem('focusstudy-owner', owner);
      try {
        const { data: row, error } = await supabase.from('account_data').select('payload, revision').eq('user_id', user.id).maybeSingle();
        if (!alive) return;
        if (error) throw error;
        if (row) {
          const validated = parseBackup(JSON.stringify({ app: 'FocusStudy', exportedAt: '', data: row.payload }));
          if (!validated.ok) throw new Error('Invalid account data');
          const upgradedRemote = upgradeAccountCatalog(validated.data);
          const remoteCatalogChanged = JSON.stringify(upgradedRemote) !== JSON.stringify(validated.data);
          if (existing?.dirty && row.revision !== existing.revision) {
            blocked = true; setConflict(true); setStatus('Há alterações em outro aparelho');
          } else if (!existing && needsInitialMerge(cache.data)) {
            cache = { data: mergeInitialData(validated.data, cache.data), revision: row.revision, dirty: true };
          } else if (!existing?.dirty) {
            cache = { data: upgradedRemote, revision: row.revision, dirty: remoteCatalogChanged };
          }
        }
        useApp.getState().importData(cache.data);
        if (previous === owner) useApp.setState({ active: currentActive });
        writeCache(owner, cache);
        if (!blocked) { setStatus(cache.dirty ? 'Alterações pendentes' : 'Dados sincronizados'); await save(); }
      } catch {
        if (!alive) return;
        useApp.getState().importData(cache.data);
        if (previous === owner) useApp.setState({ active: currentActive });
        setStatus('Sem conexão — dados seguros neste aparelho');
      }
      if (!alive) return;
      setBusy(false);
      unsubscribe = useApp.subscribe((state, prev) => {
        if (JSON.stringify(exportData(state)) === JSON.stringify(exportData(prev))) return;
        change++;
        cache = { ...cache, data: exportData(state), dirty: true };
        writeCache(owner, cache);
        setStatus(blocked ? 'Há alterações em outro aparelho' : 'Alterações pendentes');
        clearTimeout(timer); timer = setTimeout(() => { void save(); }, 800);
      });
      resolveRef.current = async choice => {
        const { data: row, error } = await supabase.from('account_data').select('payload, revision').eq('user_id', user.id).maybeSingle();
        if (!alive || error || !row) { setStatus('Não foi possível verificar a conta'); return; }
        const remote = parseBackup(JSON.stringify({ app: 'FocusStudy', exportedAt: '', data: row.payload }));
        if (!remote.ok) return;
        if (choice === 'remote') {
          cache = { data: remote.data, revision: row.revision, dirty: false };
          unsubscribe(); useApp.getState().importData(cache.data);
          writeCache(owner, cache); setRetry(x => x + 1);
        } else if (choice === 'mergeQuestions') {
          const deletedQuestionRecordIds = [...new Set([...(remote.data.deletedQuestionRecordIds ?? []), ...(cache.data.deletedQuestionRecordIds ?? [])])];
          const questionRecords = mergeQuestionRecords(
            remote.data.questionRecords ?? [],
            cache.data.questionRecords ?? [],
            new Set(deletedQuestionRecordIds),
          );
          cache = {
            ...cache,
            data: { ...cache.data, questionRecords, deletedQuestionRecordIds },
            revision: row.revision,
            dirty: true,
          };
          blocked = false;
          useApp.getState().importData(cache.data);
          writeCache(owner, cache);
          await save();
        } else {
          cache = { ...cache, revision: row.revision, dirty: true };
          blocked = false; await save();
        }
        setConflict(false);
      };
    };
    void start();
    const online = () => setRetry(x => x + 1);
    window.addEventListener('online', online);
    return () => { alive = false; clearTimeout(timer); unsubscribe(); window.removeEventListener('online', online); saveRef.current = async () => {}; };
  }, [loaded, user?.id, retry]);

  const signOut = async () => {
    await saveRef.current();
    await queryClient.cancelQueries(); queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) { setStatus('Não foi possível sair. Tente novamente.'); return; }
    await router.navigate({ to: '/auth', replace: true });
  };
  return <AccountContext.Provider value={{ user, status, busy, sync: async () => { setRetry(x => x + 1); }, signOut }}>
    {busy ? <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">Carregando seus dados…</div> : <>
      {conflict && <div className="mb-4 border-b bg-accent p-4 text-sm"><p className="font-semibold">Os dados foram alterados em outro aparelho.</p><p className="mt-1">Escolha qual cópia manter. A cópia deste aparelho permanece guardada até você decidir.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => { void resolveRef.current('remote'); }}>Usar dados da conta</Button><Button size="sm" variant="outline" onClick={() => { void resolveRef.current('local'); }}>Enviar dados deste aparelho</Button><Button size="sm" variant="outline" onClick={() => { void resolveRef.current('mergeQuestions'); }}>Mesclar registros de questões</Button></div></div>}
      {children}
    </>}
  </AccountContext.Provider>;
}
