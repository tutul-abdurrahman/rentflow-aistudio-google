import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import { useRepository } from '../app/repository';
import { useI18n, type Lang } from '../lib/i18n';
import type { WaterSplitRule } from '../lib/types';

/**
 * 07 — বাড়ি সেটআপ (bare shell, Cobalt-Ivory Design System).
 * Wizard: ভাষা বাছাই → বাড়ির তথ্য → রুম ও রেট.
 * Owner-entered rates (no forced presets), water split rule + mid-month rule,
 * and optional initial room generation when approved.
 */

type Step = 1 | 2 | 3;

function stepTitle(step: Step, t: (bn: string, en: string) => string): string {
  if (step === 1) return t('ভাষা বাছাই', 'Choose a language');
  if (step === 2) return t('বাড়ির তথ্য', 'Property details');
  return t('রুম ও রেট', 'Rooms and rates');
}

function AuthTopBar() {
  const { lang, setLang, t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        to="/welcome"
        className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[-0.025em] text-[#162347]"
      >
        <span
          className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.08)]"
          aria-hidden="true"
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
          >
            <path d="M4 20V7l8-4 8 4v13" />
            <path d="M9 20v-7h6v7" />
            <path d="M9 9h6" />
          </svg>
        </span>
        <span>RentFlow</span>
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
  );
}

function HomeIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z" />
      <path d="M2 12h20" />
      <path d="M12 2c2.5 2.6 4 6.3 4 10s-1.5 7.4-4 10c-2.5-2.6-4-6.3-4-10s1.5-7.4 4-10z" />
    </svg>
  );
}

function CheckIcon({ size = 12, strokeWidth = 2.4 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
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
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg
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
      <path d="M5 12h14" />
    </svg>
  );
}

interface LangCardProps {
  selected: boolean;
  onSelect: () => void;
  label: string;
  sub: string;
  icon: ReactNode;
}

function LangCard({ selected, onSelect, label, sub, icon }: LangCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`relative flex cursor-pointer flex-col items-center rounded-[10px] border p-4 text-center transition-colors ${
        selected
          ? 'border-[#2A468E] bg-[#EBF0FA]'
          : 'border-[rgba(22,35,71,0.16)] bg-white hover:border-[#4B9CC2] hover:bg-[#F6F8EC]'
      }`}
    >
      <span
        className={`absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#2A468E] text-white transition-opacity ${
          selected ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      >
        <CheckIcon />
      </span>
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full ${
          selected
            ? 'bg-[#2A468E] text-white'
            : 'bg-[#F6F8EC] text-[#4A5878]'
        }`}
      >
        {icon}
      </span>
      <span className="mt-3 text-base font-semibold text-[#162347]">{label}</span>
      <span className="mt-0.5 text-xs text-[#4A5878]">{sub}</span>
    </button>
  );
}

function buildRoomNumber(prefix: string, index: number): string {
  const clean = prefix.trim();
  if (/^\d+$/.test(clean)) {
    const start = Number.parseInt(clean, 10);
    return String(start + index);
  }
  if (clean.length > 0) {
    return `${clean}${index + 1}`;
  }
  return String(101 + index);
}

