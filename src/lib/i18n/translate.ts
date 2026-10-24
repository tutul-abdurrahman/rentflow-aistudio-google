/**
 * RentFlow — inline string selection.
 *
 * The whole translation rule lives here: the active language wins, and an
 * empty string falls back to the other language so a half-translated screen
 * never renders a blank label.
 */

import type { Lang } from './types';

/** Pick the text for a language. `t()` in the provider delegates here. */
export function pick(lang: Lang, bn: string, en: string): string {
  const primary = lang === 'bn' ? bn : en;
  const secondary = lang === 'bn' ? en : bn;
  return primary.length > 0 ? primary : secondary;
}
