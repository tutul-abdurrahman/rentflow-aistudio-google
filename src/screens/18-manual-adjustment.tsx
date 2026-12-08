import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button, { buttonClass } from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import PageHeader from '../components/PageHeader';
import RadioCard from '../components/RadioCard';
import { cn } from '../lib/cn';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { ADJUSTMENT_TYPE_LABELS, adjustmentTypeLabel } from '../lib/i18n/common';
import { resolveScreenMonth } from '../lib/screen-month';
import type { Adjustment, Bill, BillLine, Property, Room, Tenant } from '../lib/types';

/**
 * 18 — অ্যাডজাস্টমেন্ট. Manual adjustment that updates the stored bill IN
 * PLACE via repository.adjustBill(). There is no regenerate path here
 * (handoff §10/§14); a wrong entry is corrected in place and the ledger
 * follows wherever the numbers break.
 *
 * 'আগের বাকি' is the third mode: opening (pre-history) debt the owner seeds
 * for a room — kind 'prev_due' appends an OPENING line, so the ledger carry
 * keeps it instead of treating it as a transfer.
 */

type AdjustmentType = keyof typeof ADJUSTMENT_TYPE_LABELS;

/** A message kept in both languages, so a language switch keeps it in sync. */
interface Message {
  bn: string;
  en: string;
}

function PlusIcon() {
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
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      className="pointer-events-none absolute inset-y-0 right-4 my-auto text-ink-faint"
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
  );
}

function InfoIcon() {
  return (
    <svg
      className="mt-0.5 shrink-0 text-info"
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
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01M12 11v5" />
    </svg>
  );
}

const initials = (name: string): string => name.trim().slice(0, 2);

/**
 * The rate a units correction must be priced at.
 *
 * A correction is priced at the rate the TARGET BILL was calculated with, never
 * at today's property rate: the engine bakes that rate into the bill's own
 * utilities detail ('123 unit × 7.5'). The stored detail is never translated
 * and never rewritten, so it is parsed exactly as it is stored — the same way
 * screen 17 parses the unit count out of the same string.
 *
 * The units count is the first group, the rate the second. The adjustment line
 * detail ('<type name> · <units> × <rate>') never matches: the type name comes
 * first, and only utilities lines are read.
 */
const BILL_RATE_PATTERN = /^(-?\d+(?:\.\d+)?)\s*unit\s*×\s*(-?\d+(?:\.\d+)?)/;

/** '123 unit × 7.5' → 7.5 — the rate that bill was calculated with. */
const lineRate = (line?: BillLine): number | null => {
  const match = line?.detail ? BILL_RATE_PATTERN.exec(line.detail.trim()) : null;
  return match ? Number(match[2]) : null;
};

export interface UnitsPricing {
  /** ৳ per unit — the bill's own rate, or the property rate as a fallback */
  rate: number;
  /** true when the rate came from the bill's own stored detail */
  fromBill: boolean;
  /** the priced amount in ৳ */
  amount: number;
}

/**
 * Price a units correction against the bill it corrects.
 *
 * When the bill carries a parsable utilities line, the bill's own rate is used
 * — so an August correction made in October is still priced at August's rate.
 * When it does not (no meter reading that month), the property rate is the
 * fallback and the screen says so.
 *
 * Exported so the brief's regression test can prove the pricing without a DOM.
 */
export function priceUnitsAdjustment(
  bill: Bill | undefined,
  units: number,
  propertyRate: number,
): UnitsPricing {
  const electricity = bill?.lines.find((line) => line.kind === 'electricity');
  const water = bill?.lines.find((line) => line.kind === 'water');
  const own = lineRate(electricity) ?? lineRate(water);
  const rate = own ?? propertyRate;
  return {
    rate,
    fromBill: own !== null,
    amount: Number.isFinite(units) ? Math.round(units * rate) : 0,
  };
}

