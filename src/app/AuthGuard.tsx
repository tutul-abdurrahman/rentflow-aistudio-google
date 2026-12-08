import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useRepository } from './repository';
import { useI18n } from '../lib/i18n';
import { supabase, supabaseConfigured } from '../lib/supabase';
import type { Property } from '../lib/types';

/**
 * AuthGuard — wraps authenticated routes (app-shell + guarded bare routes).
 *
 * Evaluates Supabase session (if configured), syncs profile language once per
 * session, checks platform admin status and property list:
 * - No session -> '/' redirects to /welcome; other paths redirect to /login?redirect=...
 * - 0 properties -> if platform admin, allow /admin (redirect / -> /admin);
 *   otherwise redirect to /onboarding.
 * - >= 1 properties -> ensure activePropertyId is set; if active property is
 *   not approved or subscription is expired/suspended, redirect to
 *   /pending-approval (except for exempt paths: /pending-approval,
 *   /properties/new, /invite/*, /admin).
 */
type GuardState =
  | { status: 'loading' }
  | { status: 'anon'; redirectTo: string }
  | { status: 'redirect'; to: string }
  | { status: 'ready' };

function isPropertyOperational(prop: Property): boolean {
  return (
    prop.approvalStatus === 'approved' &&
    prop.subscriptionStatus !== 'expired' &&
    prop.subscriptionStatus !== 'suspended'
  );
}

function isGateExemptPath(pathname: string): boolean {
  return (
    pathname === '/pending-approval' ||
    pathname === '/properties/new' ||
    pathname.startsWith('/invite/') ||
    pathname === '/admin'
  );
}

let syncedLanguageForSessionUser: string | null = null;

export default function AuthGuard({ children }: { children: ReactNode }) {
  const repo = useRepository();
  const { setLang, t } = useI18n();
  const location = useLocation();
  const [state, setState] = useState<GuardState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    const evaluate = async (userId: string | null) => {
      if (supabaseConfigured && !userId) {
        syncedLanguageForSessionUser = null;
        const target = `${location.pathname}${location.search}`;
        if (active) {
          setState({
            status: 'anon',
            redirectTo:
              location.pathname === '/'
                ? '/welcome'
                : `/login?redirect=${encodeURIComponent(target)}`,
          });
        }
        return;
      }

      if (supabaseConfigured && userId && syncedLanguageForSessionUser !== userId) {
        syncedLanguageForSessionUser = userId;
        repo
          .getProfileLanguage()
          .then((dbLang) => {
            if (active) setLang(dbLang);
          })
          .catch(() => {
            // ignore profile language read errors
          });
      }

      try {
        const [isAdmin, properties] = await Promise.all([
          repo.isPlatformAdmin().catch(() => false),
          repo.listMyProperties(),
        ]);
        if (!active) return;

        if (properties.length === 0) {
          if (isAdmin) {
            if (location.pathname === '/') {
              setState({ status: 'redirect', to: '/admin' });
              return;
            }
            if (
              location.pathname === '/admin' ||
              location.pathname === '/properties/new' ||
              location.pathname.startsWith('/invite/')
            ) {
              setState({ status: 'ready' });
              return;
            }
            setState({ status: 'redirect', to: '/admin' });
            return;
          }
          if (location.pathname.startsWith('/invite/')) {
            setState({ status: 'ready' });
            return;
          }
          setState({ status: 'redirect', to: '/onboarding' });
          return;
        }

        const currentActiveId = repo.getActivePropertyId();
        const matched = properties.find((p) => p.id === currentActiveId);
        const firstApproved = properties.find(isPropertyOperational);
        const activeProp = matched ?? firstApproved ?? properties[0];

        if (currentActiveId !== activeProp.id) {
          repo.setActivePropertyId(activeProp.id);
        }

        if (!isPropertyOperational(activeProp) && !isGateExemptPath(location.pathname)) {
          setState({ status: 'redirect', to: '/pending-approval' });
          return;
        }

        setState({ status: 'ready' });
      } catch {
        if (!active) return;
        // Transient read failure — allow current view or wait for auth listener
        setState({ status: 'ready' });
      }
    };

    if (!supabaseConfigured) {
      void evaluate('local-memory-user');
      return () => {
        active = false;
      };
    }

    supabase.auth.getSession().then(({ data }) => {
      void evaluate(data.session?.user?.id ?? null);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        void evaluate(session?.user?.id ?? null);
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [location.pathname, location.search, repo, setLang]);

  if (state.status === 'loading') {
    return (
      <div
        className="flex min-h-dvh items-center justify-center"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (state.status === 'anon') {
    return <Navigate to={state.redirectTo} replace />;
  }

  if (state.status === 'redirect') {
    return <Navigate to={state.to} replace />;
  }

  return <>{children}</>;
}
