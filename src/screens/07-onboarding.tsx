import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import Input from '../components/Input';
import { useRepository } from '../app/repository';
import { useI18n, type Lang } from '../lib/i18n';

/**
 * 07 — বাড়ি সেটআপ (bare shell). Wizard:
 * ভাষা → বাড়ির তথ্য → রুম ও রেট.
 * Brand-new properties are created via `repo.createProperty(...)` (starting
 * in `pending` approval) and existing ones via `repo.updateProperty(...)`.
 */

type Step = 1 | 2 | 3;

function stepTitle(step: Step, t: (bn: string, en: string) => string): string {
  if (step === 1) return t('ভাষা বাছাই', 'Choose a language');
  if (step === 2) return t('বাড়ির তথ্য', 'Property details');
  return t('রুম ও রেট', 'Rooms and rates');
}

function BrandLockup() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary">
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
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
        </svg>
      </span>
      <p className="mt-2 text-lg font-bold tracking-tight text-ink">RentFlow</p>
      <p className="text-xs text-ink-faint">
        {t('আপনার বাড়ি সেটআপ করুন', 'Set up your property')}
      </p>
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

function ArrowRightIcon() {
  return (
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
      <path d="M5 12h14M13 6l6 6-6 6" />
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
      className={`relative flex flex-col items-center rounded-md border p-4 text-center transition-colors ${
        selected
          ? 'border-primary bg-primary-tint'
          : 'border-border bg-surface-raised hover:bg-surface-soft'
      }`}
    >
      <span
        className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary transition-opacity ${
          selected ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      >
        <CheckIcon />
      </span>
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full ${
          selected ? 'bg-primary text-on-primary' : 'bg-surface-soft text-ink-muted'
        }`}
      >
        {icon}
      </span>
      <span className="mt-3 text-base font-semibold text-ink">{label}</span>
      <span className="mt-0.5 text-xs text-ink-muted">{sub}</span>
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
      const rentValue = Number.parseFloat(defaultRent);
      const needsRooms = initialRooms === 0 && !skipRooms;
      const rentOk = !needsRooms || (defaultRent.trim() !== '' && Number.isFinite(rentValue) && rentValue > 0);
      const ratesOk =
        rate !== '' &&
        Number.isFinite(rateValue) &&
        rateValue > 0 &&
        waste !== '' &&
        Number.isFinite(wasteValue) &&
        wasteValue >= 0 &&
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

      let savedProperty;
      if (existingPropertyId) {
        repo.setActivePropertyId(existingPropertyId);
        savedProperty = await repo.updateProperty({
          name: name.trim(),
          address: address.trim(),
          ownerPhone: phone.trim(),
          electricityRate: rateNum,
          wasteFee: wasteNum,
          midMonthRule: 'day_wise',
        });
      } else {
        savedProperty = await repo.createProperty({
          name: name.trim(),
          address: address.trim(),
          ownerPhone: phone.trim(),
          electricityRate: rateNum,
          wasteFee: wasteNum,
          midMonthRule: 'day_wise',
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
        className="flex min-h-dvh items-center justify-center"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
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

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-8">
      <div className="mx-auto w-full max-w-md">
        <BrandLockup />

        <div className="mt-5 rounded-card border border-border bg-surface-raised p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-faint">
                {t('ধাপ', 'Step')} <span>{stepNumber}</span>/{fmt.digits(3)}
              </span>
              <span className="text-xs font-semibold text-ink">
                {stepTitle(step, t)}
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={`h-1 flex-1 rounded-full ${step >= index ? 'bg-primary' : 'bg-border'}`}
                />
              ))}
            </div>
          </div>

          {step === 1 ? (
            <section className="mt-6">
              <h1 className="text-lg font-semibold text-ink">
                {t('ভাষা বাছাই', 'Choose a language')}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {lang === 'bn'
                  ? t('অ্যাপটি বাংলায় চলবে।', 'The app runs in Bangla.')
                  : t('অ্যাপটি ইংরেজিতে চলবে।', 'The app will run in English.')}
              </p>

              <div
                className="mt-4 grid grid-cols-2 gap-3"
                role="radiogroup"
                aria-label={t('ভাষা বাছাই', 'Choose a language')}
              >
                <LangCard
                  selected={lang === 'bn'}
                  onSelect={() => selectLanguage('bn')}
                  label={t('বাংলা', 'বাংলা')}
                  sub={t('মাতৃভাষা', 'Native language')}
                  icon={<HomeIcon />}
                />
                <LangCard
                  selected={lang === 'en'}
                  onSelect={() => selectLanguage('en')}
                  label="English"
                  sub={t('ইংরেজি', 'International language')}
                  icon={<GlobeIcon />}
                />
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="mt-6">
              <h1 className="text-lg font-semibold text-ink">
                {t('বাড়ির তথ্য', 'Property details')}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {t(
                  'বিল আর ভাড়ার হিসাবের জন্য বাড়ির নাম আর ঠিকানা দিন।',
                  'Give the property name and address for bills and rent calculation.',
                )}
              </p>

              <div className="mt-5">
                <Input
                  label={t('বাড়ির নাম', 'Property name')}
                  type="text"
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
                  containerClassName="mt-4"
                  label={t('ঠিকানা', 'Address')}
                  type="text"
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
                  containerClassName="mt-4"
                  label={t('মোবাইল নম্বর', 'Mobile number')}
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />

                <p className="mt-2 text-xs text-ink-faint">
                  {t(
                    'এই তথ্যগুলো পরে সেটিংস থেকে বদলাতে পারবেন।',
                    'You can change these later in Settings.',
                  )}
                </p>
                <p className="mt-2 rounded-md border border-border bg-surface-soft p-3 text-xs leading-relaxed text-ink-muted">
                  {t(
                    'মাসের মাঝখানে ভাড়াটে উঠলে ভাড়া দিন-ভিত্তিক হিসাব হবে (ডিফল্ট)। পরে সেটিংস থেকে এটা বদলানো যাবে।',
                    'If a tenant moves in mid-month, rent is calculated day-wise (default). You can change this later in Settings.',
                  )}
                </p>
              </div>
            </section>
          ) : null}

          {step === 3 ? (
            <section className="mt-6">
              <h1 className="text-lg font-semibold text-ink">
                {t('রুম ও রেট', 'Rooms and rates')}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {t(
                  'কয়টা রুম আর কোন রেটে বিল হবে সেটা দিন। পরে বদলানো যাবে।',
                  'Set how many rooms there are and at which rate they are billed. You can change it later.',
                )}
              </p>

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={t('বিদ্যুৎ রেট (৳/ইউনিট)', 'Electricity rate (৳/unit)')}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    prefix={currencyPrefix}
                    value={rate}
                    error={
                      ratesError && rate === ''
                        ? t('বিদ্যুৎ রেট লিখুন', 'Enter the electricity rate')
                        : undefined
                    }
                    onChange={(event) => setRate(event.target.value)}
                  />
                  <Input
                    label={t('ওয়েস্ট ফি (৳/রুম/মাস)', 'Waste fee (৳/room/month)')}
                    type="number"
                    inputMode="numeric"
                    prefix={currencyPrefix}
                    value={waste}
                    error={
                      ratesError && waste === ''
                        ? t('ওয়েস্ট ফি লিখুন', 'Enter the waste fee')
                        : undefined
                    }
                    onChange={(event) => setWaste(event.target.value)}
                  />
                </div>

                {initialRooms === 0 ? (
                  <>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-surface-soft px-3.5 py-2.5 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={skipRooms}
                        onChange={(e) => {
                          setSkipRooms(e.target.checked);
                          setRatesError(false);
                        }}
                        className="h-4 w-4 accent-primary"
                      />
                      <span>
                        {t('রুম পরে যোগ করব', 'Add rooms later')}
                      </span>
                    </label>

                    {!skipRooms ? (
                      <div className="space-y-3 rounded-md border border-border p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-ink">
                              {t('রুম সংখ্যা', 'Number of rooms')}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-faint">
                              {t('ভাড়া দেওয়ার মোট রুম', 'Total rooms for rent')}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              aria-label={t('রুম সংখ্যা কমান', 'Decrease number of rooms')}
                              onClick={() =>
                                setRoomCount((value) => Math.max(1, value - 1))
                              }
                              className="flex h-9 w-9 items-center justify-center rounded-md border border-secondary text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
                            >
                              <MinusIcon />
                            </button>
                            <span className="w-8 text-center text-lg font-bold text-ink">
                              {fmt.digits(roomCount)}
                            </span>
                            <button
                              type="button"
                              aria-label={t('রুম সংখ্যা বাড়ান', 'Increase number of rooms')}
                              onClick={() =>
                                setRoomCount((value) => Math.min(20, value + 1))
                              }
                              className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active"
                            >
                              <PlusIcon />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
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

                        <p className="text-xs text-ink-faint">
                          {`${fmt.number(roomCount)}${t('টি রুম যোগ হবে', ' rooms will be added')} (${fmt.digits(previewFirst)}–${fmt.digits(previewLast)}) · ${t(
                            'পরে প্রতি রুমের ভাড়া আলাদাভাবে বদলাতে পারবেন।',
                            'You can edit each room’s rent later.',
                          )}`}
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs text-ink-faint">
                    {`${fmt.number(initialRooms)}${t('টি রুম আগে থেকেই আছে।', ' rooms already added.')}`}
                  </p>
                )}

                {submitError ? (
                  <p className="text-xs font-medium text-danger">{submitError}</p>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        <div className="mt-4 flex gap-3">
          {step > 1 ? (
            <Button variant="secondary" className="flex-1" onClick={goBack}>
              {t('পিছনে', 'Back')}
            </Button>
          ) : null}
          <Button
            className="flex-1"
            disabled={submitting}
            onClick={goNext}
            leadingIcon={step === 3 ? undefined : <ArrowRightIcon />}
          >
            {step === 3 ? (
              submitting ? (
                t('সেটআপ হচ্ছে…', 'Setting up…')
              ) : (
                t('শুরু করুন', 'Start')
              )
            ) : (
              t('পরের ধাপ', 'Next step')
            )}
          </Button>
        </div>
      </div>
    </main>
  );
}
