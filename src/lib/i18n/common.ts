/**
 * RentFlow — shared locale-aware labels.
 *
 * SIGNATURE (one shape, used everywhere):
 *   resolutionLabel(lang, key)
 *   resolutionDescription(lang, key)
 *   adjustmentTypeLabel(lang, stored)
 *
 * The language comes FIRST, the key second. Both languages live in the same
 * table so a screen worker translates a label and its description side by side
 * and cannot leave one of them behind.
 *
 * These replaced the Bangla-only constants that used to live in
 * `src/lib/view.ts` (`RESOLUTION_LABELS`, `RESOLUTION_DESCRIPTIONS`);
 * those constants have since been removed, so this module is now the only
 * home for the shared labels.
 *
 * The key types are plain string unions so they stay compatible with
 * `MoveOutInput['resolution']` (src/lib/repository/types.ts) — a caller can
 * pass those values straight in.
 */

import type { WaterSplitRule } from '../types';
import type { Lang } from './types';

/** Move-out resolution keys — same union as `MoveOutInput['resolution']`. */
export type ResolutionKey = 'refund' | 'hold' | 'adjust';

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

/** Move-out resolution title — 'রিফান্ড' | 'Refund'. */
export function resolutionLabel(lang: Lang, key: ResolutionKey): string {
  return RESOLUTION_LABELS[lang][key];
}

/** Move-out resolution explanation — 'নগদে ফেরত দেওয়া হবে' | 'Refund in cash'. */
export function resolutionDescription(lang: Lang, key: ResolutionKey): string {
  return RESOLUTION_DESCRIPTIONS[lang][key];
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
 * The separator between a stored type name and the numbers that follow it.
 * The engine writes adjustment details as '<type name> · <units> × <rate>'.
 */
const DETAIL_SEPARATOR = ' · ';

/**
 * The display label for a STORED adjustment label.
 *
 * `stored` is the Bangla type name persisted in the bill line `detail`
 * ('অতিরিক্ত ইউনিট', 'এককালীন চার্জ', 'আগের বাকি'). A units adjustment also
 * stores its unit count and the rate it was priced at, so the detail reads
 * '<type name> · <units> × <rate>' — the TYPE NAME STAYS FIRST, and only the
 * name is translated; the numbers are left exactly as stored. Anything else is
 * the owner's own text and comes back UNCHANGED — owner text is never
 * translated.
 *
 *   adjustmentTypeLabel('bn', 'অতিরিক্ত ইউনিট')            → 'অতিরিক্ত ইউনিট'
 *   adjustmentTypeLabel('en', 'অতিরিক্ত ইউনিট')            → 'Extra units'
 *   adjustmentTypeLabel('en', 'অতিরিক্ত ইউনিট · 10 × 7.5')  → 'Extra units · 10 × 7.5'
 *   adjustmentTypeLabel('en', 'নতুন কল')                     → 'নতুন কল' (owner text)
 */
export function adjustmentTypeLabel(lang: Lang, stored: string): string {
  if (lang === 'bn') return stored;
  const separatorAt = stored.indexOf(DETAIL_SEPARATOR);
  if (separatorAt !== -1) {
    // A compound detail: translate the type name, leave the numbers alone.
    const typeName = stored.slice(0, separatorAt);
    const figures = stored.slice(separatorAt);
    if (Object.prototype.hasOwnProperty.call(ADJUSTMENT_TYPE_NAMES_EN, typeName)) {
      return ADJUSTMENT_TYPE_NAMES_EN[typeName] + figures;
    }
    return stored;
  }
  return Object.prototype.hasOwnProperty.call(ADJUSTMENT_TYPE_NAMES_EN, stored)
    ? ADJUSTMENT_TYPE_NAMES_EN[stored]
    : stored;
}

export function waterSplitRuleLabel(lang: Lang, rule: WaterSplitRule): string {
  const table: Record<Lang, Record<WaterSplitRule, string>> = {
    bn: {
      occupied_plus_one: 'ভাড়া-থাকা রুম + ১ (মালিক ১ ভাগ)',
      occupied_only: 'শুধু ভাড়া-থাকা রুমের মধ্যে ভাগ',
      fixed_per_room: 'প্রতি রুমে নির্দিষ্ট টাকা',
      none: 'পানির বিল আলাদাভাবে হিসাব হবে না',
    },
    en: {
      occupied_plus_one: 'Occupied rooms + 1 (owner bears 1 share)',
      occupied_only: 'Split among occupied rooms only',
      fixed_per_room: 'Fixed amount per room',
      none: 'No water charge',
    },
  };
  return table[lang][rule];
}

export function extraChargeLabel(lang: Lang, stored?: string): string {
  if (!stored || stored === 'অতিরিক্ত চার্জ') {
    return lang === 'bn' ? 'অতিরিক্ত চার্জ' : 'Extra charge';
  }
  return stored;
}