export default function ManualAdjustment() {
  const repo = useRepository();
  const { lang, t, fmt } = useI18n();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [month, setMonth] = useState('');
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);

  const [roomId, setRoomId] = useState('');
  const [type, setType] = useState<AdjustmentType>('units');
  const [units, setUnits] = useState('');
  const [charge, setCharge] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const resolvedMonth = await resolveScreenMonth(repo, searchParams.get('month'));
      const [prop, roomList, tenantList, billList, adjustmentList] = await Promise.all([
        repo.getProperty(),
        repo.listRooms(),
        repo.listTenants(),
        repo.listBills(resolvedMonth),
        repo.listAdjustments(resolvedMonth),
      ]);
      if (!alive) return;
      setMonth(resolvedMonth);
      setProperty(prop);
      setRooms(roomList);
      setTenants(tenantList);
      setBills(billList);
      setAdjustments(adjustmentList);
      setLoading(false);
    })().catch(() => {
      if (!alive) return;
      setLoadError(true);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, reloadKey]);

  const roomNumber = useMemo(() => {
    const map = new Map(rooms.map((room) => [room.id, room.number]));
    return (id: string): string => map.get(id) ?? '';
  }, [rooms]);

  const tenantName = useMemo(() => {
    const map = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));
    return (id: string): string => map.get(id) ?? '';
  }, [tenants]);

  /** Only rooms with a paper this month can be adjusted (vacant 106 has none). */
  const billRooms = useMemo(() => {
    const withBill = new Set(bills.map((bill) => bill.roomId));
    return rooms
      .filter((room) => withBill.has(room.id))
      .slice()
      .sort((a, b) =>
        asciiDigits(a.number).localeCompare(asciiDigits(b.number), undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      );
  }, [rooms, bills]);

  /** roomId → active tenant name, via the month's bills. */
  const tenantNameForRoom = (id: string): string =>
    tenantName(bills.find((bill) => bill.roomId === id)?.tenantId ?? '');

  useEffect(() => {
    if (!roomId && billRooms.length > 0) setRoomId(billRooms[0].id);
  }, [roomId, billRooms]);

  const propertyRate = property?.electricityRate ?? 0;

  /** The bill this adjustment corrects — the correction is priced at ITS rate. */
  const targetBill = useMemo(
    () => bills.find((bill) => bill.roomId === roomId),
    [bills, roomId],
  );

  const unitsNumber = units === '' ? Number.NaN : Number(units);
  const chargeNumber = charge === '' ? Number.NaN : Number(charge);
  const dueNumber = due === '' ? Number.NaN : Number(due);

  /** The rate in use and the priced amount — the bill's own rate, not today's. */
  const unitsPricing = priceUnitsAdjustment(targetBill, unitsNumber, propertyRate);
  const rate = unitsPricing.rate;

  const amount =
    type === 'units'
      ? unitsPricing.amount
      : type === 'prev_due'
        ? Number.isFinite(dueNumber)
          ? Math.round(dueNumber)
          : 0
        : Number.isFinite(chargeNumber)
          ? Math.round(chargeNumber)
          : 0;

  const resetInputs = () => {
    setUnits('');
    setCharge('');
    setDue('');
    setNote('');
  };

  /**
   * The stored label is one of the three type labels; anything else is data.
   * The English name comes from the one shared table (src/lib/i18n/common.ts),
   * so this screen and the printed slip can never disagree.
   */
  const typeLabel = (label: string): string => adjustmentTypeLabel(lang, label);

  const onSubmit = async () => {
    setError(null);
    if (!roomId) {
      setError({ bn: 'রুম বাছাই করুন।', en: 'Select a room.' });
      return;
    }
    if (amount === 0) {
      setError(
        type === 'units'
          ? { bn: 'ইউনিট সংখ্যা দিন।', en: 'Enter the number of units.' }
          : type === 'prev_due'
            ? { bn: 'আগের বাকির পরিমাণ দিন।', en: 'Enter the previous due amount.' }
            : { bn: 'চার্জের পরিমাণ দিন।', en: 'Enter the charge amount.' },
      );
      return;
    }
    if (!note.trim()) {
      setError({ bn: 'নোট লিখুন।', en: 'Write a note.' });
      return;
    }
    setBusy(true);
    try {
      await repo.adjustBill(
        month,
        roomId,
        {
          label: ADJUSTMENT_TYPE_LABELS[type],
          amount,
          note: note.trim(),
          // The unit count travels with the adjustment, so the slip prints the
          // unit figure this correction was priced at.
          ...(type === 'units' && Number.isFinite(unitsNumber) ? { units: unitsNumber } : {}),
        },
        type === 'prev_due' ? 'prev_due' : 'adjustment',
      );
      setAdjustments(await repo.listAdjustments(month));
      resetInputs();
    } catch {
      // The save pair, in the screen's own { bn, en } shape — never the raw message.
      setError({
        bn: t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
        en: t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const unitsHelper =
    units !== '' && Number.isFinite(unitsNumber)
      ? t(
          `${fmt.digits(units)} ইউনিট × ৳${fmt.digits(rate)} = ${fmt.taka(amount)} — সংখ্যা বদলালে টাকা নিজে নিজে হিসাব হবে`,
          `${fmt.digits(units)} units × ৳${fmt.digits(rate)} = ${fmt.taka(amount)} — the amount updates as you change the number`,
        )
      : t(
          'সংখ্যা বদলালে টাকা নিজে নিজে হিসাব হবে',
          'The amount updates as you change the number',
        );

  /**
   * Which rate the correction is priced at — and, when the bill was priced at
   * an older rate, what the property's current rate is. The owner is never
   * surprised by the number on the slip.
   */
  const rateNote = !unitsPricing.fromBill
    ? t(
        `এই বিলে ইউনিটের হিসাব নেই — বাড়ির বর্তমান রেট ৳${fmt.digits(propertyRate)} ব্যবহার হচ্ছে`,
        `This bill has no unit figure — the property's current rate ৳${fmt.digits(propertyRate)} is used`,
      )
    : rate !== propertyRate
      ? t(
          `এই বিলের রেট: ৳${fmt.digits(rate)} (বাড়ির বর্তমান রেট ৳${fmt.digits(propertyRate)})`,
          `This bill's rate: ৳${fmt.digits(rate)} (the property's current rate is ৳${fmt.digits(propertyRate)})`,
        )
      : t(
          `এই বিলের রেট: ৳${fmt.digits(rate)}`,
          `This bill's rate: ৳${fmt.digits(rate)}`,
        );

  const previewBackTo = month ? `/bills/preview?month=${month}` : '/bills/preview';

  if (loadError) {
    return (
      <>
        <PageHeader
          title={t('অ্যাডজাস্টমেন্ট', 'Adjustment')}
          backTo={previewBackTo}
          backLabel={t('পেছনে যান', 'Go back')}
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

  if (loading || !property) {
    return (
      <>
        <PageHeader
          title={t('অ্যাডজাস্টমেন্ট', 'Adjustment')}
          subtitle={t('লোড হচ্ছে…', 'Loading…')}
          backTo={previewBackTo}
          backLabel={t('পেছনে যান', 'Go back')}
        />
        <div
          className="mt-4 w-full space-y-4"
          aria-busy="true"
          aria-label={t('লোড হচ্ছে', 'Loading')}
        >
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="rounded-card border border-border bg-surface-raised px-5 py-4"
              aria-hidden="true"
            >
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-3 h-10 w-full rounded-input" />
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="w-full">
      <PageHeader
        title={t('অ্যাডজাস্টমেন্ট', 'Adjustment')}
        subtitle={`${fmt.month(month)} · ${property.name}`}
        backTo={previewBackTo}
        backLabel={t('পেছনে যান', 'Go back')}
      />

      {billRooms.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={t('এই মাসে কোনো বিল নেই', 'No bills this month')}
            caption={t(
              'আগে মিটার রিডিং দিয়ে বিল হিসাব করুন।',
              'Calculate the bills first from the meter readings.',
            )}
          />
        </div>
      ) : (
        <>
          <section className="mt-4 rounded-card border border-border bg-surface-raised px-5 py-4">
            <label htmlFor="rentee" className="mb-1.5 block text-sm font-medium text-ink">
              {t('রেন্টি বাছাই করুন', 'Select the tenant')}
            </label>
            <div className="relative">
              <select
                id="rentee"
                value={roomId}
                onChange={(event) => setRoomId(event.target.value)}
                className="w-full appearance-none rounded-input border border-border bg-surface-raised px-4 py-3 pr-10 text-md text-ink transition-colors focus:border-border-focus"
              >
                {billRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {`${t('রুম', 'Room')} ${fmt.digits(room.number)} · ${tenantNameForRoom(room.id)}`}
                  </option>
                ))}
              </select>
              <ChevronIcon />
            </div>
          </section>

          <section className="mt-3 rounded-card border border-border bg-surface-raised px-5 py-4">
            <p className="text-sm font-medium text-ink">
              {t('অ্যাডজাস্টমেন্টের ধরন', 'Type of adjustment')}
            </p>

            <div className="mt-3 grid gap-3">
              <RadioCard
                name="adj-type"
                value="units"
                checked={type === 'units'}
                onChange={() => setType('units')}
                title={t('অতিরিক্ত ইউনিট', 'Extra units')}
                description={t(
                  `বিদ্যুৎ ইউনিট যোগ হবে — ৳${fmt.digits(rate)}/ইউনিট`,
                  `Extra electricity units — ৳${fmt.digits(rate)}/unit`,
                )}
              />
              <RadioCard
                name="adj-type"
                value="charge"
                checked={type === 'charge'}
                onChange={() => setType('charge')}
                title={t('এককালীন চার্জ', 'One-time charge')}
                description={t(
                  'মেরামত, ফাইন বা অন্য কোনো নির্দিষ্ট টাকা',
                  'Repairs, fines or any other fixed amount',
                )}
              />
              <RadioCard
                name="adj-type"
                value="prev_due"
                checked={type === 'prev_due'}
                onChange={() => setType('prev_due')}
                title={t('আগের বাকি', 'Previous due')}
                description={t(
                  'এই মাসের আগের বাকি বা অগ্রিম — বিয়োগ দিলে জমা',
                  'Previous due or advance for this month — a negative amount is a deposit',
                )}
              />
            </div>

            {type === 'units' ? (
              <div className="mt-4">
                <label htmlFor="units-input" className="mb-1.5 block text-sm font-medium text-ink">
                  {t('ইউনিট সংখ্যা', 'Number of units')}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    id="units-input"
                    type="text"
                    inputMode="numeric"
                    value={units}
                    onChange={(event) => setUnits(event.target.value)}
                    className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors focus:border-border-focus"
                  />
                  <div className="flex items-center justify-between rounded-input border border-border bg-surface-soft px-4 py-3">
                    <span className="text-sm text-ink-muted">{t('টাকা', 'Taka')}</span>
                    <span className="text-md font-bold text-ink">{fmt.taka(amount)}</span>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-ink-faint">{unitsHelper}</p>
                <p className="mt-1 text-xs text-ink-muted">{rateNote}</p>
              </div>
            ) : type === 'charge' ? (
              <div className="mt-4">
                <label htmlFor="charge-input" className="mb-1.5 block text-sm font-medium text-ink">
                  {t('চার্জের পরিমাণ', 'Charge amount')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-md font-medium text-ink-faint">
                    ৳
                  </span>
                  <input
                    id="charge-input"
                    type="number"
                    inputMode="numeric"
                    placeholder={t('যেমন ৫০০', 'e.g. 500')}
                    value={charge}
                    onChange={(event) => setCharge(event.target.value)}
                    className="w-full rounded-input border border-border bg-surface-raised py-3 pl-10 pr-4 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
                  />
                </div>
                <p className="mt-1.5 text-xs text-ink-faint">
                  {t(
                    'এই টাকা লেজারে যোগ হবে — বিল আবার তৈরি করতে হবে না',
                    'This amount is added to the ledger — the bill is not regenerated',
                  )}
                </p>
              </div>
            ) : (
              <div className="mt-4">
                <label htmlFor="due-input" className="mb-1.5 block text-sm font-medium text-ink">
                  {t('আগের বাকির পরিমাণ', 'Previous due amount')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-md font-medium text-ink-faint">
                    ৳
                  </span>
                  <input
                    id="due-input"
                    type="number"
                    placeholder={t('যেমন ৩০০০ (জমা হলে -৩০০০)', 'e.g. 3000 (-3000 if a deposit)')}
                    value={due}
                    onChange={(event) => setDue(event.target.value)}
                    className="w-full rounded-input border border-border bg-surface-raised py-3 pl-10 pr-4 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
                  />
                </div>
                <p className="mt-1.5 text-xs text-ink-faint">
                  {due !== '' && Number.isFinite(dueNumber) && dueNumber !== 0
                    ? t(
                        `${fmt.taka(amount)} — আগের বাকি হিসেবে যোগ হবে`,
                        `${fmt.taka(amount)} — added as previous due`,
                      )
                    : t(
                        'আগের মাসের বাকি লিখুন। অগ্রিম বা জমা হলে বিয়োগ চিহ্ন দিয়ে লিখুন।',
                        'Write last month’s due. If it is an advance or a deposit, write it with a minus sign.',
                      )}
                </p>
              </div>
            )}

            <div className="mt-4">
              <label htmlFor="adj-note" className="mb-1.5 block text-sm font-medium text-ink">
                {t('নোট', 'Note')} <span className="text-danger">*</span>
              </label>
              <textarea
                id="adj-note"
                rows={3}
                required
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t(
                  'যেমন: ১০৬-এর ফাঁকা রুম থেকে ৩ দিন বিদ্যুৎ নিয়েছে',
                  'e.g. Took 3 days of electricity from the empty room 106',
                )}
                className="w-full resize-none rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
              />
              <p className="mt-1.5 text-xs text-ink-faint">
                {t(
                  'নোট লিখতে হবে — লেজারে থাকবে; কাগজ আবার প্রিন্ট করলে তখন দেখা যাবে',
                  'A note is required — it stays in the ledger and shows on the slip when it is reprinted',
                )}
              </p>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-[8px] border border-[#8CC3DD] bg-[#EDF7FC] px-4 py-3">
              <InfoIcon />
              <p className="text-xs leading-relaxed text-[#162347]">
                {t(
                  'ভুল এন্ট্রি এখানেই ঠিক করুন। লেজারও সেই অনুযায়ী আপডেট হবে। এখান থেকে বিল আবার তৈরি হয় না। খালি রুমে কেউ বিদ্যুৎ নিলে ম্যানুয়ালি যোগ করুন।',
                  'Fix a wrong entry right here. The ledger updates to match. The bill is never regenerated from here. If someone used electricity in a vacant room, add it manually.',
                )}
              </p>
            </div>
          </section>

          {error ? <p className="mt-3 text-sm font-medium text-[#C92A2A]">{t(error.bn, error.en)}</p> : null}

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link
              to={previewBackTo}
              className={buttonClass({
                variant: 'secondary',
                className: 'w-full sm:w-auto',
              })}
            >
              {t('বাতিল', 'Cancel')}
            </Link>
            <Button
              onClick={onSubmit}
              disabled={busy}
              leadingIcon={<PlusIcon />}
              className="w-full sm:w-auto"
            >
              {t('যোগ করুন', 'Add')}
            </Button>
          </div>

          <section className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                {t('চলতি মাসের অ্যাডজাস্টমেন্ট', 'This month’s adjustments')}
              </h2>
              <span className="text-xs font-medium text-ink-faint">
                {t(
                  `${fmt.digits(adjustments.length)}টি · ${fmt.month(month)}`,
                  `${fmt.digits(adjustments.length)} ${adjustments.length === 1 ? 'item' : 'items'} · ${fmt.month(month)}`,
                )}
              </span>
            </div>

            {adjustments.length === 0 ? (
              <div className="mt-2 flex flex-col items-center rounded-card border border-dashed border-border bg-surface-raised px-6 py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-soft text-ink-faint">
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
                    <path d="M12 9v4M12 17h.01" />
                    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                  </svg>
                </span>
                <h3 className="mt-3 text-sm font-semibold text-ink">
                  {t('এই মাসে কোনো অ্যাডজাস্টমেন্ট নেই', 'No adjustments this month')}
                </h3>
                <p className="mt-1 max-w-60 text-xs text-ink-muted">
                  {t(
                    'নতুন অ্যাডজাস্টমেন্ট যোগ করলে এখানে দেখা যাবে।',
                    'New adjustments will show here once you add them.',
                  )}
                </p>
              </div>
            ) : (
              <div className="mt-2 divide-y divide-border rounded-card border border-border bg-surface-raised">
                {adjustments.map((adjustment) => {
                  const isUnits = adjustment.label === ADJUSTMENT_TYPE_LABELS.units;
                  const isPrevDue = adjustment.label === ADJUSTMENT_TYPE_LABELS.prev_due;
                  return (
                    <div key={adjustment.id} className="flex items-start gap-3 p-4">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD]/60 bg-[#EBF0FA] text-sm font-bold text-[#2A468E]">
                        {initials(tenantNameForRoom(adjustment.roomId))}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="text-sm font-semibold text-ink">
                            {tenantNameForRoom(adjustment.roomId)}
                          </p>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                              isUnits
                                ? 'border border-[#8CC3DD] bg-[#EBF0FA] text-[#2A468E]'
                                : isPrevDue
                                  ? 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]'
                                  : 'border border-[#8CC3DD] bg-[#EDF7FC] text-[#0B6992]',
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                isUnits ? 'bg-[#2A468E]' : isPrevDue ? 'bg-[#C92A2A]' : 'bg-[#0B6992]',
                              )}
                            />
                            {typeLabel(adjustment.label)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {`${t('রুম', 'Room')} ${fmt.digits(roomNumber(adjustment.roomId))} · ${fmt.taka(adjustment.amount)}`}
                        </p>
                        {adjustment.note ? (
                          <p className="mt-1 text-xs text-ink-faint">{adjustment.note}</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
