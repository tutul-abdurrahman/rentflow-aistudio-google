import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import RadioCard from '../components/RadioCard';
import { useI18n } from '../lib/i18n';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type FinanceKind,
} from '../lib/financeCategories';

/**
 * Screen 27 — নতুন এন্ট্রি (design-output/screens/27-add-income-expense.html).
 *
 * Locked fields: kind (আয় / ব্যয়), category, amount (ASCII input), date, note.
 * Save → addFinanceEntry → back to 26.
 */

type Kind = FinanceKind;

/** A message kept in both languages, so a language switch keeps it in sync. */
interface Message {
  bn: string;
  en: string;
}

const BUILDING_EXPENSES = EXPENSE_CATEGORIES.filter((c) => c.group === 'building');
const HOUSEHOLD_EXPENSES = EXPENSE_CATEGORIES.filter((c) => c.group === 'household');
const OTHER_EXPENSES = EXPENSE_CATEGORIES.filter((c) => c.group === 'other');

const SELECT_CLASS =
  'w-full min-h-[44px] appearance-none rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 pr-10 text-sm sm:text-base font-medium text-ink shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors hover:border-[#4B9CC2] focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]';

export default function AddIncomeExpense() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { t, fmt } = useI18n();

  const [propertyName, setPropertyName] = useState('');
  const [month, setMonth] = useState('');
  const [kind, setKind] = useState<Kind>('income');
  const [category, setCategory] = useState(INCOME_CATEGORIES[0].bn);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<Message | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const activeMonth = await repo.getActiveMonth();
      const property = await repo.getProperty();
      if (!alive) return;
      setMonth(activeMonth);
      setPropertyName(property.name);
      const today = new Date().toISOString().slice(0, 10);
      setDate(today.startsWith(activeMonth) ? today : `${activeMonth}-01`);
    })();
    return () => {
      alive = false;
    };
  }, [repo]);

  const chooseKind = (value: string) => {
    const next = value as Kind;
    setKind(next);
    setCategory(next === 'income' ? INCOME_CATEGORIES[0].bn : EXPENSE_CATEGORIES[0].bn);
  };

  const save = async () => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError({
        bn: '১ টাকার বেশি পরিমাণ লিখুন।',
        en: 'Enter an amount above ৳1.',
      });
      return;
    }
    setError(undefined);
    setSaving(true);
    try {
      await repo.addFinanceEntry({
        kind,
        category,
        amount: parsed,
        date,
        note: note.trim() || undefined,
      });
      navigate('/finance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t('নতুন এন্ট্রি', 'New entry')}
        subtitle={month ? `${propertyName} · ${fmt.month(month)}` : propertyName}
        backTo="/finance"
        backLabel={t('ফিরে যান', 'Go back')}
      />

      <div className="w-full">
        {/* ধরন */}
        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised px-5 py-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
          aria-label={t('এন্ট্রির ধরন', 'Entry type')}
        >
          <h2 className="font-display text-sm font-semibold text-ink">{t('ধরন', 'Type')}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('এন্ট্রির ধরন', 'Entry type')}>
            <RadioCard
              name="finance-kind"
              value="income"
              checked={kind === 'income'}
              onChange={chooseKind}
              title={t('আয়', 'Income')}
              className={kind === 'income' ? 'border-[#047857] bg-[#ECFDF5]' : undefined}
            />
            <RadioCard
              name="finance-kind"
              value="expense"
              checked={kind === 'expense'}
              onChange={chooseKind}
              title={t('ব্যয়', 'Expense')}
              className={kind === 'expense' ? 'border-[#C92A2A] bg-[#FEF2F2]' : undefined}
            />
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            {t(
              'আয় = ভাড়া, পার্কিং, পেনাল্টি, অন্যান্য · ব্যয় = বাড়ির খরচ, সংসার/ব্যক্তিগত খরচ ও অন্যান্য',
              'Income = rent, parking, others · Expense = building, household, personal & others',
            )}
          </p>
        </section>

        {/* বিবরণ */}
        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised px-5 py-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
          aria-label={t('এন্ট্রির বিবরণ', 'Entry details')}
        >
          <h2 className="font-display text-sm font-semibold text-ink">{t('বিবরণ', 'Details')}</h2>
          <div className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="finance-category"
                className="mb-1.5 block text-sm font-semibold text-ink"
              >
                {t('খাত', 'Category')}
              </label>
              <div className="relative">
                <select
                  id="finance-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className={SELECT_CLASS}
                >
                  {kind === 'income' ? (
                    INCOME_CATEGORIES.map((option) => (
                      <option key={option.bn} value={option.bn}>
                        {t(option.bn, option.en)}
                      </option>
                    ))
                  ) : (
                    <>
                      <optgroup label={t('বাড়ি ও ভবন খরচ', 'Building & Property')}>
                        {BUILDING_EXPENSES.map((option) => (
                          <option key={option.bn} value={option.bn}>
                            {t(option.bn, option.en)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={t('সংসার ও ব্যক্তিগত খরচ', 'Household & Personal')}>
                        {HOUSEHOLD_EXPENSES.map((option) => (
                          <option key={option.bn} value={option.bn}>
                            {t(option.bn, option.en)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={t('অন্যান্য', 'Others')}>
                        {OTHER_EXPENSES.map((option) => (
                          <option key={option.bn} value={option.bn}>
                            {t(option.bn, option.en)}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  )}
                </select>
                <svg
                  className="pointer-events-none absolute inset-y-0 right-3.5 my-auto text-ink-muted"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>

            <Input
              label={t('পরিমাণ', 'Amount')}
              prefix="৳"
              type="number"
              inputMode="decimal"
              min="0"
              className="tabular-nums"
              placeholder={fmt.digits(0)}
              value={amount}
              error={error ? t(error.bn, error.en) : undefined}
              onChange={(event) => {
                setError(undefined);
                setAmount(event.target.value);
              }}
            />

            <Input
              label={t('তারিখ', 'Date')}
              type="date"
              className="tabular-nums"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />

            <div>
              <label htmlFor="finance-note" className="mb-1.5 block text-sm font-semibold text-ink">
                {t('নোট', 'Note')}
              </label>
              <textarea
                id="finance-note"
                rows={3}
                placeholder={t(
                  'ইচ্ছা হলে — যেমন কোন রুম বা বিলের বিবরণ',
                  'Optional — e.g. which room or which bill',
                )}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="w-full resize-none rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm sm:text-base text-ink transition-colors hover:border-[#4B9CC2] placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
              />
            </div>
          </div>
        </section>

        {/* actions */}
        <div className="mt-4 flex flex-col-reverse gap-3 pb-1 sm:flex-row">
          <Link
            to="/finance"
            className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7] sm:w-auto"
          >
            {t('বাতিল', 'Cancel')}
          </Link>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex w-full min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 sm:w-auto"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            {t('সেভ করুন', 'Save')}
          </button>
        </div>
      </div>
    </>
  );
}
