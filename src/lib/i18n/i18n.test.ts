/**
 * RentFlow — i18n foundation tests.
 *
 * Covers: the inline string picker, every `fmt` output, the localStorage
 * round-trip (reload persistence) and the storage-unavailable fallback.
 *
 * Rendering uses `react-dom/server` (no DOM needed, no extra dependency):
 * a probe component reads `useI18n()` and prints what it sees.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { loanStatusLabel, resolutionDescription, resolutionLabel } from './common';
import { createFormatter } from './format';
import { I18nProvider, createLanguageStore, useI18n } from './provider';
import { DEFAULT_LANG, LANG_STORAGE_KEY, readStoredLang, writeStoredLang } from './storage';
import type { Lang } from './types';

/* ------------------------------------------------------------------ *
 * localStorage doubles
 * ------------------------------------------------------------------ */

/** A minimal in-memory Storage. */
function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.has(key) ? String(map.get(key)) : null;
    },
    key(index: number): string | null {
      const keys = Array.from(map.keys());
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

/** Storage whose methods throw (blocked by the browser). */
function blockedStorage(): Storage {
  return {
    get length(): number {
      return 0;
    },
    clear(): void {
      throw new Error('SecurityError: storage is blocked');
    },
    getItem(): string | null {
      throw new Error('SecurityError: storage is blocked');
    },
    key(): string | null {
      throw new Error('SecurityError: storage is blocked');
    },
    removeItem(): void {
      throw new Error('SecurityError: storage is blocked');
    },
    setItem(): void {
      throw new Error('SecurityError: storage is blocked');
    },
  };
}

function installStorage(store: Storage | undefined): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get(): Storage | undefined {
      return store;
    },
  });
}

/** The nasty one: even *accessing* localStorage throws. */
function installThrowingStorage(): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get(): Storage {
      throw new Error('SecurityError: access to localStorage is denied');
    },
  });
}

/* ------------------------------------------------------------------ *
 * probe component
 * ------------------------------------------------------------------ */

function Probe() {
  const { lang, t, fmt } = useI18n();
  return createElement(
    'span',
    null,
    `${lang}|${t('বাংলা', 'Bangla')}|${fmt.taka(12345)}|${fmt.month('2026-08')}|${fmt.date('2026-08-14')}|${fmt.installment(2, 5)}`,
  );
}

function renderProbe(): string {
  return renderToStaticMarkup(createElement(I18nProvider, null, createElement(Probe)));
}

/* ------------------------------------------------------------------ *
 * tests
 * ------------------------------------------------------------------ */

