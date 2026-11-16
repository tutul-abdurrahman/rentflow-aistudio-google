import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { cn } from '../lib/cn';
import { cycleTotal } from '../lib/engine';
import { isOn } from '../lib/features';
import { useI18n } from '../lib/i18n';
import { adjustmentTypeLabel } from '../lib/i18n/common';
import { resolveScreenMonth } from '../lib/screen-month';
import type { Bill, BillLine, Loan, Property, Room, Tenant } from '../lib/types';

/**
 * 17 — বিল প্রিভিউ. Monthly cycle step 2: review the papers listBills() built,
 * then print (04). Do NOT collect here (handoff §8/§14). Adjustments (18) are
 * linked; a per-room reprint (21) is available for lost slips.
 */

interface BillView {
  bill: Bill;
  roomNumber: string;
  tenantName: string;
  rent: number;
  utilities: number;
  waste: number;
  adjustments: number;
  adjustmentLines: BillLine[];
  prevDue: number;
  loan: number;
  utilityUnits: number;
  loanRecord?: Loan;
}

const sumKind = (bill: Bill, kind: BillLine['kind']): number =>
  bill.lines.filter((line) => line.kind === kind).reduce((sum, line) => sum + line.amount, 0);

/**
 * Unit truth for a bill is the engine line detail ('123 unit × 7.5',
 * '83.33 unit × 7.5'), not the current property rate. Dividing the stored
 * ৳ utilities by today's rate breaks as soon as the rate changes.
 *
 * The stored detail is parsed as-is — it is never translated or rewritten.
 */
const lineUnits = (line?: BillLine): number => {
  const match = line?.detail ? /^(-?\d+(?:\.\d+)?)\s*unit/.exec(line.detail.trim()) : null;
  return match ? Number(match[1]) : 0;
};

function CalendarIcon() {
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
      <path d="M6 3v2M18 3v2M3 8h18" />
      <rect x="3" y="5" width="18" height="16" rx="2" />
    </svg>
  );
}

function PrintIcon() {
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
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a1 1 0 0 1-1-1v-5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5a1 1 0 0 1-1 1h-2" />
      <path d="M6 14h12v8H6z" />
    </svg>
  );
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

