/**
 * RentFlow — shared locale-aware labels.
 *
 * SIGNATURE (one shape, used everywhere):
 *   resolutionLabel(lang, key)
 *   resolutionDescription(lang, key)
 *   loanStatusLabel(lang, status)
 *
 * The language comes FIRST, the key second. Both languages live in the same
 * table so a screen worker translates a label and its description side by side
 * and cannot leave one of them behind.
 *
 * These replace the Bangla-only constants in `src/lib/view.ts`
 * (`RESOLUTION_LABELS`, `RESOLUTION_DESCRIPTIONS`, `LOAN_STATUS_LABELS`), which
 * stay in place until the screen migration is done.
 *
 * The key types are plain string unions so they stay compatible with
 * `MoveOutInput['resolution']` (src/lib/repository/types.ts) and `LoanStatus`
 * (src/lib/types.ts) — a caller can pass those values straight in.
 */

import type { Lang } from './types';

/** Move-out resolution keys — same union as `MoveOutInput['resolution']`. */
export type ResolutionKey = 'refund' | 'hold' | 'adjust';

/** Loan status keys — same union as `LoanStatus`. */
export type LoanStatusKey = 'active' | 'completed' | 'cancelled';

const RESOLUTION_LABELS: Record<Lang, Record<ResolutionKey, string>> = {
  bn: {
    refund: 'রিফান্ড',
    hold: 'হোল্ড',
    adjust: 'বকেয়ার সাথে সমন্বয়',
  },
  en: {
    refund: 'Refund',
    hold: 'Hold',
    adjust: 'Adjust against due',
  },
};

const RESOLUTION_DESCRIPTIONS: Record<Lang, Record<ResolutionKey, string>> = {
  bn: {
    refund: 'নগদে ফেরত দেওয়া হবে',
    hold: 'জমা টাকা পরের রুমে চলে যাবে',
    adjust: 'বকেয়ার কেটে বাকি টাকা ফেরত',
  },
  en: {
    refund: 'Refund in cash',
    hold: 'Deposit carries over to the next room',
    adjust: 'Deduct from due, return the rest',
  },
};

const LOAN_STATUS_LABELS: Record<Lang, Record<LoanStatusKey, string>> = {
  bn: {
    active: 'চলমান',
    completed: 'সম্পন্ন',
    cancelled: 'বন্ধ',
  },
  en: {
    active: 'Active',
    completed: 'Completed',
    cancelled: 'Cancelled',
  },
};

/** Move-out resolution title — 'রিফান্ড' | 'Refund'. */
export function resolutionLabel(lang: Lang, key: ResolutionKey): string {
  return RESOLUTION_LABELS[lang][key];
}

/** Move-out resolution explanation — 'নগদে ফেরত দেওয়া হবে' | 'Refund in cash'. */
export function resolutionDescription(lang: Lang, key: ResolutionKey): string {
  return RESOLUTION_DESCRIPTIONS[lang][key];
}

/** Loan status title — 'চলমান' | 'Active'. */
export function loanStatusLabel(lang: Lang, status: LoanStatusKey): string {
  return LOAN_STATUS_LABELS[lang][status];
}
