import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import Input from '../components/Input';
import { useI18n } from '../lib/i18n';
import type { WaterSplitRule } from '../lib/types';

export default function AddProperty() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [electricityRate, setElectricityRate] = useState('');
  const [wasteFee, setWasteFee] = useState('');
  const [waterRule, setWaterRule] =
    useState<WaterSplitRule>('occupied_plus_one');
  const [waterFixedFee, setWaterFixedFee] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!name.trim()) {
      setError(t('প্রপার্টির নাম দিন।', 'Enter the property name.'));
      return;
    }

    const rateVal =
      electricityRate.trim() === '' ? 0 : Number.parseFloat(electricityRate);
    const wasteVal =
      wasteFee.trim() === '' ? 0 : Number.parseFloat(wasteFee);
    const fixedWaterVal =
      waterRule === 'fixed_per_room' && waterFixedFee.trim() !== ''
        ? Number.parseFloat(waterFixedFee)
        : 0;

    if (!Number.isFinite(rateVal) || rateVal < 0) {
      setError(
        t('সঠিক বিদ্যুৎ রেট লিখুন।', 'Enter a valid electricity rate.'),
      );
      return;
    }
    if (!Number.isFinite(wasteVal) || wasteVal < 0) {
      setError(t('সঠিক ওয়েস্ট ফি লিখুন।', 'Enter a valid waste fee.'));
      return;
    }
    if (!Number.isFinite(fixedWaterVal) || fixedWaterVal < 0) {
      setError(t('সঠিক পানির ফি লিখুন।', 'Enter a valid water fee.'));
      return;
    }

    setSubmitting(true);
    try {
      const created = await repo.createProperty({
        name: name.trim(),
        address: address.trim(),
        ownerPhone: ownerPhone.trim(),
        electricityRate: rateVal,
        wasteFee: wasteVal,
        waterSplitRule: waterRule,
        waterFixedFee: fixedWaterVal,
        midMonthRule: 'day_wise',
      });
      repo.setActivePropertyId(created.id);
      navigate('/pending-approval', { replace: true });
    } catch {
      setError(
        t(
          'নতুন প্রপার্টি তৈরি করা যায়নি। আবার চেষ্টা করুন।',
          'Could not create property. Please try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-4 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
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
              <path d="m15 18-6-6 6-6" />
            </svg>
            {t('ফিরে যান', 'Back')}
          </Link>
        </div>

        <section className="rounded-card border border-border bg-surface-raised p-5 sm:p-6">
          <h1 className="text-lg font-bold text-ink">
            {t('নতুন প্রপার্টি যোগ করুন', 'Add new property')}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {t(
              'নতুন প্রপার্টি তৈরি করার পর সুপার অ্যাডমিন অনুমোদন করলে ড্যাশবোর্ড চালু হবে।',
              'Once created, a Super Admin approval will activate the dashboard for this property.',
            )}
          </p>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
            <Input
              label={t('বাড়ির / প্রপার্টির নাম', 'Property name')}
              type="text"
              placeholder={t('যেমন: স্বপ্ননীড় — উত্তরা', 'e.g. Swapnaneer — Uttara')}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />

            <Input
              label={t('ঠিকানা', 'Address')}
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />

            <Input
              label={t('মালিকের মোবাইল নম্বর', 'Owner phone')}
              type="tel"
              inputMode="numeric"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={t('বিদ্যুৎ রেট (৳/ইউনিট)', 'Electricity rate (৳/unit)')}
                type="number"
                inputMode="decimal"
                step="0.01"
                prefix={t('৳', '৳')}
                value={electricityRate}
                onChange={(e) => setElectricityRate(e.target.value)}
              />
              <Input
                label={t('ওয়েস্ট ফি (৳/রুম/মাস)', 'Waste fee (৳/room/month)')}
                type="number"
                inputMode="numeric"
                prefix={t('৳', '৳')}
                value={wasteFee}
                onChange={(e) => setWasteFee(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="new-prop-water-rule"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('পানির বিল ভাগ করার নিয়ম', 'Water split rule')}
              </label>
              <select
                id="new-prop-water-rule"
                value={waterRule}
                onChange={(e) => setWaterRule(e.target.value as WaterSplitRule)}
                className="w-full rounded-input border border-border bg-surface-raised px-3.5 py-3 text-sm text-ink focus:border-border-focus"
              >
                <option value="occupied_plus_one">
                  {t(
                    'ব্যবহৃত ইউনিট ÷ (ব্যবহৃত রুম + ১)',
                    'Used units ÷ (occupied rooms + 1)',
                  )}
                </option>
                <option value="occupied_only">
                  {t(
                    'ব্যবহৃত ইউনিট ÷ ব্যবহৃত রুম',
                    'Used units ÷ occupied rooms',
                  )}
                </option>
                <option value="fixed_per_room">
                  {t('প্রতি রুম ফিক্সড ফি', 'Fixed fee per room')}
                </option>
                <option value="none">
                  {t('পানির বিল আলাদা নয়', 'No separate water charge')}
                </option>
              </select>
            </div>

            {waterRule === 'fixed_per_room' ? (
              <Input
                label={t('ফিক্সড পানি ফি (৳/রুম/মাস)', 'Fixed water fee (৳/room/month)')}
                type="number"
                inputMode="numeric"
                prefix={t('৳', '৳')}
                value={waterFixedFee}
                onChange={(e) => setWaterFixedFee(e.target.value)}
              />
            ) : null}

            {error ? (
              <p className="text-xs font-medium text-danger">{error}</p>
            ) : null}

            <div className="flex gap-3 pt-2">
              <Link
                to="/more"
                className="inline-flex flex-1 items-center justify-center rounded-button border border-secondary px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover"
              >
                {t('বাতিল', 'Cancel')}
              </Link>
              <Button type="submit" className="flex-1" disabled={submitting}>
                {submitting
                  ? t('তৈরি হচ্ছে…', 'Creating…')
                  : t('প্রপার্টি তৈরি করুন', 'Create property')}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
