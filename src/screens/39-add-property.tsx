import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button, { buttonClass } from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import { useI18n } from '../lib/i18n';
import type { WaterSplitRule } from '../lib/types';

export default function AddProperty() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, setLang, t } = useI18n();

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

    if (!name.trim() || !address.trim()) {
      setError(
        t(
          'জমা দেওয়ার আগে বাড়ির নাম ও ঠিকানা লিখুন।',
          'Enter the building name and address to submit.',
        ),
      );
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
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-10"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className={buttonClass({ variant: 'secondary', size: 'sm' })}
          >
            {t('← ড্যাশবোর্ডে ফিরুন', '← Back to dashboard')}
          </Link>

          <div
            className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] p-0.5"
            role="group"
            aria-label={t('ভাষা পরিবর্তন', 'Language toggle')}
          >
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
              className={
                lang === 'en'
                  ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
                  : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
              }
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={lang === 'bn'}
              onClick={() => setLang('bn')}
              className={
                lang === 'bn'
                  ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
                  : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
              }
            >
              {t('বাংলা', 'বাংলা')}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="inline-flex w-fit items-center rounded-full border border-[#93ACDF] bg-[#E3EAF8] px-3 py-1 text-xs font-bold text-[#2A468E]">
            {t('একাধিক বাড়ির মালিক', 'Multi-Property Owner')}
          </span>
          <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
            {t('আপনার অ্যাকাউন্টে আরেকটি বাড়ি যোগ করুন', 'Add another building to your account')}
          </h1>
          <p className="text-xs leading-relaxed text-[#4A5878]">
            {t(
              'নতুন বাড়ি চালুর আগে সুপার অ্যাডমিন অনুমোদনের অপেক্ষায় থাকবে। আপনার চালু বাড়িগুলো স্বাভাবিকভাবেই চলবে।',
              'New buildings are queued for Super Admin approval before monthly billing opens. Your active properties remain uninterrupted.',
            )}
          </p>
        </div>

        <div
          role="note"
          className="rounded-[8px] border border-[#D7DD7E] bg-[#F6F8D8] px-3.5 py-2.5 text-xs font-medium text-[#162347]"
        >
          {t(
            'প্রতিটি বাড়ির নিজস্ব মিটার রেট, ভাড়াটে এবং ৬-স্লিপ A4 বিল নম্বর আলাদা থাকবে।',
            'Each building keeps separate sub-meter rates, tenants, and 6-up A4 slip numbering.',
          )}
        </div>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <Input
            label={t('বাড়ির / প্রপার্টির নাম', 'Property Name')}
            type="text"
            placeholder={t('যেমন: শান্তি নিবাস', 'e.g. Shanti Nibash')}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />

          <Input
            label={t('বাড়ির ঠিকানা', 'Building Address')}
            type="text"
            placeholder={t('যেমন: বাসা ১৮, জয়দেবপুর, গাজীপুর', 'e.g. House 18, Joydebpur, Gazipur-1700')}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setError(null);
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('মালিকের মোবাইল নম্বর', 'Owner Contact Phone')}
              type="tel"
              inputMode="numeric"
              placeholder="01711-234567"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
            />
            <Input
              label={t('বিদ্যুৎ রেট (৳ / ইউনিট)', 'Electricity Rate (৳ / unit)')}
              type="number"
              inputMode="decimal"
              step="0.01"
              prefix={t('৳', '৳')}
              placeholder="8.00"
              value={electricityRate}
              onChange={(e) => setElectricityRate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('ময়লা ও সার্ভিস ফি (৳ / রুম)', 'Waste Fee (৳ / room)')}
              type="number"
              inputMode="numeric"
              prefix={t('৳', '৳')}
              placeholder="150"
              value={wasteFee}
              onChange={(e) => setWasteFee(e.target.value)}
            />
            <Select
              id="new-prop-water-rule"
              label={t('পানির বিল বণ্টন', 'Water Split Rule')}
              value={waterRule}
              onChange={(e) => setWaterRule(e.target.value as WaterSplitRule)}
            >
              <option value="occupied_plus_one">
                {t('মিটার ÷ (ভাড়া রুম + ১)', 'Metered ÷ (occupied + 1)')}
              </option>
              <option value="occupied_only">
                {t('মিটার ÷ ভাড়া রুম', 'Metered ÷ occupied rooms')}
              </option>
              <option value="fixed_per_room">
                {t('প্রতি রুমে নির্দিষ্ট', 'Fixed per room')}
              </option>
              <option value="none">
                {t('পানির বিল আলাদা নয়', 'No separate water charge')}
              </option>
            </Select>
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
            <div
              role="alert"
              className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#C92A2A]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex gap-3 border-t border-[rgba(22,35,71,0.11)] pt-4">
            <Link
              to="/more"
              className={buttonClass({ variant: 'secondary', className: 'flex-1' })}
            >
              {t('বাতিল', 'Cancel')}
            </Link>
            <Button type="submit" className="flex-1" disabled={submitting}>
              {submitting
                ? t('জমা হচ্ছে…', 'Submitting…')
                : t('অনুমোদনের জন্য জমা দিন →', 'Submit Property for Approval →')}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
