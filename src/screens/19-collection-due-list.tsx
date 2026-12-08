import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import StatusChip from '../components/StatusChip';
import { cn } from '../lib/cn';
import { cycleTotal } from '../lib/engine';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { resolveScreenMonth } from '../lib/screen-month';
import { initials } from '../lib/view';
import type { Bill, LedgerEntry, Property, PropertyRole, Room, Tenant } from '../lib/types';

/**
 * 19 — কালেকশন. The owner records what came in against the papers already
 * printed. recordPayment() writes a ledger entry only — no receipt is created
 * anywhere on this flow (handoff §10/§14).
 */

/**
 * The domain BillStatus ('due' | 'partial' | 'paid') plus 'overdue' — a bill
 * that carries a previous due. All four are StatusChip variants, so the chip
 * always has a label and a variant for the state it shows.
 */
type BillStatus = 'due' | 'partial' | 'paid' | 'overdue';

interface DueView {
  bill: Bill;
  roomNumber: string;
  tenantName: string;
  tenantPhone: string;
  total: number;
  paid: number;
  due: number;
  hasPrevDue: boolean;
  status: BillStatus;
}

/**
 * The collection summary for one cycle — billed, collected, remaining, percent.
 *
 * BOTH sides of the comparison use the same basis: the bills of this cycle.
 * `collected` is the money collected AGAINST those papers (Σ bill.paidAmount),
 * not the money that changed hands in this calendar month.
 *
 * The screen used to mix the two: `billed` came from the bill month while
 * `collected` came from `getDashboard(month).collectedTotal`, which the engine
 * filters by `paidAt` — the CASH month. A tenant who paid on the 5th of the
 * following month was shown as 0% collected with the full amount due, while
 * the row underneath said paid. Screen 17 already uses this bill basis.
 */
export function collectionTotals(bills: Bill[]): {
  billed: number;
  collected: number;
  remaining: number;
  percent: number;
} {
  const billed = cycleTotal(bills);
  const collected = bills.reduce((sum, bill) => sum + bill.paidAmount, 0);
  return {
    billed,
    collected,
    remaining: Math.max(0, billed - collected),
    percent: billed > 0 ? Math.round((collected / billed) * 100) : 0,
  };
}

function BanknoteIcon() {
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
      <path d="M2 7h20v10H2V7z" />
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
      <path d="M6 10h.01M18 14h.01" />
    </svg>
  );
}

