/**
 * RentFlow — i18n types.
 *
 * The language layer is deliberately dependency-free: no i18n library, no
 * dictionary file, no key registry. Every string is written inline at the call
 * site as `t('বাংলা', 'Bangla')` so parallel screen workers never collide on a
 * shared catalogue.
 *
 * Bangla is the default; English is the alternate. See LANGUAGE.md at the repo
 * root for the pattern, the glossary and the migration checklist.
 */

/** The two supported UI languages. Bangla is the default. */
export type Lang = 'bn' | 'en';

/**
 * Locale-bound display helpers. One shape for both languages — the same
 * method produces Bangla or English output depending on the language the
 * formatter was built for.
 */
export interface Formatter {
  /** '01711' → '০১৭১১' (bn) | '01711' (en) */
  digits(value: string | number): string;
  /** 12345 → '১২,৩৪৫' (bn) | '12,345' (en) — Indian/Bangla grouping in both */
  number(value: number): string;
  /** 12345 → '৳১২,৩৪৫' (bn) | '৳12,345' (en) — ৳ in both, never "BDT" */
  taka(value: number): string;
  /** '2026-08' → 'আগস্ট ২০২৬' (bn) | 'August 2026' (en) */
  month(month: string): string;
  /** '2026-08-14' → '১৪ আগস্ট ২০২৬' (bn) | '14 August 2026' (en) */
  date(iso: string): string;
  /** '01712111002' → '০১৭১২-১১১০০২' (bn) | '01712-111002' (en) */
  phone(phone: string): string;
  /** (2, 5) → '২/৫ কিস্তি' (bn) | '2/5 installments' (en) */
  installment(paid: number, total: number): string;
}

/** What `useI18n()` returns. */
export interface I18n {
  /** the active language */
  lang: Lang;
  /** switch language and persist it (never throws) */
  setLang: (lang: Lang) => void;
  /** pick the text for the active language */
  t: (bn: string, en: string) => string;
  /** locale-bound formatter for this language */
  fmt: Formatter;
}
