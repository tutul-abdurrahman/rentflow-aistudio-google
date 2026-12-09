import type { I18n } from './i18n';

export type FinanceKind = 'income' | 'expense';
export type ExpenseGroupKey = 'building' | 'household' | 'other';

export interface FinanceCategoryOption {
  /** Stored canonical value (Bangla label, backward-compatible with live DB). */
  bn: string;
  en: string;
  group?: ExpenseGroupKey;
}

export const INCOME_CATEGORIES: readonly FinanceCategoryOption[] = [
  { bn: 'ভাড়া', en: 'Rent' },
  { bn: 'পার্কিং', en: 'Parking' },
  { bn: 'পেনাল্টি', en: 'Penalty' },
  { bn: 'সার্ভিস চার্জ', en: 'Service charge' },
  { bn: 'অন্যান্য', en: 'Others' },
];

export const EXPENSE_CATEGORIES: readonly FinanceCategoryOption[] = [
  // Building / Property expenses
  { bn: 'মেরামত', en: 'Building repair & maintenance', group: 'building' },
  { bn: 'বিদ্যুৎ বিল', en: 'Common electricity bill', group: 'building' },
  { bn: 'পানি ও গ্যাস বিল', en: 'Water & gas bill', group: 'building' },
  { bn: 'ওয়েস্ট', en: 'Waste & cleaning', group: 'building' },
  { bn: 'স্টাফ বেতন', en: 'Staff / Caretaker salary', group: 'building' },

  // Owner Household & Family / Personal expenses
  { bn: 'সংসার ও বাজার', en: 'Household & groceries', group: 'household' },
  { bn: 'পরিবার ও ব্যক্তিগত', en: 'Family & personal', group: 'household' },
  { bn: 'চিকিৎসা ও শিক্ষা', en: 'Medical & education', group: 'household' },
  { bn: 'বাসার ইউটিলিটি ও ইন্টারনেট', en: 'Home utilities & internet', group: 'household' },
  { bn: 'যাতায়াত ও জ্বালানি', en: 'Transport & fuel', group: 'household' },

  // Others
  { bn: 'অন্যান্য', en: 'Others', group: 'other' },
];

const LEGACY_EN_LABELS: Record<string, { bn: string; en: string }> = {
  'ভাড়া আদায়': { bn: 'ভাড়া আদায়', en: 'Rent collection' },
  'ইউটিলিটি বিল': { bn: 'ইউটিলিটি বিল', en: 'Utility bill' },
  'লোন': { bn: 'লোন', en: 'Loan' },
  'লোন কিস্তি': { bn: 'লোন কিস্তি', en: 'Loan installment' },
};

const ALL_BY_BN = new Map<string, { bn: string; en: string }>();
for (const item of INCOME_CATEGORIES) {
  ALL_BY_BN.set(item.bn, item);
}
for (const item of EXPENSE_CATEGORIES) {
  ALL_BY_BN.set(item.bn, item);
}
for (const [key, pair] of Object.entries(LEGACY_EN_LABELS)) {
  ALL_BY_BN.set(key, pair);
}

/**
 * Translate a stored `FinanceEntry.category` (Bangla key) into the active UI
 * language. Unknown owner-entered labels pass through untouched.
 */
export function financeCategoryLabel(
  stored: string,
  t: I18n['t'],
): string {
  const found = ALL_BY_BN.get(stored);
  if (!found) return stored;
  return t(found.bn, found.en);
}
