import { Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AppShell, BareShell } from '../components/AppShell';
import { I18nProvider, useI18n } from '../lib/i18n';
import { routes } from './routes';
import { RepositoryProvider } from './repository';
import AuthGuard from './AuthGuard';

function RouteFallback() {
  const { t } = useI18n();
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-[#F8FBE2]"
      role="status"
      aria-label={t('লোড হচ্ছে…', 'Loading…')}
    >
      <span
        className="h-6 w-6 animate-spin rounded-full border-2 border-[#C8CFE0] border-t-[#2A468E]"
        aria-hidden="true"
      />
    </div>
  );
}

/**
 * Shell selection: layout routes keep the sidebar / bottom nav mounted across
 * navigations instead of remounting them per screen. Unknown paths → '/'.
 */
function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function BareLayout() {
  return (
    <BareShell>
      <Outlet />
    </BareShell>
  );
}

/**
 * Bare routes that require a session (print / reprint / ready / payment success /
 * pending-approval / admin / properties/new) — no nav chrome, but still behind AuthGuard.
 */
function GuardedBareLayout() {
  return (
    <AuthGuard>
      <BareShell>
        <Outlet />
      </BareShell>
    </AuthGuard>
  );
}

/** Bare routes reachable before sign-in (marketing + auth + onboarding + invite landing). */
const PUBLIC_BARE_PATHS = new Set([
  '/welcome',
  '/login',
  '/signup',
  '/forgot-password',
  '/onboarding',
  '/onboarding/success',
  '/invite/:token',
]);

const appRoutes = routes.filter((route) => route.shell === 'app');
const bareRoutes = routes.filter((route) => route.shell === 'bare');
const publicBareRoutes = bareRoutes.filter((route) => PUBLIC_BARE_PATHS.has(route.path));
const guardedBareRoutes = bareRoutes.filter((route) => !PUBLIC_BARE_PATHS.has(route.path));

export default function App() {
  return (
    // I18nProvider sits above the router so EVERY route — the bare print
    // routes included — renders in the selected language.
    <I18nProvider>
      <RepositoryProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
            <Route
              element={
                <AuthGuard>
                  <AppLayout />
                </AuthGuard>
              }
            >
              {appRoutes.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
            </Route>

            <Route element={<BareLayout />}>
              {publicBareRoutes.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
            </Route>

            <Route element={<GuardedBareLayout />}>
              {guardedBareRoutes.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </RepositoryProvider>
    </I18nProvider>
  );
}