export default function Onboarding() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, setLang, t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<Step>(1);
  const [existingPropertyId, setExistingPropertyId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [midMonthRule, setMidMonthRule] = useState<'day_wise' | 'full_month'>('day_wise');
  const [waterRule, setWaterRule] = useState<WaterSplitRule>('occupied_plus_one');
  const [waterFixedFee, setWaterFixedFee] = useState('');
  const [propertyError, setPropertyError] = useState(false);
  const [ratesError, setRatesError] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [roomCount, setRoomCount] = useState(6);
  const [roomPrefix, setRoomPrefix] = useState('101');
  const [defaultRent, setDefaultRent] = useState('');
  const [skipRooms, setSkipRooms] = useState(false);
  const [initialRooms, setInitialRooms] = useState(0);
  const [rate, setRate] = useState('');
  const [waste, setWaste] = useState('');

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const tolerant = async <T,>(call: Promise<T>): Promise<T | null> => {
      try {
        return await call;
      } catch (error) {
        if (error instanceof Error && error.message === 'PROPERTY_NOT_FOUND') return null;
        throw error;
      }
    };
    (async () => {
      const [properties, rooms] = await Promise.all([
        repo.listMyProperties().catch(() => []),
        tolerant(repo.listRooms()),
      ]);
      if (!active) return;
      const property = properties[0] ?? null;
      if (property && property.id) {
        setExistingPropertyId(property.id);
        setName(property.name);
        setAddress(property.address);
        setPhone(property.ownerPhone);
        setRate(property.electricityRate > 0 ? String(property.electricityRate) : '');
        setWaste(property.wasteFee >= 0 ? String(property.wasteFee) : '');
        setMidMonthRule(property.midMonthRule);
        setWaterRule(property.waterSplitRule);
        setWaterFixedFee(property.waterFixedFee > 0 ? String(property.waterFixedFee) : '');
      }
      setInitialRooms(rooms?.length ?? 0);
      setRoomCount((rooms?.length ?? 0) > 0 ? (rooms?.length ?? 0) : 6);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [repo]);

  function selectLanguage(next: Lang) {
    setLang(next);
    repo.updateProfileLanguage(next).catch(() => {});
  }

  function goNext() {
    setSubmitError(null);
    if (step === 2) {
      const ok = name.trim().length > 0 && address.trim().length > 0;
      setPropertyError(!ok);
      if (!ok) return;
    }
    if (step === 3) {
      const rateValue = Number.parseFloat(rate);
      const wasteValue = Number.parseInt(waste, 10);
      const fixedWaterVal =
        waterRule === 'fixed_per_room' && waterFixedFee.trim() !== ''
          ? Number.parseFloat(waterFixedFee)
          : 0;
      const rentValue = Number.parseFloat(defaultRent);
      const needsRooms = initialRooms === 0 && !skipRooms;
      const rentOk =
        !needsRooms ||
        (defaultRent.trim() !== '' && Number.isFinite(rentValue) && rentValue > 0);
      const ratesOk =
        rate !== '' &&
        Number.isFinite(rateValue) &&
        rateValue > 0 &&
        waste !== '' &&
        Number.isFinite(wasteValue) &&
        wasteValue >= 0 &&
        Number.isFinite(fixedWaterVal) &&
        fixedWaterVal >= 0 &&
        rentOk;
      setRatesError(!ratesOk);
      if (!ratesOk) return;
      void finish();
      return;
    }
    setStep((current) => (current + 1) as Step);
  }

  function goBack() {
    setStep((current) => (current - 1) as Step);
  }

  async function finish() {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const rateNum = Number.parseFloat(rate);
      const wasteNum = Number.parseInt(waste, 10);
      const fixedWaterNum =
        waterRule === 'fixed_per_room' && waterFixedFee.trim() !== ''
          ? Number.parseFloat(waterFixedFee)
          : 0;

      let savedProperty;
      if (existingPropertyId) {
        repo.setActivePropertyId(existingPropertyId);
        savedProperty = await repo.updateProperty({
          name: name.trim(),
          address: address.trim(),
          ownerPhone: phone.trim(),
          electricityRate: rateNum,
          wasteFee: wasteNum,
          waterSplitRule: waterRule,
          waterFixedFee: fixedWaterNum,
          midMonthRule,
        });
      } else {
        savedProperty = await repo.createProperty({
          name: name.trim(),
          address: address.trim(),
          ownerPhone: phone.trim(),
          electricityRate: rateNum,
          wasteFee: wasteNum,
          waterSplitRule: waterRule,
          waterFixedFee: fixedWaterNum,
          midMonthRule,
        });
      }

      if (initialRooms === 0 && !skipRooms && savedProperty.approvalStatus === 'approved') {
        const rentNum = Number.parseFloat(defaultRent);
        const prefix = roomPrefix.trim() || '101';
        for (let index = 0; index < roomCount; index += 1) {
          await repo.addRoom({
            number: buildRoomNumber(prefix, index),
            rent: rentNum,
          });
        }
      }

      setSubmitting(false);
      if (savedProperty.approvalStatus !== 'approved') {
        navigate('/pending-approval', { replace: true });
      } else {
        navigate('/onboarding/success', { replace: true });
      }
    } catch {
      setSubmitting(false);
      setSubmitError(
        t(
          'সেটআপ সেভ করা যায়নি। আবার চেষ্টা করুন।',
          'Could not save setup. Please try again.',
        ),
      );
    }
  }

  if (loading) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-[#F8FBE2]"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-[#C8CFE0] border-t-[#2A468E]"
          aria-hidden="true"
        />
      </div>
    );
  }

  const stepNumber = fmt.digits(step);
  const currencyPrefix = t('৳', '৳');
  const needsRooms = initialRooms === 0 && !skipRooms;
  const previewFirst = buildRoomNumber(roomPrefix.trim() || '101', 0);
  const previewLast = buildRoomNumber(
    roomPrefix.trim() || '101',
    Math.max(0, roomCount - 1),
  );
  const planHint =
    roomCount <= 3
      ? t(
          'স্টার্টার (১–৩ রুম) · ৬ মাসের জন্য ৳০ ফ্রি',
          'Starter (1–3 rooms) · ৳0 for 6 months',
        )
      : t(
          `বিল্ডিং পার-রুম (৪–৫০০) · ${fmt.taka(roomCount <= 5 ? 199 : roomCount * 35)}/মাস (১৪ দিনের ট্রায়াল)`,
          `Building Per-Room (4–500) · ${fmt.taka(roomCount <= 5 ? 199 : roomCount * 35)}/mo (14-day full trial)`,
        );

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-8"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <AuthTopBar />

        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full border border-[#D7DD7E] bg-[#F6F8D8] px-3 py-1 text-xs font-bold text-[#565E0E]">
              {t('প্রথম বাড়ি সেটআপ', 'First Building Setup')} ·{' '}
              {t(`ধাপ ${stepNumber}/${fmt.digits(3)}`, `Step ${stepNumber}/3`)}
            </span>
            <span className="text-xs font-semibold text-[#162347]">
              {stepTitle(step, t)}
            </span>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {[1, 2, 3].map((index) => (
              <span
                key={index}
                className={`h-1 flex-1 rounded-full ${
                  step >= index ? 'bg-[#2A468E]' : 'bg-[rgba(22,35,71,0.11)]'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
                {t('ভাষা বাছাই করুন', 'Choose your language')}
              </h1>
              <p className="text-xs text-[#4A5878]">
                {lang === 'bn'
                  ? t('অ্যাপটি বাংলায় চলবে। পরে প্রোফাইল থেকে বদলানো যাবে।', 'The app runs in Bangla. You can switch anytime.')
                  : t('অ্যাপটি ইংরেজিতে চলবে। পরে প্রোফাইল থেকে বদলানো যাবে।', 'The app runs in English. You can switch anytime.')}
              </p>
            </div>

            <div
              className="grid grid-cols-2 gap-3"
              role="radiogroup"
              aria-label={t('ভাষা বাছাই', 'Choose a language')}
            >
              <LangCard
                selected={lang === 'bn'}
                onSelect={() => selectLanguage('bn')}
                label={t('বাংলা', 'বাংলা')}
                sub={t('মাতৃভাষা', 'Bangla default')}
                icon={<HomeIcon />}
              />
              <LangCard
                selected={lang === 'en'}
                onSelect={() => selectLanguage('en')}
                label="English"
                sub={t('ইংরেজি', 'English UI')}
                icon={<GlobeIcon />}
              />
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
                {t('বাড়ির তথ্য দিন', 'Property details')}
              </h1>
              <p className="text-xs text-[#4A5878]">
                {t(
                  'বিল আর ৬-স্লিপ A4 কাগজের জন্য বাড়ির নাম ও ঠিকানা দিন।',
                  'Enter the building name and address for bills and 6-up A4 slips.',
                )}
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <Input
                label={t('বাড়ি / প্রপার্টির নাম', 'Building / Property Name')}
                type="text"
                placeholder={t('যেমন: জান্নাত ভিলা', 'e.g. Green View Tower')}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setPropertyError(false);
                }}
                error={
                  propertyError && !name.trim()
                    ? t('বাড়ির নাম দিন।', 'Enter the property name.')
                    : undefined
                }
              />
              <Input
                label={t('সম্পূর্ণ ঠিকানা', 'Full Address')}
                type="text"
                placeholder={t('যেমন: মিরপুর-১০, ঢাকা-১২১৬', 'e.g. Sector 7, Uttara, Dhaka-1230')}
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setPropertyError(false);
                }}
                error={
                  propertyError && !address.trim()
                    ? t('ঠিকানা দিন।', 'Enter the address.')
                    : undefined
                }
              />
              <Input
                label={t('মালিকের মোবাইল নম্বর', 'Owner phone')}
                type="tel"
                inputMode="numeric"
                placeholder="01711-234567"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />

              <Select
                id="ob-mid-rule"
                label={t('মাঝ-মাসে উঠলে ভাড়ার নিয়ম', 'Mid-Month Move-In Rule')}
                value={midMonthRule}
                onChange={(e) =>
                  setMidMonthRule(e.target.value as 'day_wise' | 'full_month')
                }
              >
                <option value="day_wise">
                  {t('দিনভিত্তিক হিসাব (ডিফল্ট)', 'Day-wise pro-rata (Default)')}
                </option>
                <option value="full_month">
                  {t('পুরো মাসের ভাড়া', 'Full month rent')}
                </option>
              </Select>
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
                {t(
                  'আপনার বাড়ি ও ইউটিলিটি নিয়ম ঠিক করুন',
                  'Set up your building & utility rules',
                )}
              </h1>
              <p className="text-xs text-[#4A5878]">
                {t(
                  'রেট সম্পূর্ণ মালিকের নিজের—কোনো প্রিসেট চাপানো হয় না এবং পুরনো বিল বদলায় না।',
                  'Rates are owner-entered—RentFlow never forces presets. Changes only affect future months.',
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={t('বিদ্যুৎ রেট (৳ / ইউনিট)', 'Electricity rate (৳/unit)')}
                type="number"
                inputMode="decimal"
                step="0.01"
                prefix={currencyPrefix}
                placeholder="e.g. 8.00"
                helper={t('DESCO / DPDC / BREB বিল অনুযায়ী', 'Matches DESCO / DPDC / BREB slab')}
                value={rate}
                error={
                  ratesError && rate === ''
                    ? t('বিদ্যুৎ রেট লিখুন', 'Enter the electricity rate')
                    : undefined
                }
                onChange={(event) => setRate(event.target.value)}
              />
              <Input
                label={t('ময়লা ও সার্ভিস ফি (৳ / রুম)', 'Waste fee (৳/room/month)')}
                type="number"
                inputMode="numeric"
                prefix={currencyPrefix}
                placeholder="e.g. 200"
                value={waste}
                error={
                  ratesError && waste === ''
                    ? t('ওয়েস্ট ফি লিখুন', 'Enter the waste fee')
                    : undefined
                }
                onChange={(event) => setWaste(event.target.value)}
              />
            </div>

            {/* Water Split Rule + ? Disclosure */}
            <div className="flex flex-col gap-2.5 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-semibold text-[#162347]">
                    {t('পানির বিল বণ্টন নিয়ম', 'Water Split Rule')}
                  </strong>
                  <details className="group relative inline-block">
                    <summary
                      aria-label={t('মালিক +১ পানির ভাগ ব্যাখ্যা', 'Explain occupied plus 1 water split')}
                      className="inline-flex h-5 w-5 cursor-pointer list-none items-center justify-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] text-[11px] font-bold text-[#1A6588] select-none transition-colors hover:border-[#2A468E] hover:bg-[#2A468E] hover:text-white group-open:border-[#2A468E] group-open:bg-[#2A468E] group-open:text-white [&::-webkit-details-marker]:hidden"
                    >
                      ?
                    </summary>
                    <div className="relative z-25 mt-2 w-[min(290px,calc(100vw-64px))] rounded-[8px] border border-[#8CC3DD] bg-white px-3 py-2.5 text-xs leading-relaxed text-[#4A5878] shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09),0_24px_48px_-18px_rgba(24,38,78,0.20)] sm:absolute sm:left-0 sm:w-[290px]">
                      {t(
                        'বাড়িওয়ালা ১টি পূর্ণ ভাগ (+১) বহন করেন। যেমন ৪৪২ ইউনিট ÷ (১২ ভাড়া রুম + ১ মালিক) = ৩৪ ইউনিট। খালি রুমে বিল ৳০।',
                        'The building owner bears 1 full share (+1). Example: 442 water units ÷ (12 occupied rooms + 1 owner share) = 34u/room. Vacant rooms pay ৳0.',
                      )}
                    </div>
                  </details>
                </div>
                <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 font-mono text-xs font-semibold text-[#1A6588]">
                  ÷ (occupied + 1)
                </span>
              </div>

              <Select
                id="ob-water-rule"
                aria-label={t('পানির বিল বণ্টন নিয়ম', 'Water split rule')}
                value={waterRule}
                onChange={(e) => setWaterRule(e.target.value as WaterSplitRule)}
              >
                <option value="occupied_plus_one">
                  {t(
                    'মিটারভিত্তিক: মোট ইউনিট ÷ (ভাড়া রুম + ১ মালিক)',
                    'Metered: used units ÷ (occupied rooms + 1 owner)',
                  )}
                </option>
                <option value="occupied_only">
                  {t(
                    'মিটারভিত্তিক: মোট ইউনিট ÷ ভাড়া রুম',
                    'Metered: used units ÷ occupied rooms',
                  )}
                </option>
                <option value="fixed_per_room">
                  {t('প্রতি ভাড়া রুমে নির্দিষ্ট মাসিক ফি', 'Fixed monthly fee per occupied room')}
                </option>
                <option value="none">
                  {t('পানির বিল আলাদা নয়', 'No separate water charge')}
                </option>
              </Select>

              {waterRule === 'fixed_per_room' ? (
                <Input
                  label={t('ফিক্সড পানি ফি (৳/রুম/মাস)', 'Fixed water fee (৳/room/month)')}
                  type="number"
                  inputMode="numeric"
                  prefix={currencyPrefix}
                  value={waterFixedFee}
                  onChange={(e) => setWaterFixedFee(e.target.value)}
                />
              ) : null}
            </div>

            {initialRooms === 0 ? (
              <>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] px-3.5 py-2.5 text-sm text-[#162347]">
                  <input
                    type="checkbox"
                    checked={skipRooms}
                    onChange={(e) => {
                      setSkipRooms(e.target.checked);
                      setRatesError(false);
                    }}
                    className="h-4 w-4 accent-[#2A468E]"
                  />
                  <span>{t('রুম পরে যোগ করব', 'Add rooms later')}</span>
                </label>

                {!skipRooms ? (
                  <div className="flex flex-col gap-3 rounded-[10px] border border-[rgba(22,35,71,0.16)] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#162347]">
                          {t('মোট ভাড়া রুম সংখ্যা', 'Total Rentable Rooms')}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4A5878]">{planHint}</p>
                      </div>
                      <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-[#8CC3DD] bg-white">
                        <button
                          type="button"
                          aria-label={t('রুম সংখ্যা কমান', 'Decrease number of rooms')}
                          onClick={() => setRoomCount((value) => Math.max(1, value - 1))}
                          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center bg-[#ECF6FB] text-[#2A468E] transition-colors hover:bg-[#DFF0F7]"
                        >
                          <MinusIcon />
                        </button>
                        <span className="inline-flex h-10 w-12 items-center justify-center border-x border-[#8CC3DD] font-mono text-base font-bold tabular-nums text-[#162347]">
                          {fmt.digits(roomCount)}
                        </span>
                        <button
                          type="button"
                          aria-label={t('রুম সংখ্যা বাড়ান', 'Increase number of rooms')}
                          onClick={() => setRoomCount((value) => Math.min(20, value + 1))}
                          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center bg-[#ECF6FB] text-[#2A468E] transition-colors hover:bg-[#DFF0F7]"
                        >
                          <PlusIcon />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label={t('রুম নম্বর শুরু / প্রিফিক্স', 'Room prefix / start')}
                        type="text"
                        placeholder="101"
                        value={roomPrefix}
                        onChange={(e) => setRoomPrefix(e.target.value)}
                      />
                      <Input
                        label={t('প্রতি রুমের মাসিক ভাড়া', 'Default monthly rent')}
                        type="number"
                        inputMode="numeric"
                        prefix={currencyPrefix}
                        placeholder="9000"
                        value={defaultRent}
                        error={
                          ratesError && needsRooms && defaultRent.trim() === ''
                            ? t('ভাড়া লিখুন', 'Enter monthly rent')
                            : undefined
                        }
                        onChange={(e) => {
                          setDefaultRent(e.target.value);
                          setRatesError(false);
                        }}
                      />
                    </div>

                    <p className="text-xs text-[#4A5878]">
                      {`${fmt.number(roomCount)}${t('টি রুম যোগ হবে', ' rooms will be added')} (${fmt.digits(previewFirst)}–${fmt.digits(previewLast)}) · ${t(
                        'পরে প্রতি রুমের ভাড়া আলাদাভাবে বদলাতে পারবেন।',
                        'You can edit each room’s rent later.',
                      )}`}
                    </p>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-[#4A5878]">
                {`${fmt.number(initialRooms)}${t('টি রুম আগে থেকেই আছে।', ' rooms already added.')}`}
              </p>
            )}

            {submitError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#C92A2A]"
              >
                {submitError}
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="flex gap-3 border-t border-[rgba(22,35,71,0.11)] pt-4">
          {step > 1 ? (
            <Button variant="secondary" className="flex-1" onClick={goBack}>
              {t('পিছনে', 'Back')}
            </Button>
          ) : null}
          <Button className="flex-1" disabled={submitting} onClick={goNext}>
            {step === 3
              ? submitting
                ? t('সেটআপ হচ্ছে…', 'Setting up…')
                : t('বাড়ি তৈরি করে এগিয়ে যান →', 'Create Building & Continue →')
              : t('পরের ধাপ →', 'Next step →')}
          </Button>
        </div>
      </div>
    </main>
  );
}
