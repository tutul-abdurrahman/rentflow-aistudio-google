import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import type { RentFlowRepository } from '../lib/repository/types';
import { getRepository } from '../lib/repository';
import { supabase, supabaseConfigured } from '../lib/supabase';

/**
 * Repository access for screens.
 *
 * `getRepository()` is called lazily once per provider. Whenever Supabase Auth
 * emits SIGNED_OUT or USER_UPDATED / SIGNED_IN for another account, we call
 * `resetContext()` so a cached PropertyContext never leaks across accounts.
 */
type RepositoryGetter = () => RentFlowRepository;

const RepositoryContext = createContext<RepositoryGetter | null>(null);

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const getRepo = useMemo<RepositoryGetter>(() => {
    let cached: RentFlowRepository | null = null;
    return () => {
      cached ??= getRepository();
      return cached;
    };
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let lastUserId: string | null = null;
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null;
      if (event === 'SIGNED_OUT' || (lastUserId !== null && nextUserId !== lastUserId)) {
        getRepo().resetContext();
      }
      lastUserId = nextUserId;
    });
    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [getRepo]);

  return (
    <RepositoryContext.Provider value={getRepo}>
      {children}
    </RepositoryContext.Provider>
  );
}

export function useRepository(): RentFlowRepository {
  const getRepo = useContext(RepositoryContext);
  if (!getRepo) {
    throw new Error('useRepository must be used inside <RepositoryProvider>');
  }
  return useMemo(() => getRepo(), [getRepo]);
}
