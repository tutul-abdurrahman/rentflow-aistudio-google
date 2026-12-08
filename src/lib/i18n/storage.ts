/**
 * RentFlow — language persistence.
 *
 * One key: `rentflow.lang`, values 'bn' | 'en'. English is the default when
 * the key is absent, empty or holds an unknown value.
 *
 * `localStorage` is unavailable in Safari private mode, in sandboxed iframes
 * and while server-side rendering, and it can throw on a full quota. Every
 * access is therefore wrapped in try/catch: reads fall back to the default and
 * writes are dropped. The app keeps working from in-memory state.
 */

import type { Lang } from './types';

/** localStorage key holding the chosen UI language. */
export const LANG_STORAGE_KEY = 'rentflow.lang';

/** English is the default when nothing is stored; Bangla is one click away. */
export const DEFAULT_LANG: Lang = 'en';

/** The storage object, or null when it is missing or the property access throws. */
function getStorage(): Storage | null {
  try {
    const scope = globalThis as unknown as { localStorage?: Storage };
    const store = scope.localStorage;
    if (!store) return null;
    return store;
  } catch {
    // Reading the property itself can throw (locked-down browser contexts).
    return null;
  }
}

/** The stored language, or DEFAULT_LANG ('en') when absent/invalid/unavailable. Never throws. */
export function readStoredLang(): Lang {
  try {
    const store = getStorage();
    if (!store) return DEFAULT_LANG;
    const raw = store.getItem(LANG_STORAGE_KEY);
    if (raw === 'en' || raw === 'bn') return raw;
    return DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

/** Persist the language. Never throws — a failed write only loses persistence. */
export function writeStoredLang(lang: Lang): void {
  try {
    const store = getStorage();
    if (!store) return;
    store.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Quota exceeded / storage blocked — the in-memory state still works.
  }
}