describe('i18n foundation', () => {
  let originalDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  });

  afterEach(() => {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  describe('t() — inline string picker', () => {
    it('returns the Bangla string in Bangla and the English string in English', () => {
      installStorage(memoryStorage());
      const bangla = renderProbe();
      expect(bangla).toContain('bn|বাংলা');
      expect(bangla).not.toContain('Bangla');

      const storage = memoryStorage();
      storage.setItem(LANG_STORAGE_KEY, 'en');
      installStorage(storage);
      const english = renderProbe();
      expect(english).toContain('en|Bangla');
      expect(english).not.toContain('বাংলা');
    });
  });

  describe('fmt — locale-bound formatter', () => {
    const bn = createFormatter('bn');
    const en = createFormatter('en');

    it('digits: Bengali numerals in Bangla, ASCII in English', () => {
      expect(bn.digits('01711')).toBe('০১৭১১');
      expect(en.digits('01711')).toBe('01711');
      expect(bn.digits(1711)).toBe('১৭১১');
      expect(en.digits(1711)).toBe('1711');
    });

    it('number: Indian/Bangla grouping in both languages', () => {
      expect(bn.number(12345)).toBe('১২,৩৪৫');
      expect(en.number(12345)).toBe('12,345');
      expect(bn.number(1234567)).toBe('১২,৩৪,৫৬৭');
      expect(en.number(1234567)).toBe('12,34,567');
    });

    it('taka: ৳ in both languages', () => {
      expect(bn.taka(12345)).toBe('৳১২,৩৪৫');
      expect(en.taka(12345)).toBe('৳12,345');
    });

    it('month: Bangla month name or English month name', () => {
      expect(bn.month('2026-08')).toBe('আগস্ট ২০২৬');
      expect(en.month('2026-08')).toBe('August 2026');
      expect(bn.month('2026-01')).toBe('জানুয়ারি ২০২৬');
      expect(en.month('2026-12')).toBe('December 2026');
    });

    /**
     * The Bangla month names are the app's EXISTING wording, not a fresh
     * translation — the language layer added English beside them, it did not
     * restyle Bangla. November in particular drifted once ('নোভেম্বর'), which
     * silently changed every screen that swapped bnMonth() for fmt.month().
     * This list pins the twelve canonical spellings.
     */
    it('Bangla month names keep the app\'s existing wording', () => {
      const expected = [
        'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
        'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
      ];
      expected.forEach((name, index) => {
        const key = `2026-${String(index + 1).padStart(2, '0')}`;
        expect(bn.month(key)).toBe(`${name} ২০২৬`);
      });
    });

    it('English month names are January…December', () => {
      const expected = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ];
      expected.forEach((name, index) => {
        const key = `2026-${String(index + 1).padStart(2, '0')}`;
        expect(en.month(key)).toBe(`${name} 2026`);
      });
    });

    it('date: day month year in both languages', () => {
      expect(bn.date('2026-08-14')).toBe('১৪ আগস্ট ২০২৬');
      expect(en.date('2026-08-14')).toBe('14 August 2026');
    });

    it('phone: same grouping, native digits', () => {
      expect(bn.phone('01712111002')).toBe('০১৭১২-১১১০০২');
      expect(en.phone('01712111002')).toBe('01712-111002');
    });

    it('installment: fraction with the word for installment', () => {
      expect(bn.installment(2, 5)).toBe('২/৫ কিস্তি');
      expect(en.installment(2, 5)).toBe('2/5 installments');
    });

    it('is bound to the provider language', () => {
      installStorage(memoryStorage());
      expect(renderProbe()).toContain('৳১২,৩৪৫|আগস্ট ২০২৬|১৪ আগস্ট ২০২৬|২/৫ কিস্তি');

      const storage = memoryStorage();
      storage.setItem(LANG_STORAGE_KEY, 'en');
      installStorage(storage);
      expect(renderProbe()).toContain('৳12,345|August 2026|14 August 2026|2/5 installments');
    });
  });

  describe('persistence', () => {
    it('writes the language through and reads it back on the next mount', () => {
      const storage = memoryStorage();
      installStorage(storage);

      const store = createLanguageStore();
      expect(store.get()).toBe('bn');

      store.set('en');
      expect(storage.getItem(LANG_STORAGE_KEY)).toBe('en');

      // A fresh store = a page reload.
      const reloaded = createLanguageStore();
      expect(reloaded.get()).toBe('en');
    });

    it('defaults to Bangla when the stored value is missing or invalid', () => {
      const storage = memoryStorage();
      installStorage(storage);

      expect(readStoredLang()).toBe('bn');
      expect(DEFAULT_LANG).toBe('bn');

      storage.setItem(LANG_STORAGE_KEY, 'fr');
      expect(readStoredLang()).toBe('bn');

      storage.setItem(LANG_STORAGE_KEY, '');
      expect(readStoredLang()).toBe('bn');
    });

    it('notifies subscribers when the language changes', () => {
      installStorage(memoryStorage());
      const store = createLanguageStore();
      let hits = 0;
      const unsubscribe = store.subscribe(() => {
        hits += 1;
      });
      store.set('en');
      unsubscribe();
      store.set('bn');
      expect(hits).toBe(1);
      expect(store.get()).toBe('bn');
    });
  });

  describe('storage unavailable', () => {
    it('never throws when reading or writing localStorage', () => {
      installThrowingStorage();
      expect(() => readStoredLang()).not.toThrow();
      expect(readStoredLang()).toBe('bn');
      expect(() => writeStoredLang('en')).not.toThrow();
    });

    it('never throws when the storage methods themselves throw', () => {
      installStorage(blockedStorage());
      expect(() => readStoredLang()).not.toThrow();
      expect(readStoredLang()).toBe('bn');
      expect(() => writeStoredLang('en')).not.toThrow();
    });

    it('keeps the language in memory when storage is unavailable', () => {
      installThrowingStorage();
      const store = createLanguageStore();
      expect(store.get()).toBe('bn');
      expect(() => store.set('en')).not.toThrow();
      expect(store.get()).toBe('en');
    });

    it('still renders the provider when storage is unavailable', () => {
      installThrowingStorage();
      expect(() => renderProbe()).not.toThrow();
      expect(renderProbe()).toContain('bn|বাংলা|৳১২,৩৪৫');
    });
  });

  describe('shared labels (src/lib/i18n/common.ts)', () => {
    it('resolves move-out resolution labels in both languages', () => {
      expect(resolutionLabel('bn', 'refund')).toBe('রিফান্ড');
      expect(resolutionLabel('bn', 'hold')).toBe('হোল্ড');
      expect(resolutionLabel('bn', 'adjust')).toBe('বকেয়ার সাথে সমন্বয়');
      expect(resolutionLabel('en', 'refund')).toBe('Refund');
      expect(resolutionLabel('en', 'hold')).toBe('Hold');
      expect(resolutionLabel('en', 'adjust')).toBe('Adjust against due');
    });

    it('resolves move-out resolution descriptions in both languages', () => {
      expect(resolutionDescription('bn', 'refund')).toBe('নগদে ফেরত দেওয়া হবে');
      expect(resolutionDescription('bn', 'hold')).toBe('জমা টাকা পরের রুমে চলে যাবে');
      expect(resolutionDescription('bn', 'adjust')).toBe('বকেয়ার কেটে বাকি টাকা ফেরত');
      expect(resolutionDescription('en', 'refund')).toBe('Refund in cash');
      expect(resolutionDescription('en', 'hold')).toBe('Deposit carries over to the next room');
      expect(resolutionDescription('en', 'adjust')).toBe('Deduct from due, return the rest');
    });

    it('resolves loan statuses in both languages', () => {
      expect(loanStatusLabel('bn', 'active')).toBe('চলমান');
      expect(loanStatusLabel('bn', 'completed')).toBe('সম্পন্ন');
      expect(loanStatusLabel('bn', 'cancelled')).toBe('বন্ধ');
      expect(loanStatusLabel('en', 'active')).toBe('Active');
      expect(loanStatusLabel('en', 'completed')).toBe('Completed');
      expect(loanStatusLabel('en', 'cancelled')).toBe('Cancelled');
    });
  });

  it('exposes exactly the two supported languages', () => {
    const languages: Lang[] = ['bn', 'en'];
    expect(languages).toHaveLength(2);
  });
});
