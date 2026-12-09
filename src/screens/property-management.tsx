import { useEffect, useState } from 'react';
import { useRepository } from '../app/repository';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { PlusIcon, TrashIcon } from '../components/Icons';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import RadioCard from '../components/RadioCard';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { waterSplitRuleLabel } from '../lib/i18n/common';
import type { ExtraCharge, WaterSplitRule } from '../lib/types';

/**
 * Screen 31 — বাড়ির তথ্য + রেট + নিয়ম (design-output/screens/31-*.html).
 *
 * Beyond the canvas, the brief locks two extra read/write settings on this
 * screen: the water split rule is shown as a read-only LOCKED rule, and the
 * mid-month rent rule is a RadioCard choice saved through updateProperty.
 * Screen 32 owns ownerName/ownerPhone too; both surfaces write the same fields.
 */

const SECTION = 'mt-4 rounded-[12px] border border-border bg-surface-raised p-4 sm:p-5 shadow-[0_2px_6px_rgba(22,35,71,0.04)]';
const SAVE_BUTTON =
  'inline-flex w-full min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 disabled:cursor-not-allowed';

const WATER_RULES: WaterSplitRule[] = [
  'occupied_plus_one',
  'occupied_only',
  'fixed_per_room',
  'none',
];

export default function PropertyManagement() {
  const repo = useRepository();
  const { lang, t, fmt } = useI18n();

  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [rate, setRate] = useState('');
  const [waste, setWaste] = useState('');
  const [waterSplitRule, setWaterSplitRule] = useState<WaterSplitRule>('occupied_plus_one');
  const [waterFixedFee, setWaterFixedFee] = useState('0');
  const [extraCharges, setExtraCharges] = useState<ExtraCharge[]>([]);
  const [newExtraLabel, setNewExtraLabel] = useState('');
  const [newExtraAmount, setNewExtraAmount] = useState('');
  const [extraError, setExtraError] = useState<string | undefined>();
  const [extraSaved, setExtraSaved] = useState(false);
  const [paymentReceiptEnabled, setPaymentReceiptEnabled] = useState(true);
  const [receiptError, setReceiptError] = useState<string | undefined>();
  const [midMonthRule, setMidMonthRule] = useState<'day_wise' | 'full_month'>('day_wise');
  const [infoSaved, setInfoSaved] = useState(false);
  const [ratesSaved, setRatesSaved] = useState(false);
  const [waterSaved, setWaterSaved] = useState(false);
  const [waterError, setWaterError] = useState<string | undefined>();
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
      setWaterSplitRule(property.waterSplitRule);
      setWaterFixedFee(String(property.waterFixedFee ?? 0));
      setExtraCharges(property.extraCharges ?? []);
      setPaymentReceiptEnabled(property.paymentReceiptEnabled);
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

  const saveWaterRule = async (nextRule?: WaterSplitRule) => {
    const rule = nextRule ?? waterSplitRule;
    const parsedFixed = waterFixedFee.trim() === '' ? 0 : Number(asciiDigits(waterFixedFee));
    if (rule === 'fixed_per_room' && (!Number.isFinite(parsedFixed) || parsedFixed < 0)) {
      setWaterError(t('প্রতি রুমে নির্দিষ্ট পানির ফি লিখুন।', 'Enter a valid fixed water fee per room.'));
      return;
    }
    setWaterError(undefined);
    setWaterSaved(false);
    setSaving(true);
    try {
      await repo.updateProperty({
        waterSplitRule: rule,
        waterFixedFee: Math.round(parsedFixed),
      });
      setWaterSaved(true);
    } catch {
      setWaterError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const addExtraCharge = async () => {
    const label = newExtraLabel.trim();
    const parsed = Number(asciiDigits(newExtraAmount));
    if (!label) {
      setExtraError(t('চার্জের নাম লিখুন (যেমন: গ্যাস / গার্ড)।', 'Enter charge name (e.g. Gas / Guard).'));
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setExtraError(t('সঠিক টাকার পরিমাণ দিন।', 'Enter a valid positive amount.'));
      return;
    }
    const next: ExtraCharge[] = [
      ...extraCharges,
      { id: `extra-${Date.now()}`, label, amount: Math.round(parsed) },
    ];
    setExtraError(undefined);
    setExtraSaved(false);
    setSaving(true);
    try {
      await repo.updateProperty({ extraCharges: next });
      setExtraCharges(next);
      setNewExtraLabel('');
      setNewExtraAmount('');
      setExtraSaved(true);
    } catch {
      setExtraError(t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const removeExtraCharge = async (id: string) => {
    const next = extraCharges.filter((item) => item.id !== id);
    setExtraError(undefined);
    setExtraSaved(false);
    setSaving(true);
    try {
      await repo.updateProperty({ extraCharges: next });
      setExtraCharges(next);
      setExtraSaved(true);
    } catch {
      setExtraError(t('মুছে ফেলা যায়নি। আবার চেষ্টা করুন।', 'Could not remove. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const togglePaymentReceipt = async (next: boolean) => {
    const previous = paymentReceiptEnabled;
    setPaymentReceiptEnabled(next);
    setReceiptError(undefined);
    try {
      await repo.updateProperty({ paymentReceiptEnabled: next });
    } catch {
      setPaymentReceiptEnabled(previous);
      setReceiptError(t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'));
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
        <div className="mt-4 w-full">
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

      <div className="w-full">
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#B45309]"
          role="note"
        >
          <span>
            {t(
              'নতুন রেট শুধু পরবর্তী বিলের হিসাব থেকে কার্যকর হবে — আগের স্লিপ কখনো বদলাবে না।',
              'Rate changes apply to the next calculation only — past slips remain untouched.',
            )}
          </span>
          <span className="inline-flex shrink-0 items-center rounded-full border border-[#D7DD7E] bg-[#F6F8D4] px-2.5 py-0.5 text-[11px] font-semibold text-[#18264E]">
            {t('সংরক্ষিত বিল অপরিবর্তিত', 'Never rewrites stored bills')}
          </span>
        </div>

        {/* বাড়ির তথ্য */}
        <section className={SECTION} aria-label={t('বাড়ির তথ্য ফর্ম', 'Property details form')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('বাড়ির তথ্য', 'Property details')}</h2>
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
              <label htmlFor="property-address" className="mb-1.5 block text-sm font-semibold text-ink">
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
                className="w-full resize-none rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm sm:text-base text-ink transition-colors hover:border-[#4B9CC2] placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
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
              className="tabular-nums"
              value={ownerPhone}
              onChange={(event) => {
                setInfoSaved(false);
                setOwnerPhone(event.target.value);
              }}
            />

            <button type="button" onClick={saveInfo} disabled={!loaded || saving} className={SAVE_BUTTON}>
              {t('সেভ করুন', 'Save')}
            </button>
            {infoSaved ? <p className="text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
            {infoError ? <p className="text-xs font-semibold text-[#C92A2A]">{infoError}</p> : null}
          </div>
        </section>

        {/* রেট ও ফি */}
        <section className={SECTION} aria-label={t('রেট ও ফি', 'Rates and fees')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('রেট ও ফি', 'Rates and fees')}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t('বিল হিসাবে এই রেট ব্যবহার হবে।', 'These rates will be used in the bill calculation.')}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('বিদ্যুৎ রেট (৳/ইউনিট)', 'Electricity rate (৳/unit)')}
              prefix="৳"
              type="text"
              inputMode="decimal"
              className="tabular-nums"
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
              className="tabular-nums"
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
          {ratesSaved ? <p className="mt-2 text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
          {ratesError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{ratesError}</p> : null}
        </section>

        {/* পানির ভাগের নিয়ম */}
        <section className={SECTION} aria-label={t('পানির ভাগের নিয়ম', 'Water split rule')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('পানির ভাগের নিয়ম', 'Water split rule')}</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t(
              'মাসিক বিল হিসাব করার সময় পানির বিল কীভাবে ভাগ হবে।',
              'How water charges are split when monthly bills are calculated.',
            )}
          </p>

          <div
            className="mt-3 grid grid-cols-1 gap-2"
            role="radiogroup"
            aria-label={t('পানির ভাগের নিয়ম', 'Water split rule')}
          >
            {WATER_RULES.map((rule) => (
              <RadioCard
                key={rule}
                name="water-split-rule"
                value={rule}
                checked={waterSplitRule === rule}
                onChange={(val) => {
                  const next = val as WaterSplitRule;
                  setWaterSplitRule(next);
                  setWaterSaved(false);
                  if (next !== 'fixed_per_room') {
                    void saveWaterRule(next);
                  }
                }}
                title={waterSplitRuleLabel(lang, rule)}
                className="px-3.5 py-3"
              />
            ))}
          </div>

          {waterSplitRule === 'fixed_per_room' ? (
            <div className="mt-4 space-y-3">
              <Input
                label={t('প্রতি রুমে পানির ফি (৳/রুম/মাস)', 'Fixed water fee (৳/room/month)')}
                prefix={t('৳', '৳')}
                type="text"
                inputMode="numeric"
                className="tabular-nums"
                value={waterFixedFee}
                onChange={(event) => {
                  setWaterSaved(false);
                  setWaterError(undefined);
                  setWaterFixedFee(asciiDigits(event.target.value).replace(/[^\d]/g, ''));
                }}
              />
              <button
                type="button"
                onClick={() => saveWaterRule('fixed_per_room')}
                disabled={!loaded || saving}
                className={SAVE_BUTTON}
              >
                {t('সেভ করুন', 'Save')}
              </button>
            </div>
          ) : null}

          {waterSaved ? <p className="mt-2 text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
          {waterError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{waterError}</p> : null}
        </section>

        {/* অতিরিক্ত স্থায়ী চার্জ */}
        <section className={SECTION} aria-label={t('অতিরিক্ত স্থায়ী চার্জ', 'Recurring extra charges')}>
          <h2 className="font-display text-base font-semibold text-ink">
            {t('অতিরিক্ত স্থায়ী চার্জ', 'Recurring extra charges')}
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {t(
              'প্রতি মাসে ভাড়া-থাকা সব রুমে স্বয়ংক্রিয়ভাবে যোগ হবে (যেমন: গ্যাস, গার্ড, সার্ভিস চার্জ)।',
              'Added automatically every month to each occupied room (e.g., gas, guard, service charge).',
            )}
          </p>

          {extraCharges.length > 0 ? (
            <div className="mt-3 divide-y divide-border rounded-[12px] border border-border">
              {extraCharges.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{item.label}</p>
                    <p className="text-xs text-ink-muted tabular-nums">{fmt.taka(item.amount)}</p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => removeExtraCharge(item.id)}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#C92A2A] transition-colors hover:bg-[#FEF2F2]"
                    aria-label={t(`${item.label} মুছুন`, `Remove ${item.label}`)}
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-ink-faint">
              {t('এখনো কোনো স্থায়ী চার্জ যোগ করা হয়নি।', 'No recurring extra charges added yet.')}
            </p>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
            <Input
              label={t('চার্জের নাম', 'Charge name')}
              placeholder={t('যেমন: সার্ভিস চার্জ', 'e.g. Service charge')}
              value={newExtraLabel}
              onChange={(event) => {
                setExtraError(undefined);
                setExtraSaved(false);
                setNewExtraLabel(event.target.value);
              }}
            />
            <Input
              label={t('টাকা', 'Amount')}
              prefix={t('৳', '৳')}
              type="text"
              inputMode="numeric"
              className="tabular-nums"
              placeholder="300"
              value={newExtraAmount}
              onChange={(event) => {
                setExtraError(undefined);
                setExtraSaved(false);
                setNewExtraAmount(asciiDigits(event.target.value).replace(/[^\d]/g, ''));
              }}
            />
            <button
              type="button"
              disabled={!loaded || saving}
              onClick={addExtraCharge}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-4 text-sm font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7] disabled:opacity-50"
            >
              <PlusIcon size={16} />
              {t('যোগ করুন', 'Add')}
            </button>
          </div>
          {extraSaved ? <p className="mt-2 text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
          {extraError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{extraError}</p> : null}
        </section>

        {/* পেমেন্ট রিসিট */}
        <section className={SECTION} aria-label={t('পেমেন্ট রিসিট', 'Payment receipts')}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">
                {t('পেমেন্ট রিসিট চালু রাখুন', 'Enable payment receipts')}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t(
                  'চালু থাকলে আদায় নিশ্চিত করার পর প্রিন্টযোগ্য পেমেন্ট রিসিট দেখাবে।',
                  'When enabled, shows a printable payment receipt after recording a collection.',
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={paymentReceiptEnabled}
              disabled={!loaded}
              onClick={() => togglePaymentReceipt(!paymentReceiptEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                paymentReceiptEnabled
                  ? 'border-[#2A468E] bg-[#2A468E]'
                  : 'border-border-strong bg-surface-soft'
              }`}
              aria-label={t('পেমেন্ট রিসিট চালু রাখুন', 'Enable payment receipts')}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  paymentReceiptEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {receiptError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{receiptError}</p> : null}
        </section>

        {/* মাসের মাঝে ভাড়ার নিয়ম */}
        <section className={SECTION} aria-label={t('মাসের মাঝে ভাড়ার নিয়ম', 'Mid-month rent rule')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('মাসের মাঝে ভাড়া', 'Mid-month rent')}</h2>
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
          {ruleError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{ruleError}</p> : null}
        </section>
      </div>
    </>
  );
}
