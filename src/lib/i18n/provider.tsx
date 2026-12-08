/**
 * RentFlow — language context.
 *
 * One provider, mounted above every route in src/app/App.tsx (the bare print
 * routes included, so the printed bill and receipt follow the chosen
 * language).
 *
 * The language lives in a tiny external store so the persistence rules stay
 * outside React: the store reads `localStorage` once, writes through on every
 * change, and falls back to in-memory state when storage is unavailable.
 * React subscribes to it with `useSyncExternalStore`, so `lang` — and with it
 * the memoized `fmt` — updates everywhere on the next render.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { JSX, ReactNode } from 'react';

import { createFormatter } from './format';
import { readStoredLang, writeStoredLang } from './storage';
import { pick } from './translate';
import type { Formatter, I18n, Lang } from './types';

/** Minimal observable language state — no React, no IO beyond the storage calls. */
export interface LanguageStore {
  /** the current language */
  get(): Lang;
  /** set and persist the language (never throws) */
  set(lang: Lang): void;
  /** subscribe to changes; returns the unsubscribe function */
  subscribe(listener: () => void): () => void;
}

/**
 * Create a language store. `initial` skips the storage read (used by tests and
 * by callers that already know the language).
 */
export function createLanguageStore(initial?: Lang): LanguageStore {
  let current: Lang = initial ?? readStoredLang();
  const listeners = new Set<() => void>();

  return {
    get: () => current,

    set: (lang: Lang) => {
      if (lang !== 'bn' && lang !== 'en') return;
      current = lang;
      // Write through immediately. A failed write is swallowed — the language
      // still changes for this session.
      writeStoredLang(lang);
      listeners.forEach((listener) => listener());
    },

    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The context behind `useI18n()`. Null outside the provider. */
export const I18nContext = createContext<I18n | null>(null);

/**
 * Language provider. Mount once, above the router.
 *
 * ```tsx
 * <I18nProvider>
 *   <BrowserRouter>...routes...</BrowserRouter>
 * </I18nProvider>
 * ```
 */
export function I18nProvider(props: { children: ReactNode }): JSX.Element {
  const [store] = useState<LanguageStore>(() => createLanguageStore());
  const lang = useSyncExternalStore(store.subscribe, store.get, store.get);

  const setLang = useCallback(
    (next: Lang) => {
      store.set(next);
    },
    [store],
  );

  const t = useCallback((bn: string, en: string) => pick(lang, bn, en), [lang]);

  // Memoized on `lang` — the formatter identity only changes when the language
  // changes, so it is safe to use in dependency lists.
  const fmt = useMemo<Formatter>(() => createFormatter(lang), [lang]);

  const value = useMemo<I18n>(() => ({ lang, setLang, t, fmt }), [lang, setLang, t, fmt]);

  // Keep the document language in sync for assistive tech and browser
  // rendering. Guarded: there is no document while server-side rendering.
  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang;
      document.documentElement.dataset.lang = lang;
    }
  }, [lang]);

  return <I18nContext.Provider value={value}>{props.children}</I18nContext.Provider>;
}

/**
 * Read the active language, the string picker and the locale-bound formatter.
 * Throws when used outside `<I18nProvider>` — a missing provider is a bug, not
 * a runtime condition to paper over.
 */
export function useI18n(): I18n {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n() must be called inside <I18nProvider>');
  }
  return context;
}
