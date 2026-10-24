/**
 * RentFlow — i18n entry point.
 *
 * ```tsx
 * import { useI18n } from '../lib/i18n';
 *
 * const { lang, setLang, t, fmt } = useI18n();
 * ```
 *
 * See LANGUAGE.md at the repo root for the pattern, the glossary and the
 * screen migration checklist.
 */

export type { Formatter, I18n, Lang } from './types';

export { I18nContext, I18nProvider, createLanguageStore, useI18n } from './provider';
export type { LanguageStore } from './provider';

export { createFormatter, groupIndian, toBnDigits } from './format';

export { DEFAULT_LANG, LANG_STORAGE_KEY, readStoredLang, writeStoredLang } from './storage';

export { pick } from './translate';

export { loanStatusLabel, resolutionDescription, resolutionLabel } from './common';
export type { LoanStatusKey, ResolutionKey } from './common';
