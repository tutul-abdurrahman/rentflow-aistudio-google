/**
 * RentFlow — locale-bound formatter.
 *
 * Pure functions, no IO, no React. `createFormatter(lang)` returns the
 * `Formatter` for one language; the provider memoizes it on `lang`.
 *
 * Rules (locked with Tutul):
 * - Bangla displays Bengali numerals (১২,৩৪৫); English displays Western
 *   numerals (12,345). Digit substitution happens at render time only — data
 *   stays ASCII.
 * - Grouping is Indian/Bangla grouping in BOTH languages: last three digits,
 *   then pairs (1234567 → '12,34,567').
 * - The currency symbol is '৳' in both languages (never 'BDT').
 * - English month names are January…December; English dates are
 *   '14 August 2026'.
 * - English phone grouping is the same as Bangla: '01712-111002'.
 *
 * This file is self-contained on purpose: `src/lib/format.ts` still holds the
 * old Bangla-only helpers (screen workers migrate away from them in a later
 * pass) and will be cleaned up then — so nothing here depends on it.
 */

import type { Formatter, Lang } from './types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নোভেম্বর',
  'ডিসেম্বর',
] as const;

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** '01711' → '০১৭১১'. Every ASCII digit becomes its Bengali counterpart. */
export function toBnDigits(value: string): string {
  return value.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

/**
 * Indian/Bangla digit grouping: 12345 → '12,345'; 1234567 → '12,34,567'.
 * Negative amounts keep the minus sign in front.
 */
export function groupIndian(value: number): string {
  const neg = value < 0;
  const abs = Math.abs(value);
  let s = String(Math.round(abs));
  if (s.length > 3) {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    s = `${rest},${last3}`;
  }
  return (neg ? '-' : '') + s;
}

/** 'YYYY-MM' → { year, month } (1-based month), or null when unparseable. */
function parseMonth(month: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(month.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]);
  if (!Number.isFinite(year) || index < 1 || index > 12) return null;
  return { year, month: index };
}

/** 'YYYY-MM-DD' (a trailing time part is ignored) → { year, month, day }. */
function parseDate(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || index < 1 || index > 12) return null;
  if (!Number.isFinite(day) || day < 1 || day > 31) return null;
  return { year, month: index, day };
}

/**
 * Build the formatter for one language.
 *
 * Unparseable input is returned unchanged (never a crash, never 'NaN') so a
 * malformed month string shows as-is instead of blanking a screen.
 */
export function createFormatter(lang: Lang): Formatter {
  /** Digit substitution for the active language — English keeps ASCII digits. */
  const display = (value: string): string => (lang === 'bn' ? toBnDigits(value) : value);

  return {
    digits(value) {
      return display(String(value));
    },

    number(value) {
      return display(groupIndian(value));
    },

    taka(value) {
      return `৳${display(groupIndian(value))}`;
    },

    month(month) {
      const parsed = parseMonth(month);
      if (!parsed) return month;
      const name = lang === 'bn' ? BN_MONTHS[parsed.month - 1] : EN_MONTHS[parsed.month - 1];
      return `${name} ${display(String(parsed.year))}`;
    },

    date(iso) {
      const parsed = parseDate(iso);
      if (!parsed) return iso;
      const name = lang === 'bn' ? BN_MONTHS[parsed.month - 1] : EN_MONTHS[parsed.month - 1];
      if (lang === 'bn') {
        return `${toBnDigits(String(parsed.day))} ${name} ${toBnDigits(String(parsed.year))}`;
      }
      return `${parsed.day} ${name} ${parsed.year}`;
    },

    phone(phone) {
      // Spaces and dashes are dropped first so '01712 111002' groups the same
      // way as '01712111002'.
      const raw = String(phone).replace(/[\s-]/g, '');
      const digits = display(raw);
      return digits.length === 11 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
    },

    installment(paid, total) {
      const p = display(String(paid));
      const t = display(String(total));
      return lang === 'bn' ? `${p}/${t} কিস্তি` : `${p}/${t} installments`;
    },
  };
}