function CheckIcon() {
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
      <path d="m4 12 5 5L20 7" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

const METHODS = ['নগদ', 'বিকাশ'] as const;

function buildWaPhone(rawPhone: string): string {
  const digits = asciiDigits(rawPhone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('880')) return digits;
  return digits;
}

export default function CollectionDueList() {
  const repo = useRepository();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [month, setMonth] = useState('');
  const [property, setProperty] = useState<Property | null>(null);
  const [role, setRole] = useState<PropertyRole | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('নগদ');
  const [note, setNote] = useState('');
  const [copiedBillId, setCopiedBillId] = useState<string | null>(null);

  const [voidTarget, setVoidTarget] = useState<LedgerEntry | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const resolvedMonth = await resolveScreenMonth(repo, searchParams.get('month'));
      const [prop, myRole, roomList, tenantList, billList, ledgerList] = await Promise.all([
        repo.getProperty(),
        repo.getMyRole(),
        repo.listRooms(),
        repo.listTenants(),
        repo.listBills(resolvedMonth),
        repo.listLedger(resolvedMonth),
      ]);
      if (!alive) return;
      setMonth(resolvedMonth);
      setProperty(prop);
      setRole(myRole);
      setRooms(roomList);
      setTenants(tenantList);
      setBills(billList);
      setLedgerEntries(ledgerList);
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

  const tenantById = useMemo(
    () => new Map(tenants.map((tenant) => [tenant.id, tenant])),
    [tenants],
  );

  const views = useMemo<DueView[]>(
    () =>
      bills
        .map((bill) => {
          const hasPrevDue = bill.lines.some((line) => line.kind === 'prev_due');
          const due = Math.max(0, bill.total - bill.paidAmount);
          const status: BillStatus =
            due <= 0 ? 'paid' : hasPrevDue ? 'overdue' : bill.paidAmount > 0 ? 'partial' : 'due';
          const tenant = tenantById.get(bill.tenantId);
          return {
            bill,
            roomNumber: roomNumber(bill.roomId),
            tenantName: tenant?.name ?? '',
            tenantPhone: tenant?.phone ?? '',
            total: bill.total,
            paid: bill.paidAmount,
            due,
            hasPrevDue,
            status,
          };
        })
        .sort((a, b) =>
          asciiDigits(a.roomNumber).localeCompare(asciiDigits(b.roomNumber), undefined, {
            numeric: true,
            sensitivity: 'base',
          }),
        ),
    [bills, roomNumber, tenantById],
  );

  const { billed, collected, remaining, percent } = useMemo(() => collectionTotals(bills), [bills]);
  const openCount = views.filter((view) => view.due > 0).length;
  const paidCount = views.length - openCount;

  const selected = views.find((view) => view.bill.id === selectedId) ?? null;
  const canVoid = role === 'owner' || role === 'manager';

  const ledgerByBill = useMemo(() => {
    const map = new Map<string, LedgerEntry[]>();
    for (const entry of ledgerEntries) {
      if (entry.voidedAt) continue;
      const list = map.get(entry.billId) ?? [];
      list.push(entry);
      map.set(entry.billId, list);
    }
    return map;
  }, [ledgerEntries]);

  const selectedEntries = selected ? (ledgerByBill.get(selected.bill.id) ?? []) : [];

  const shareDueReminder = async (view: DueView) => {
    const message = t(
      `আসসালামু আলাইকুম ${view.tenantName}, ${property?.name ?? ''}-এর ${fmt.month(month)} মাসের রুম ${fmt.digits(view.roomNumber)}-এর বকেয়া বিল ${fmt.taka(view.due)} (কাগজ নং: ${view.bill.paperRef})। অনুগ্রহ করে পরিশোধ করুন।`,
      `Hello ${view.tenantName}, due rent bill for ${property?.name ?? ''}, Room ${fmt.digits(view.roomNumber)} (${fmt.month(month)}) is ${fmt.taka(view.due)} (Slip: ${view.bill.paperRef}). Please pay at your convenience.`,
    );
    const waPhone = buildWaPhone(view.tenantPhone);
    if (waPhone) {
      window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      await navigator.clipboard?.writeText(message);
      setCopiedBillId(view.bill.id);
      setTimeout(() => setCopiedBillId((cur) => (cur === view.bill.id ? null : cur)), 2500);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const confirmVoidPayment = async () => {
    if (!voidTarget) return;
    const reason = voidReason.trim();
    if (!reason) {
      setVoidError(t('বাতিলের কারণ লিখুন।', 'Enter a reason to void.'));
      return;
    }
    setVoiding(true);
    setVoidError(null);
    try {
      await repo.voidPayment(voidTarget.id, reason);
      const [billList, ledgerList] = await Promise.all([
        repo.listBills(month),
        repo.listLedger(month),
      ]);
      setBills(billList);
      setLedgerEntries(ledgerList);
      setVoidTarget(null);
      setVoidReason('');
    } catch {
      setVoidError(t('পেমেন্ট বাতিল করা যায়নি। আবার চেষ্টা করুন।', 'Could not void the payment. Please try again.'));
    } finally {
      setVoiding(false);
    }
  };

  /**
   * Payment method copy for the picker. The stored value stays Bangla — it
   * lands in the ledger entry — so only the on-screen word is translated.
   */
  const methodLabel = (option: (typeof METHODS)[number]) =>
    option === 'বিকাশ' ? t('বিকাশ', 'bKash') : t('নগদ', 'Cash');

  const previewBackTo = month ? `/bills/preview?month=${month}` : '/bills/preview';

  const openSheet = (view: DueView) => {
    setSelectedId(view.bill.id);
    setAmount(String(view.due > 0 ? view.due : ''));
    setMethod('নগদ');
    setNote('');
    setError(null);
    setVoidTarget(null);
    setVoidReason('');
    setVoidError(null);
  };

  const confirmPayment = async () => {
    if (!selected) return;
    const parsed = Number(amount);
    if (amount === '' || !Number.isFinite(parsed) || parsed <= 0) {
      setError(t('আদায়ের পরিমাণ দিন।', 'Enter the collection amount.'));
      return;
    }
    setBusy(true);
    try {
      await repo.recordPayment({
        billId: selected.bill.id,
        amount: parsed,
        paidAt: new Date().toISOString().slice(0, 10),
        method,
        note: note.trim() || undefined,
      });
      navigate(`/collection/success?month=${month}`, {
        state: { billId: selected.bill.id, amount: parsed, method },
      });
    } catch {
      setError(
        t(
          'আদায় রেকর্ড করা যায়নি। আবার চেষ্টা করুন।',
          'Could not record the collection. Please try again.',
        ),
      );
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <div className="w-full">
        <PageHeader
          title={t('কালেকশন', 'Collection')}
          backTo={previewBackTo}
        />
        <div className="mt-4">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      </div>
    );
  }

  if (loading || !property) {
    return (
      <div className="w-full">
        <PageHeader title={t('কালেকশন', 'Collection')} subtitle={t('লোড হচ্ছে…', 'Loading…')} backTo={previewBackTo} />
        <div aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading')}>
          <div className="mt-3 rounded-card border border-border bg-surface-raised px-5 py-4" aria-hidden="true">
            <div className="grid grid-cols-3 gap-3">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-5 w-24" />
              <div className="skeleton h-5 w-24" />
              <div className="skeleton h-5 w-24" />
            </div>
          </div>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="mt-3 flex items-center justify-between gap-3 rounded-card border border-border bg-surface-raised px-5 py-4"
              aria-hidden="true"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-3 w-24" />
              </div>
              <div className="flex items-center gap-3">
                <div className="skeleton h-5 w-20" />
                <div className="skeleton h-9 w-20 rounded-button" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PageHeader
        title={`${t('কালেকশন', 'Collection')} — ${fmt.month(month)}`}
        subtitle={property.name}
        backTo={previewBackTo}
      />
      <p className="mt-2 text-xs text-ink-faint">
        {t(
          'টাকা এলে লেজারে লিখুন। নতুন রিসিট প্রিন্ট করবেন না — কাগজ আগেই গেছে।',
          'When money comes in, write it in the ledger. Do not print a new receipt — the slip has already been issued.',
        )}
      </p>

      <section
        className="mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
        aria-label={t('কালেকশনের সারসংক্ষেপ', 'Collection summary')}
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#2A468E] to-[#4B9CC2]" aria-hidden="true" />
        <div className="grid grid-cols-3 divide-x divide-border">
          <div className="px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{t('মোট বিল', 'Total billed')}</p>
            <p className="font-display mt-1 text-lg leading-none font-bold tabular-nums text-ink sm:text-xl">
              {fmt.taka(billed)}
            </p>
          </div>
          <div className="bg-[#ECFDF5]/40 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">{t('আদায় হয়েছে', 'Collected')}</p>
            <p className="font-display mt-1 text-lg leading-none font-bold tabular-nums text-[#047857] sm:text-xl">
              {fmt.taka(collected)}
            </p>
          </div>
          <div className="bg-[#FEF2F2]/40 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C92A2A]">{t('নিট বাকি', 'Net due')}</p>
            <p
              className={cn(
                'font-display mt-1 text-lg leading-none font-bold tabular-nums sm:text-xl',
                remaining > 0 ? 'text-[#C92A2A]' : 'text-[#047857]',
              )}
            >
              {fmt.taka(remaining)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-[#EDF7FC]/60 px-4 py-2 text-xs text-ink-muted">
          <span>
            {`${t('এই মাসের বিলের', 'This month’s bills')} ${fmt.digits(percent)}% ${t('আদায়', 'collected')}`}
          </span>
          <span>
            {`${fmt.digits(openCount)} ${t('জনের বাকি', 'still due')} · ${fmt.digits(paidCount)} ${t('জন পরিশোধিত', 'paid')}`}
          </span>
        </div>
      </section>

      <section className="mt-4" aria-label={t('বকেয়া রেন্টিদের তালিকা', 'List of tenants with dues')}>
        <div className="divide-y divide-border rounded-card border border-border bg-surface-raised">
          {views.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">
              {t('এই মাসে কোনো বিল নেই।', 'No bills this month.')}
            </p>
          ) : (
            views.map((view) => {
              const isPaid = view.status === 'paid';
              const billPayments = ledgerByBill.get(view.bill.id) ?? [];
              return (
                <div key={view.bill.id} className="flex flex-wrap items-center gap-3 p-4 transition-colors hover:bg-[#ECF6FB]/35">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD]/60 bg-[#EBF0FA] text-sm font-bold text-[#2A468E]">
                    {initials(view.tenantName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{view.tenantName}</p>
                    <p className="text-xs text-ink-muted">
                      {`${t('রুম', 'Room')} ${fmt.digits(view.roomNumber)} · `}
                      {view.status === 'overdue'
                        ? `${t('আগের বাকি সহ মোট', 'Total with previous due')} ${fmt.taka(view.total)}`
                        : view.status === 'partial'
                          ? `${t('মোট', 'Total')} ${fmt.taka(view.total)} · ${fmt.taka(view.paid)} ${t('আদায়', 'collected')}`
                          : `${t('মোট', 'Total')} ${fmt.taka(view.total)}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        'text-sm font-bold tabular-nums',
                        isPaid ? 'text-[#047857]' : 'text-[#C92A2A]',
                      )}
                    >
                      {fmt.taka(view.due)}
                    </p>
                    <StatusChip
                      variant={view.status}
                      className="mt-0.5"
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!isPaid ? (
                      <button
                        type="button"
                        onClick={() => shareDueReminder(view)}
                        className="inline-flex shrink-0 items-center justify-center gap-1 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-2.5 py-2 text-xs font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
                        aria-label={t(
                          `${view.tenantName}-কে WhatsApp রিমাইন্ডার`,
                          `WhatsApp reminder to ${view.tenantName}`,
                        )}
                      >
                        <MessageIcon />
                        <span className="hidden sm:inline">
                          {copiedBillId === view.bill.id
                            ? t('কপি হয়েছে', 'Copied')
                            : t('রিমাইন্ডার', 'Reminder')}
                        </span>
                      </button>
                    ) : null}
                    {billPayments.length > 0 && isPaid ? (
                      <button
                        type="button"
                        onClick={() => openSheet(view)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-3 py-2 text-xs font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
                      >
                        <CheckIcon />
                        {t('লেনদেন', 'Payments')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPaid}
                        onClick={() => openSheet(view)}
                        className={cn(
                          'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs font-semibold transition-all',
                          isPaid
                            ? 'bg-surface-soft text-ink-faint'
                            : 'border border-[#2A468E] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] hover:border-[#1E3570] hover:bg-[#1E3570] active:translate-y-px',
                        )}
                      >
                        {isPaid ? <CheckIcon /> : <BanknoteIcon />}
                        {t('আদায়', 'Collect')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <Sheet
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        ariaLabel={t('আদায় নিশ্চিত করুন', 'Confirm collection')}
      >
        {selected ? (
          <>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
                <BanknoteIcon />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-ink">
                  {`${fmt.taka(selected.due)} ${t('আদায় নিশ্চিত করুন', 'to be collected')}`}
                </h2>
                <p className="text-sm text-ink-muted">
                  {`${t('রুম', 'Room')} ${fmt.digits(selected.roomNumber)} · ${selected.tenantName} · ${fmt.month(month)}`}
                </p>
              </div>
            </div>

            {selected.due > 0 ? (
              <>
                <div className="mt-4">
                  <label htmlFor="sheet-amount" className="mb-1.5 block text-sm font-medium text-ink">
                    {t('আদায়ের পরিমাণ', 'Collection amount')}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-md font-medium text-ink-faint">
                      ৳
                    </span>
                    <input
                      id="sheet-amount"
                      type="text"
                      inputMode="numeric"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      className="w-full rounded-input border border-border bg-surface-raised py-3 pl-10 pr-4 text-md font-semibold text-ink transition-colors focus:border-border-focus"
                    />
                  </div>
                </div>

                <p className="mt-4 text-sm font-medium text-ink">{t('আদায়ের মাধ্যম', 'Payment method')}</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {METHODS.map((option) => {
                    const isSelected = method === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setMethod(option)}
                        aria-pressed={isSelected}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-card border px-4 py-3 text-sm font-semibold text-ink transition-colors',
                          isSelected
                            ? 'border-border-focus bg-primary-tint'
                            : 'border-border bg-surface-raised hover:bg-surface-soft',
                        )}
                      >
                        <span
                          className={cn(
                            'h-3 w-3 rounded-full border-[1.5px]',
                            isSelected
                              ? 'border-primary bg-primary'
                              : 'border-border-strong bg-transparent',
                          )}
                        />
                        {methodLabel(option)}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4">
                  <label htmlFor="sheet-note" className="mb-1.5 block text-sm font-medium text-ink">
                    {t('নোট (ইচ্ছা হলে)', 'Note (optional)')}
                  </label>
                  <input
                    id="sheet-note"
                    type="text"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder={t('যেমন: বিকাশে পাঠিয়েছে', 'e.g. Sent via bKash')}
                    className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
                  />
                </div>

                {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}

                <div className="mt-5 flex gap-3">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setSelectedId(null)}
                  >
                    {t('বাতিল', 'Cancel')}
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={confirmPayment}
                    disabled={busy}
                    leadingIcon={<CheckIcon />}
                  >
                    {t('আদায় নিশ্চিত করুন', 'Confirm collection')}
                  </Button>
                </div>
              </>
            ) : null}

            {selectedEntries.length > 0 ? (
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {t('রেকর্ড করা পেমেন্ট', 'Recorded payments')}
                </p>
                <div className="mt-2 space-y-2">
                  {selectedEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-input border border-border bg-surface-soft px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {fmt.taka(entry.amount)}
                          {entry.method ? (
                            <span className="ml-1.5 text-xs font-normal text-ink-muted">
                              · {entry.method === METHODS[0] ? t('নগদ', 'Cash') : entry.method === METHODS[1] ? t('বিকাশ', 'bKash') : entry.method}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-ink-faint">
                          {fmt.date(entry.paidAt)}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </p>
                      </div>
                      {canVoid ? (
                        <button
                          type="button"
                          onClick={() => {
                            setVoidTarget(entry);
                            setVoidReason('');
                            setVoidError(null);
                          }}
                          className="shrink-0 rounded-button border border-danger px-2.5 py-1 text-xs font-semibold text-danger transition-colors hover:bg-danger-tint"
                        >
                          {t('বাতিল', 'Void')}
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>

                {voidTarget ? (
                  <div className="mt-3 rounded-card border border-danger bg-danger-tint p-3">
                    <p className="text-xs font-semibold text-danger">
                      {t(
                        `${fmt.taka(voidTarget.amount)} পেমেন্ট বাতিল করতে কারণ লিখুন`,
                        `Enter reason to void ${fmt.taka(voidTarget.amount)} payment`,
                      )}
                    </p>
                    <input
                      type="text"
                      value={voidReason}
                      onChange={(event) => {
                        setVoidError(null);
                        setVoidReason(event.target.value);
                      }}
                      placeholder={t('যেমন: ভুল রুমে এন্ট্রি হয়েছিল', 'e.g. Entered on wrong room')}
                      className="mt-2 w-full rounded-input border border-border bg-surface-raised px-3 py-2 text-sm text-ink focus:border-border-focus"
                    />
                    {voidError ? <p className="mt-1.5 text-xs text-danger">{voidError}</p> : null}
                    <div className="mt-2.5 flex gap-2">
                      <Button
                        variant="secondary"
                        className="flex-1 py-2 text-xs"
                        onClick={() => setVoidTarget(null)}
                      >
                        {t('থাক', 'Keep')}
                      </Button>
                      <button
                        type="button"
                        disabled={voiding}
                        onClick={confirmVoidPayment}
                        className="flex-1 rounded-button bg-danger px-3 py-2 text-xs font-semibold text-surface-raised transition-opacity hover:opacity-90 disabled:opacity-60"
                      >
                        {voiding ? t('বাতিল হচ্ছে…', 'Voiding…') : t('বাতিল নিশ্চিত করুন', 'Confirm void')}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {selected.due <= 0 ? (
              <div className="mt-5">
                <Button variant="secondary" fullWidth onClick={() => setSelectedId(null)}>
                  {t('বন্ধ করুন', 'Close')}
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
