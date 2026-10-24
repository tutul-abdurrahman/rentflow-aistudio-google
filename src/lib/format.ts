/**
 * RentFlow — Bangla display formatting.
 *
 * Rule (handoff §4): Bangla UI text, Bengali display numerals (৳১২,৫০০),
 * ASCII form inputs, ৳ currency. Screens format at render time; data
 * stays ASCII everywhere else.
 *
 * The Bangla-only display helpers (bnDigits, bnNumber, groupTaka, bnTaka,
 * bnMonth, bnDate) are gone. Every screen formats through the language
 * layer's `fmt.*` now (see LANGUAGE.md), so a screen can no longer print
 * Bengali digits while the app is in English.
 */

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/** '০১৭১১' → '01711' — normalize Bengali-digit input back to ASCII */
export function asciiDigits(value: string): string {
  const table = BN_DIGITS as readonly string[];
  return value.replace(/[০-৯]/g, (d) => String(table.indexOf(d)));
}

/** Days in a 'YYYY-MM' month. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
