import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { buttonClass } from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { useI18n } from '../lib/i18n';
import { isMonthKey } from '../lib/screen-month';
import type { Bill, Property, Room, Tenant } from '../lib/types';
import { takaInWords } from './04-receipt-grid-print';

/**
 * 20 — আদায় সফল. Confirms the ledger entry that 19 just wrote. It must NOT
 * offer a payment receipt (handoff §14): the paper was printed before
 * collection, so there is nothing new to hand out.
 *
 * The bill's own month is the natural display source; `?month=` only steers
 * the onward navigation so a refresh keeps the owner on the same cycle.
 */

interface PaymentState {
  billId?: string;
  amount?: number;
  method?: string;
}

/**
 * Screen 19 hands the raw method key over in the navigation state ('নগদ' |
 * 'বিকাশ'). The Bangla UI appends the 'ে' case ending as it always has; the
 * English UI shows the plain method name. An unknown key falls back to
 * whatever the other screen sent.
 */
const METHOD_EN: Record<string, string> = {
  'নগদ': 'Cash',
  'বিকাশ': 'bKash',
  cash: 'Cash',
  bkash: 'bKash',
};

function BanknoteIcon() {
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
      <path d="M2 7h20v10H2V7z" />
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
      <path d="M6 10h.01M18 14h.01" />
    </svg>
  );
}

function HomeIcon() {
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
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}

function PrintIcon() {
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
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a1 1 0 0 1-1-1v-5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5a1 1 0 0 1-1 1h-2" />
      <path d="M6 14h12v8H6z" />
    </svg>
  );
}

