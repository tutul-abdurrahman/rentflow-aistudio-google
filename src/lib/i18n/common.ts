/**
 * RentFlow — shared locale-aware labels.
 *
 * SIGNATURE (one shape, used everywhere):
 *   resolutionLabel(lang, key)
 *   resolutionDescription(lang, key)
 *   loanStatusLabel(lang, status)
 *   adjustmentTypeLabel(lang, stored)
 *
 * The language comes FIRST, the key second. Both languages live in the same
 * table so a screen worker translates a label and its description side by side
 * and cannot leave one of them behind.
 *
 * These replaced the Bangla-only constants that used to live in
 * `src/lib/view.ts` (`RESOLUTION_LABELS`, `RESOLUTION_DESCRIPTIONS`,
 * `LOAN_STATUS_LABELS`); those constants have since been removed, so this
 * module is now the only home for the shared labels.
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

/** Adjustment type keys — the three kinds screen 18 can create. */
export type AdjustmentTypeKey = 'units' | 'charge' | 'prev_due';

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

/**
 * The STORED adjustment label for each type — Bangla, because
 * repository.adjustBill() writes it into the bill line `detail`.
 *
 * This is DATA, not copy: it is persisted with the bill and is NEVER
 * rewritten — changing it would change every existing bill. The English name
 * of a stored label is resolved at RENDER time by `adjustmentTypeLabel()`.
 */
export const ADJUSTMENT_TYPE_LABELS: Record<AdjustmentTypeKey, string> = {
  units: 'অতিরিক্ত ইউনিট',
  charge: 'এককালীন চার্জ',
  prev_due: 'আগের বাকি',
};

/**
 * The English name of each stored label. The keys are read from
 * ADJUSTMENT_TYPE_LABELS so the Bangla label lives in exactly one place.
 */
const ADJUSTMENT_TYPE_NAMES_EN: Record<string, string> = {
  [ADJUSTMENT_TYPE_LABELS.units]: 'Extra units',
  [ADJUSTMENT_TYPE_LABELS.charge]: 'One-time charge',
  [ADJUSTMENT_TYPE_LABELS.prev_due]: 'Previous due',
};

/**
 * The display label for a STORED adjustment label.
 *
 * `stored` is the Bangla type name persisted in the bill line `detail`
 * ('অতিরিক্ত ইউনিট', 'এককালীন চার্জ', 'আগের বাকি'). Anything else is the
 * owner's own text and comes back UNCHANGED — owner text is never translated.
 *
 *   adjustmentTypeLabel('bn', 'অতিরিক্ত ইউনিট') → 'অতিরিক্ত ইউনিট'
 *   adjustmentTypeLabel('en', 'অতিরিক্ত ইউনিট') → 'Extra units'
 */
export function adjustmentTypeLabel(lang: Lang, stored: string): string {
  if (lang === 'bn') return stored;
  return Object.prototype.hasOwnProperty.call(ADJUSTMENT_TYPE_NAMES_EN, stored)
    ? ADJUSTMENT_TYPE_NAMES_EN[stored]
    : stored;
}