export default function BillPreview() {
  const repo = useRepository();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { lang, t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [month, setMonth] = useState('');
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const resolvedMonth = await resolveScreenMonth(repo, searchParams.get('month'));
      const [prop, roomList, tenantList, loanList, billList] = await Promise.all([
        repo.getProperty(),
        repo.listRooms(),
        repo.listTenants(),
        repo.listLoans(),
        repo.listBills(resolvedMonth),
      ]);
      if (!alive) return;
      setMonth(resolvedMonth);
      setProperty(prop);
      setRooms(roomList);
      setTenants(tenantList);
      setLoans(loanList);
      setBills(billList);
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
    return (roomId: string): string => map.get(roomId) ?? '';
  }, [rooms]);

  const tenantName = useMemo(() => {
    const map = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));
    return (tenantId: string): string => map.get(tenantId) ?? '';
  }, [tenants]);

  const views = useMemo<BillView[]>(
    () =>
      bills.map((bill) => {
        const loan = loans.find((item) => item.tenantId === bill.tenantId && item.status === 'active');
        const utilities = bill.utilitiesTotal;
        const electricity = bill.lines.find((line) => line.kind === 'electricity');
        const water = bill.lines.find((line) => line.kind === 'water');
        return {
          bill,
          roomNumber: roomNumber(bill.roomId),
          tenantName: tenantName(bill.tenantId),
          rent: sumKind(bill, 'rent'),
          utilities,
          waste: sumKind(bill, 'waste'),
          adjustments: sumKind(bill, 'adjustment'),
          adjustmentLines: bill.lines.filter((line) => line.kind === 'adjustment'),
          prevDue: sumKind(bill, 'prev_due'),
          loan: sumKind(bill, 'loan'),
          utilityUnits: lineUnits(electricity) + lineUnits(water),
          loanRecord: loan,
        };
      }),
    [bills, loans, roomNumber, tenantName],
  );

  const selected = views.find((view) => view.bill.id === selectedId) ?? null;

  const totals = useMemo(() => {
    const billed = cycleTotal(bills);
    const paid = bills.reduce((sum, bill) => sum + bill.paidAmount, 0);
    return { billed, paid, due: billed - paid };
  }, [bills]);

  const vacantNumbers = useMemo(
    () => rooms.filter((room) => room.status === 'vacant').map((room) => fmt.digits(room.number)),
    [rooms, fmt],
  );

  const rateLabel = property ? fmt.digits(property.electricityRate) : '';
  const wasteLabel = property ? fmt.digits(property.wasteFee) : '';

  /** Back to the meter screen for the SAME cycle — never an empty draft month. */
  const metersBackTo = month ? `/bills/meters?month=${month}` : '/bills/meters';

  /**
   * '123 unit × 7.5' → '১২৩ ইউনিট × ৭.৫' (Bangla) | '123 units × 7.5' (English).
   *
   * Only the DISPLAY copy is localized — the stored `detail` string is left
   * exactly as the engine wrote it, so `lineUnits` keeps parsing the unit
   * count and the rate out of it.
   */
  const detailUnits = (detail?: string): string => {
    if (!detail) return '';
    return fmt.digits(detail).replace(' unit × ', lang === 'bn' ? ' ইউনিট × ' : ' units × ');
  };

  const utilityNote = (view: BillView): string => {
    const parts: string[] = [];
    const electricity = view.bill.lines.find((line) => line.kind === 'electricity');
    const water = view.bill.lines.find((line) => line.kind === 'water');
    if (electricity?.detail) {
      parts.push(`${t('বিদ্যুৎ', 'Electricity')} ${detailUnits(electricity.detail)}`);
    }
    if (water?.detail) {
      parts.push(`${t('পানি ভাগ', 'Water share')} ${detailUnits(water.detail)}`);
    }
    return parts.join(' + ');
  };

  /**
   * The adjustment TYPE name stored in the line detail (screen 18 → the
   * ledger). It is data — the English name is resolved for display through the
   * one shared table in src/lib/i18n/common.ts; an unknown detail (the owner's
   * own text) passes through unchanged. The engine's own fallback label is
   * translated here.
   */
  const adjustmentLabel = (line: BillLine): string => {
    if (line.detail === undefined || line.detail === null) {
      return line.label === 'সমন্বয়' ? t('সমন্বয়', 'Adjustment') : line.label;
    }
    return adjustmentTypeLabel(lang, line.detail);
  };

  if (loadError) {
    return (
      <>
        <PageHeader title={t('বিল', 'Bill')} backTo={metersBackTo} />
        <div className="mt-4">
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
          title={t('বিল', 'Bill')}
          subtitle={t('লোড হচ্ছে…', 'Loading…')}
          backTo={metersBackTo}
        />
        <div aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading…')}>
          <div className="mt-3 flex flex-wrap items-center gap-2 md:justify-end" aria-hidden="true">
            <div className="skeleton h-10 w-28" />
            <div className="skeleton h-10 w-20" />
            <div className="skeleton h-10 w-24" />
          </div>
          <div
            className="mt-3 overflow-hidden rounded-card border border-border bg-surface-raised"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between px-5 py-4">
              <div className="skeleton h-4 w-36" />
              <div className="skeleton h-4 w-20" />
            </div>
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-3 border-t border-border px-5 py-3.5"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="skeleton h-4 w-28" />
                  <div className="skeleton h-3 w-40 max-w-[60%]" />
                </div>
                <div className="skeleton h-5 w-20" />
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-card border border-border bg-surface-raised px-5 py-4" aria-hidden="true">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-3 h-5 w-32" />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`${t('বিল', 'Bill')} — ${fmt.month(month)}`}
        subtitle={property.name}
        backTo={metersBackTo}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2 md:justify-end">
        <span className="inline-flex h-10 items-center gap-1.5 rounded-pill border border-border bg-surface-raised px-3.5 text-sm font-semibold text-ink">
          <CalendarIcon />
          {fmt.month(month)}
        </span>
        {bills.length > 0 ? (
          <Link
            to={`/bills/print?month=${month}`}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-button bg-primary px-4 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active"
          >
            <PrintIcon />
            {t('প্রিন্ট করুন', 'Print')}
          </Link>
        ) : null}
      </div>

      {bills.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={t('এই মাসের কাগজ তৈরি হয়নি', 'No slips for this month')}
            caption={t(
              'মিটার রিডিং দিয়ে বিল হিসাব করুন।',
              'Calculate the bill from the meter readings.',
            )}
            actionLabel={t('মিটার রিডিং দিন', 'Enter meter readings')}
            onAction={() => navigate(`/bills/meters?month=${month}`)}
          />
        </div>
      ) : (
        <>
          <section
            className="mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
            aria-label={t(`${fmt.month(month)} বিলের সারসংক্ষেপ`, `${fmt.month(month)} bill summary`)}
          >
            <div className="grid grid-cols-3 divide-x divide-border">
              <div className="px-3 py-4 text-center sm:px-4">
                <p className="text-xs text-ink-faint">{t('মোট বিল', 'Total bill')}</p>
                <p className="mt-1 text-lg font-bold leading-none text-ink sm:text-xl">
                  {fmt.taka(totals.billed)}
                </p>
              </div>
              <div className="px-3 py-4 text-center sm:px-4">
                <p className="text-xs text-ink-faint">{t('আদায় হয়েছে', 'Collected')}</p>
                <p className="mt-1 text-lg font-bold leading-none text-ink sm:text-xl">
                  {fmt.taka(totals.paid)}
                </p>
              </div>
              <div className="px-3 py-4 text-center sm:px-4">
                <p className="text-xs text-ink-faint">{t('নিট বাকি', 'Net due')}</p>
                <p className="mt-1 text-lg font-bold leading-none text-ink sm:text-xl">
                  {fmt.taka(totals.due)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-border bg-surface-soft px-4 py-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {t(`${fmt.digits(bills.length)}টি কাগজ তৈরি`, `${fmt.digits(bills.length)} slips created`)}
                {vacantNumbers.length > 0
                  ? ` · ${t(`${vacantNumbers.join(', ')} খালি`, `${vacantNumbers.join(', ')} vacant`)}`
                  : ''}
              </span>
              <span>
                {t(
                  `বর্তমান রেট: বিদ্যুৎ ৳${rateLabel}/ইউনিট · ওয়েস্ট ৳${wasteLabel}/রুম`,
                  `Current rate: Electricity ৳${rateLabel}/unit · Waste ৳${wasteLabel}/room`,
                )}
              </span>
            </div>
          </section>

          <section className="mt-4 md:hidden" aria-label={t('রেন্টি অনুযায়ী বিল', 'Bills by tenant')}>
            <div className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
              {views.map((view) => (
                <button
                  key={view.bill.id}
                  type="button"
                  onClick={() => setSelectedId(view.bill.id)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-soft"
                >
                  <span className="w-10 shrink-0 text-sm font-bold text-ink">
                    {fmt.digits(view.roomNumber)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {view.tenantName}
                  </span>
                  <span className="shrink-0 text-base font-bold text-ink">
                    {fmt.taka(view.bill.total)}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section
            className="mt-4 hidden md:block"
            aria-label={t('রেন্টি অনুযায়ী বিল টেবিল', 'Bills by tenant table')}
          >
            <div className="overflow-x-auto rounded-card border border-border bg-surface-raised">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr>
                    {[t('রুম', 'Room'), t('নাম', 'Name')].map((head) => (
                      <th
                        key={head}
                        className="border-b-2 border-border-strong bg-surface-soft px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-ink"
                      >
                        {head}
                      </th>
                    ))}
                    {[
                      t('ভাড়া', 'Rent'),
                      t('বিদ্যুৎ ও পানি', 'Electricity and water'),
                      t('ওয়েস্ট', 'Waste'),
                      t('আগের বাকি', 'Previous due'),
                      // The loan installment is only a column while loans are on.
                      ...(isOn('loans') ? [t('লোন', 'Loan')] : []),
                    ].map((head) => (
                      <th
                        key={head}
                        className="border-b-2 border-border-strong bg-surface-soft px-3 py-2.5 text-right text-xs font-semibold whitespace-nowrap text-ink-muted"
                      >
                        {head}
                      </th>
                    ))}
                    <th className="border-b-2 border-border-strong bg-surface-soft px-3 py-2.5 text-right text-xs font-semibold whitespace-nowrap text-ink">
                      {t('মোট', 'Total')}
                    </th>
                    <th className="border-b-2 border-border-strong bg-surface-soft px-3 py-2.5 text-right text-xs font-semibold whitespace-nowrap text-ink-muted">
                      {t('রিপ্রিন্ট', 'Reprint')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {views.map((view) => (
                    <tr key={view.bill.id}>
                      <td className="border-b border-border px-3 py-2.5 font-bold whitespace-nowrap text-ink">
                        {fmt.digits(view.roomNumber)}
                      </td>
                      <td className="border-b border-border px-3 py-2.5 whitespace-nowrap text-ink">
                        {view.tenantName}
                      </td>
                      <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap text-ink">
                        {fmt.taka(view.rent)}
                      </td>
                      <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap">
                        <span className="block text-ink">{fmt.taka(view.utilities)}</span>
                        <span className="block text-[10px] text-ink-faint">
                          {t(
                            `${fmt.number(view.utilityUnits)} ইউনিট`,
                            `${fmt.number(view.utilityUnits)} units`,
                          )}
                        </span>
                      </td>
                      <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap text-ink-muted">
                        {fmt.taka(view.waste)}
                      </td>
                      <td
                        className={cn(
                          'border-b border-border px-3 py-2.5 text-right whitespace-nowrap',
                          view.prevDue > 0 ? 'font-semibold text-danger' : 'text-ink-faint',
                        )}
                      >
                        {fmt.taka(view.prevDue)}
                      </td>
                      {isOn('loans') ? (
                        <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap">
                          {view.loan > 0 ? (
                            <>
                              <span className="block font-semibold text-ink">{fmt.taka(view.loan)}</span>
                              {view.loanRecord ? (
                                <span className="block text-[10px] text-ink-faint">
                                  {t(
                                    `কিস্তি ${fmt.digits(view.loanRecord.paidInstallments)}/${fmt.digits(view.loanRecord.installmentCount)}`,
                                    fmt.installment(
                                      view.loanRecord.paidInstallments,
                                      view.loanRecord.installmentCount,
                                    ),
                                  )}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-ink-faint">—</span>
                          )}
                        </td>
                      ) : null}
                      <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap">
                        <span className="block font-bold text-ink">{fmt.taka(view.bill.total)}</span>
                        {view.adjustments !== 0 ? (
                          <span className="block text-[10px] text-ink-faint">
                            {t(
                              `${fmt.taka(view.adjustments)} সমন্বয়`,
                              `${fmt.taka(view.adjustments)} adjustment`,
                            )}
                          </span>
                        ) : null}
                      </td>
                      <td className="border-b border-border px-3 py-2.5 text-right whitespace-nowrap">
                        <Link
                          to={`/bills/reprint/${view.bill.tenantId}?month=${month}`}
                          className="text-xs font-semibold text-ink-muted underline-offset-2 transition-colors hover:text-ink hover:underline"
                        >
                          {t('রিপ্রিন্ট', 'Reprint')}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <p className="mt-2 text-xs text-ink-faint">
            {t(
              `রুম ${vacantNumbers.join(', ') || '—'} খালি — এই মাসে কাগজ নেই। ওয়েস্ট, পানির ভাগ বা বিদ্যুৎ যোগ হয়নি।`,
              `Rooms ${vacantNumbers.join(', ') || '—'} vacant — no slips for this month. No waste, water share or electricity was added.`,
            )}
          </p>

          <div className="mt-4 pb-1 md:mt-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
              <Link
                to={`/bills/print?month=${month}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active md:flex-1"
              >
                <PrintIcon />
                {t('প্রিন্ট করুন', 'Print')}
              </Link>
              <Link
                to={`/bills/adjustments?month=${month}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-button border border-secondary bg-surface-raised px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active md:flex-1"
              >
                <PlusIcon />
                {t('অ্যাডজাস্টমেন্ট', 'Adjustment')}
              </Link>
            </div>
            <p className="mt-2 text-center text-xs text-ink-faint">
              {t(
                'এই কাগজগুলো এখন ভাড়াটেদের হাতে দিন। টাকা এলে কালেকশনে লেজারে লেখা হবে — নতুন রিসিট প্রিন্ট করতে হবে না।',
                'Hand these slips to the tenants now. When the money comes in it goes into the collection ledger — no new receipt needs printing.',
              )}
            </p>
          </div>
        </>
      )}

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        ariaLabel={t('বিলের বিবরণ', 'Bill details')}
      >
        {selected ? (
          <>
            <div className="mt-4">
              <h2 className="text-lg font-semibold text-ink">
                {t(
                  `রুম ${fmt.digits(selected.roomNumber)}`,
                  `Room ${fmt.digits(selected.roomNumber)}`,
                )}{' '}
                · {selected.tenantName}
              </h2>
              <p className="text-sm text-ink-muted">{fmt.month(month)}</p>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-muted">{t('ভাড়া', 'Rent')}</span>
                <span className="font-semibold text-ink">{fmt.taka(selected.rent)}</span>
              </div>
              <div>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-ink-muted">{t('বিদ্যুৎ ও পানি', 'Electricity and water')}</span>
                  <span className="font-semibold text-ink">{fmt.taka(selected.utilities)}</span>
                </div>
                {utilityNote(selected) ? (
                  <p className="mt-1 text-xs text-ink-faint">{utilityNote(selected)}</p>
                ) : null}
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-2.5 text-sm">
                <span className="text-ink-muted">{t('ওয়েস্ট', 'Waste')}</span>
                <span className="font-semibold text-ink">{fmt.taka(selected.waste)}</span>
              </div>
              {selected.adjustmentLines.map((line) => (
                <div
                  key={`${line.detail ?? 'adj'}-${line.amount}`}
                  className="flex items-baseline justify-between text-sm"
                >
                  <span className="text-ink-muted">{adjustmentLabel(line)}</span>
                  <span className="font-semibold text-ink">{fmt.taka(line.amount)}</span>
                </div>
              ))}
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-muted">{t('আগের বাকি', 'Previous due')}</span>
                <span
                  className={cn(
                    'font-semibold',
                    selected.prevDue > 0 ? 'text-danger' : 'text-ink',
                  )}
                >
                  {fmt.taka(selected.prevDue)}
                </span>
              </div>
              {selected.loan > 0 ? (
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-ink-muted">{t('লোন কিস্তি', 'Loan installment')}</span>
                    <span className="font-semibold text-ink">{fmt.taka(selected.loan)}</span>
                  </div>
                  {selected.loanRecord?.note ? (
                    <p className="mt-1 text-xs text-ink-faint">{selected.loanRecord.note}</p>
                  ) : null}
                </div>
              ) : null}
              <div className="flex items-baseline justify-between border-t-2 border-border-strong pt-2.5 text-sm font-bold text-ink">
                <span>{t('মোট', 'Total')}</span>
                <span className="text-base">{fmt.taka(selected.bill.total)}</span>
              </div>
            </div>

            <Link
              to={`/bills/reprint/${selected.bill.tenantId}?month=${month}`}
              className="mt-5 inline-flex w-full items-center justify-center rounded-button border border-secondary bg-surface-raised px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
            >
              {t('কাগজ আবার প্রিন্ট করুন', 'Reprint the slip')}
            </Link>
            <Button
              variant="ghost"
              fullWidth
              className="mt-2"
              onClick={() => setSelectedId(null)}
            >
              {t('বন্ধ করুন', 'Close')}
            </Button>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