export default function PaymentSuccess() {
  const repo = useRepository();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const state = (location.state ?? {}) as PaymentState;
  const { lang, t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [bill, setBill] = useState<Bill | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  const billId = state.billId;

  const requestedMonth = searchParams.get('month');
  const monthParam = isMonthKey(requestedMonth) ? requestedMonth : '';
  /** No valid ?month= → the collection screen falls back to its own resolution. */
  const collectionBack = monthParam ? `/collection?month=${monthParam}` : '/collection';

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      if (!billId) {
        setLoading(false);
        return;
      }
      const [found, prop, roomList, tenantList] = await Promise.all([
        repo.getBill(billId),
        repo.getProperty(),
        repo.listRooms(),
        repo.listTenants(),
      ]);
      if (!alive) return;
      setBill(found);
      setProperty(prop);
      setRooms(roomList);
      setTenants(tenantList);
      setLoading(false);
    })().catch(() => {
      if (!alive) return;
      setLoadError(true);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [repo, billId, reloadKey]);

  if (!billId) {
    return <Navigate to={collectionBack} replace />;
  }

  if (loadError) {
    return (
      <div className="flex min-h-dvh flex-col bg-surface text-ink">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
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
      <div className="flex min-h-dvh flex-col bg-surface text-ink" aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading…')}>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-10" aria-hidden="true">
          <div className="skeleton mx-auto h-12 w-12 rounded-full" />
          <div className="skeleton mt-4 mx-auto h-6 w-56 max-w-full" />
          <div className="mt-6 rounded-card border border-border bg-surface-raised px-5 py-5">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-3 h-6 w-32" />
            <div className="mt-4 flex justify-between">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-3 w-16" />
            </div>
          </div>
          <div className="skeleton mx-auto mt-8 h-10 w-36 rounded-button" />
        </div>
      </div>
    );
  }

  if (!bill) {
    return <Navigate to={collectionBack} replace />;
  }

  const roomNumber = rooms.find((room) => room.id === bill.roomId)?.number ?? '';
  const tenantName = tenants.find((tenant) => tenant.id === bill.tenantId)?.name ?? '';
  const amount = state.amount ?? 0;
  const dueLeft = Math.max(0, bill.total - bill.paidAmount);
  const methodLabel = state.method
    ? lang === 'bn'
      ? `${state.method}ে`
      : METHOD_EN[state.method] ?? state.method
    : '';

  const methodDisplay = state.method
    ? METHOD_EN[state.method]
      ? t(state.method, METHOD_EN[state.method])
      : state.method
    : '';
  const paidDate = new Date().toISOString().slice(0, 10);
  const showReceipt = property.paymentReceiptEnabled;

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-ink">
      <main className="mx-auto flex w-full max-w-[28rem] flex-1 flex-col items-center justify-center px-5 py-12">
        <span className="no-print flex h-24 w-24 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5]">
          <svg
            className="text-[#047857]"
            width="52"
            height="52"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m4.5 12.5 5 5L20 6.5" />
          </svg>
        </span>

        <span className="no-print mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" aria-hidden="true" />
          {dueLeft <= 0
            ? t('লেজার হালনাগাদ · পরিশোধিত', 'Ledger updated · Paid')
            : t('লেজার হালনাগাদ · আংশিক', 'Ledger updated · Partial')}
        </span>

        <h1 className="no-print font-display mt-3 text-center text-2xl font-bold text-ink">
          {t('লেজারে আদায় লেখা হয়েছে', 'Collection recorded in the ledger')}
        </h1>
        <p className="no-print mt-1.5 text-sm text-ink-muted">
          {t(`রুম ${fmt.digits(roomNumber)}`, `Room ${fmt.digits(roomNumber)}`)} · {tenantName}
          {methodLabel ? ` · ${methodLabel}` : ''}
        </p>

        <p className="no-print font-display mt-5 text-4xl leading-none font-bold tracking-tight tabular-nums text-[#047857]">
          {fmt.taka(amount)}
        </p>
        <p className="no-print mt-2 text-center text-xs text-ink-faint">
          {fmt.month(bill.month)} ·{' '}
          {t(
            `${takaInWords(lang, amount)} টাকা মাত্র`,
            `In words: ${takaInWords(lang, amount)} Taka only`,
          )}
        </p>

        {showReceipt ? (
          <section
            className="mt-6 w-full rounded-card border-2 border-border-strong bg-surface-raised p-5"
            aria-label={t('পেমেন্ট রিসিট', 'Payment receipt')}
          >
            <div className="border-b border-border pb-3 text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-ink-muted uppercase">
                {t('পেমেন্ট রিসিট', 'Payment receipt')}
              </p>
              <p className="mt-1 text-base font-bold text-ink">{property.name}</p>
              {property.address ? (
                <p className="text-xs text-ink-muted">{property.address}</p>
              ) : null}
            </div>

            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-ink-muted">{t('রিসিট নং', 'Receipt ref')}</dt>
                <dd className="font-semibold text-ink">{bill.paperRef}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-ink-muted">{t('তারিখ', 'Date')}</dt>
                <dd className="font-medium text-ink">{fmt.date(paidDate)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-ink-muted">{t('রুম ও ভাড়াটে', 'Room & tenant')}</dt>
                <dd className="text-right font-medium text-ink">
                  {t(`রুম ${fmt.digits(roomNumber)}`, `Room ${fmt.digits(roomNumber)}`)} · {tenantName}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-ink-muted">{t('বিলের মাস', 'Bill month')}</dt>
                <dd className="font-medium text-ink">{fmt.month(bill.month)}</dd>
              </div>
              {methodDisplay ? (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-ink-muted">{t('মাধ্যম', 'Method')}</dt>
                  <dd className="font-medium text-ink">{methodDisplay}</dd>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between gap-2 border-t border-border pt-2">
                <dt className="font-semibold text-ink">{t('পরিশোধিত টাকা', 'Paid amount')}</dt>
                <dd className="text-base font-bold tabular-nums text-[#047857]">{fmt.taka(amount)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <dt className="text-ink-muted">{t('এই মাসের মোট', 'Total for month')}</dt>
                <dd className="font-medium tabular-nums text-ink">{fmt.taka(bill.total)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <dt className="text-ink-muted">{t('বাকি', 'Remaining')}</dt>
                <dd
                  className={`font-semibold tabular-nums ${
                    dueLeft > 0 ? 'text-[#C92A2A]' : 'text-[#047857]'
                  }`}
                >
                  {fmt.taka(dueLeft)}
                </dd>
              </div>
            </dl>
          </section>
        ) : (
          <div className="mt-6 w-full rounded-card border border-border bg-surface-raised px-4 py-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-muted">{t('এই মাসের মোট', 'Total for this month')}</span>
              <span className="font-semibold tabular-nums text-ink">{fmt.taka(bill.total)}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between text-sm">
              <span className="text-ink-muted">{t('এই আদায়', 'This collection')}</span>
              <span className="font-semibold tabular-nums text-[#047857]">{fmt.taka(bill.paidAmount)}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-border pt-2 text-sm">
              <span className="text-ink-muted">{t('বাকি', 'Remaining')}</span>
              <span
                className={`font-bold tabular-nums ${
                  dueLeft > 0 ? 'text-[#C92A2A]' : 'text-[#047857]'
                }`}
              >
                {fmt.taka(dueLeft)}
              </span>
            </div>
            <p className="mt-2 text-xs text-ink-faint">
              {t(
                'কাগজ আগেই প্রিন্ট হয়ে গেছে। নতুন রিসিট লাগবে না।',
                'The slip was already printed. No new receipt is needed.',
              )}
            </p>
          </div>
        )}

        <div className="no-print mt-5 w-full space-y-2.5">
          {showReceipt ? (
            <button
              type="button"
              onClick={() => window.print()}
              className={buttonClass({ variant: 'primary', fullWidth: true })}
            >
              <PrintIcon />
              {t('রিসিট প্রিন্ট করুন', 'Print receipt')}
            </button>
          ) : null}
          <Link
            to={`/collection?month=${monthParam || bill.month}`}
            className={buttonClass({
              variant: showReceipt ? 'secondary' : 'primary',
              fullWidth: true,
            })}
          >
            <BanknoteIcon />
            {t('আরেকটি আদায়', 'Collect another')}
          </Link>
          <Link
            to="/"
            className={buttonClass({ variant: 'secondary', fullWidth: true })}
          >
            <HomeIcon />
            {t('হোম', 'Home')}
          </Link>
        </div>
      </main>
    </div>
  );
}
