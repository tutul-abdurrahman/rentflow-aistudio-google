import { useEffect, useState } from 'react';
import { useRepository } from '../app/repository';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import RadioCard from '../components/RadioCard';
import { useI18n } from '../lib/i18n';

/**
 * Screen 31 — বাড়ির তথ্য + রেট + নিয়ম (design-output/screens/31-*.html).
 *
 * Beyond the canvas, the brief locks two extra read/write settings on this
 * screen: the water split rule is shown as a read-only LOCKED rule, and the
 * mid-month rent rule is a RadioCard choice saved through updateProperty.
 * Screen 32 owns ownerName/ownerPhone too; both surfaces write the same fields.
 */

const SECTION = 'mt-4 rounded-card border border-border bg-surface-raised p-4 md:mt-4';
const SAVE_BUTTON =
  'inline-flex w-full items-center justify-center gap-2 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-ink-faint';

export default function PropertyManagement() {
  const repo = useRepository();
  const { t } = useI18n();

  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [rate, setRate] = useState('');
  const [waste, setWaste] = useState('');
  const [midMonthRule, setMidMonthRule] = useState<'day_wise' | 'full_month'>('day_wise');
  const [infoSaved, setInfoSaved] = useState(false);
  const [ratesSaved, setRatesSaved] = useState(false);
  const [infoError, setInfoError] = useState<string | undefined>();
  const [ratesError, setRatesError] = useState<string | undefined>();
  const [ruleError, setRuleError] = useState<string | undefined>();
  const [rateError, setRateError] = useState<string | undefined>();
  const [wasteError, setWasteError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    (async () => {
      const property = await repo.getProperty();
      if (!alive) return;
      setName(property.name);
      setAddress(property.address);
      setOwnerName(property.ownerName);
      setOwnerPhone(property.ownerPhone);
      setRate(String(property.electricityRate));
      setWaste(String(property.wasteFee));
      setMidMonthRule(property.midMonthRule);
      setLoaded(true);
    })().catch(() => {
      if (!alive) return;
      setLoadError(true);
    });
    return () => {
      alive = false;
    };
  }, [repo, reloadKey]);

  const saveInfo = async () => {
    setSaving(true);
    setInfoSaved(false);
    setInfoError(undefined);
    try {
      await repo.updateProperty({ name, address, ownerName, ownerPhone });
      setInfoSaved(true);
    } catch {
      setInfoError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const saveRates = async () => {
    const parsedRate = Number(rate);
    const parsedWaste = Number(waste);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setRateError(t('বিদ্যুৎ রেট লিখুন।', 'Enter the electricity rate.'));
      return;
    }
    if (waste === '' || !Number.isFinite(parsedWaste) || parsedWaste < 0) {
      setRateError(undefined);
      setWasteError(t('ওয়েস্ট ফি লিখুন।', 'Enter the waste fee.'));
      return;
    }
    setRateError(undefined);
    setWasteError(undefined);
    setSaving(true);
    setRatesSaved(false);
    setRatesError(undefined);
    try {
      await repo.updateProperty({ electricityRate: parsedRate, wasteFee: parsedWaste });
      setRatesSaved(true);
    } catch {
      setRatesError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const chooseMidMonthRule = async (value: string) => {
    const next = value === 'full_month' ? 'full_month' : 'day_wise';
    const previous = midMonthRule;
    setMidMonthRule(next);
    setRuleError(undefined);
    try {
      await repo.updateProperty({ midMonthRule: next });
    } catch {
      // The write failed — the radio goes back to what is actually stored.
      setMidMonthRule(previous);
      setRuleError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      );
    }
  };

  if (loadError) {
    return (
      <>
        <PageHeader
          title={t('বাড়ির তথ্য', 'Property details')}
          backTo="/more"
          backLabel={t('পেছনে', 'Back')}
        />
        <div className="mx-auto mt-4 w-full max-w-3xl">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('বাড়ির তথ্য', 'Property details')}
        subtitle={name}
        backTo="/more"
        backLabel={t('পেছনে', 'Back')}
      />

      <div className="mx-auto w-full max-w-3xl">
        {/* বাড়ির তথ্য */}
        <section className={SECTION} aria-label={t('বাড়ির তথ্য ফর্ম', 'Property details form')}>
          <h2 className="text-base font-semibold text-ink">{t('বাড়ির তথ্য', 'Property details')}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t('বিল ও রিসিটে এই তথ্য দেখানো হবে।', 'This information will be shown on bills and receipts.')}
          </p>

          <div className="mt-4 space-y-4">
            <Input
              label={t('বাড়ির নাম', 'Property name')}
              type="text"
              value={name}
              onChange={(event) => {
                setInfoSaved(false);
                setName(event.target.value);
              }}
            />

            <div>
              <label htmlFor="property-address" className="mb-1.5 block text-sm font-medium text-ink">
                {t('ঠিকানা', 'Address')}
              </label>
              <textarea
                id="property-address"
                rows={2}
                value={address}
                onChange={(event) => {
                  setInfoSaved(false);
                  setAddress(event.target.value);
                }}
                className="w-full resize-none rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
              />
            </div>

            <Input
              label={t('মালিকের নাম', 'Owner name')}
              type="text"
              value={ownerName}
              onChange={(event) => {
                setInfoSaved(false);
                setOwnerName(event.target.value);
              }}
            />

            <Input
              label={t('মোবাইল', 'Mobile')}
              type="tel"
              inputMode="numeric"
              value={ownerPhone}
              onChange={(event) => {
                setInfoSaved(false);
                setOwnerPhone(event.target.value);
              }}
            />

            <button type="button" onClick={saveInfo} disabled={!loaded || saving} className={SAVE_BUTTON}>
              {t('সেভ করুন', 'Save')}
            </button>
            {infoSaved ? <p className="text-xs text-success">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
            {infoError ? <p className="text-xs text-danger">{infoError}</p> : null}
          </div>
        </section>

        {/* রেট ও ফি */}
        <section className={SECTION} aria-label={t('রেট ও ফি', 'Rates and fees')}>
          <h2 className="text-base font-semibold text-ink">{t('রেট ও ফি', 'Rates and fees')}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t('বিল হিসাবে এই রেট ব্যবহার হবে।', 'These rates will be used in the bill calculation.')}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Input
              label={t('বিদ্যুৎ রেট (৳/ইউনিট)', 'Electricity rate (৳/unit)')}
              prefix="৳"
              type="text"
              inputMode="decimal"
              value={rate}
              error={rateError}
              onChange={(event) => {
                setRatesSaved(false);
                setRateError(undefined);
                setRate(event.target.value);
              }}
            />
            <Input
              label={t('ওয়েস্ট ফি (৳/রুম/মাস)', 'Waste fee (৳/room/month)')}
              prefix="৳"
              type="text"
              inputMode="numeric"
              value={waste}
              error={wasteError}
              onChange={(event) => {
                setRatesSaved(false);
                setWasteError(undefined);
                setWaste(event.target.value);
              }}
            />
          </div>

          <button type="button" onClick={saveRates} disabled={!loaded || saving} className={`${SAVE_BUTTON} mt-4`}>
            {t('সেভ করুন', 'Save')}
          </button>
          {ratesSaved ? <p className="mt-2 text-xs text-success">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
          {ratesError ? <p className="mt-2 text-xs text-danger">{ratesError}</p> : null}
        </section>

        {/* পানির ভাগের নিয়ম — LOCKED, read-only */}
        <section className={SECTION} aria-label={t('পানির ভাগের নিয়ম', 'Water split rule')}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">{t('পানির ভাগের নিয়ম', 'Water split rule')}</h2>
            <span className="shrink-0 rounded-pill bg-surface-soft px-2.5 py-1 text-xs font-medium text-ink-faint">
              {t('লক করা', 'Locked')}
            </span>
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-input border border-border bg-surface-soft px-4 py-3">
            <svg
              className="shrink-0 text-ink-faint"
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
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <p className="text-sm font-semibold text-ink">
              {t(
                'ব্যবহৃত ইউনিট ÷ (ব্যবহৃত রুম + ১)',
                'Used units ÷ (occupied rooms + 1)',
              )}
            </p>
          </div>
          <p className="mt-2 text-xs text-ink-faint">
            {t(
              'ভাড়া থাকা রুমের সংখ্যা অনুযায়ী পানির বিল ভাগ হয় — এই নিয়ম বদলানো যাবে না।',
              'The water bill is split by the number of occupied rooms — this rule cannot be changed.',
            )}
          </p>
        </section>

        {/* মাসের মাঝে ভাড়ার নিয়ম */}
        <section className={SECTION} aria-label={t('মাসের মাঝে ভাড়ার নিয়ম', 'Mid-month rent rule')}>
          <h2 className="text-base font-semibold text-ink">{t('মাসের মাঝে ভাড়া', 'Mid-month rent')}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t(
              'মাসের মাঝখানে নতুন রেন্টি এলে ভাড়া কীভাবে হিসাব হবে।',
              'How rent is calculated when a new tenant moves in mid-month.',
            )}
          </p>

          <div
            className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
            role="radiogroup"
            aria-label={t('মাসের মাঝে ভাড়ার নিয়ম', 'Mid-month rent rule')}
          >
            <RadioCard
              name="mid-month-rule"
              value="day_wise"
              checked={midMonthRule === 'day_wise'}
              onChange={chooseMidMonthRule}
              title={t('দিনভিত্তিক', 'Day-wise')}
              description={t(
                'যে দিনে উঠেছেন, সেই দিন থেকে ভাড়া',
                'Rent from the day they move in',
              )}
              className="px-3.5 py-3"
            />
            <RadioCard
              name="mid-month-rule"
              value="full_month"
              checked={midMonthRule === 'full_month'}
              onChange={chooseMidMonthRule}
              title={t('পুরো মাস', 'Full month')}
              description={t(
                'মাসের মাঝে উঠলেও পুরো মাসের ভাড়া',
                'Full month’s rent even if they move in mid-month',
              )}
              className="px-3.5 py-3"
            />
          </div>
          {ruleError ? <p className="mt-2 text-xs text-danger">{ruleError}</p> : null}
        </section>
      </div>
    </>
  );
}
