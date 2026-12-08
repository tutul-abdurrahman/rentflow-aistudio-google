import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { buttonClass } from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { useI18n } from '../lib/i18n';
import { asciiDigits } from '../lib/format';
import { isMonthKey, resolveScreenMonth } from '../lib/screen-month';
import type { Bill, Property, Room, Tenant } from '../lib/types';
import { slipLines, takaInWords } from './04-receipt-grid-print';

/**
 * 21 — হারানো কাগজ. Reprint ONE tenant's monthly paper (a lost slip).
 * Entry from 17 via /bills/reprint/:tenantId. It is NOT payment proof:
 * no 'পরিশোধিত' stamp, no receipt-for-payment language (handoff §10/§11/§14).
 *
 * The reprinted slip follows the selected language, exactly like 04.
 */

function BackIcon() {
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
      <path d="m15 18-6-6 6-6" />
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

function ShareIcon() {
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
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
    </svg>
  );
}

export default function SingleReceipt() {
  const repo = useRepository();
  const { tenantId } = useParams<{ tenantId?: string }>();
  const [searchParams] = useSearchParams();
  const { lang, t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [month, setMonth] = useState('');
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const resolvedMonth = await resolveScreenMonth(repo, searchParams.get('month'));
      const [prop, roomList, tenantList, billList] = await Promise.all([
        repo.getProperty(),
        repo.listRooms(),
        repo.listTenants(),
        repo.listBills(resolvedMonth),
      ]);
      if (!alive) return;
      setMonth(resolvedMonth);
      setProperty(prop);
      setRooms(roomList);
      setTenants(tenantList);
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

  const printedOn = useMemo(() => {
    const date = new Date();
    const day = String(date.getDate()).padStart(2, '0');
    const monthPart = String(date.getMonth() + 1).padStart(2, '0');
    return `${fmt.digits(day)}/${fmt.digits(monthPart)}/${fmt.digits(date.getFullYear())}`;
  }, [fmt]);

  const roomNumber = useMemo(() => {
    const map = new Map(rooms.map((room) => [room.id, room.number]));
    return (roomId: string): string => map.get(roomId) ?? '';
  }, [rooms]);

  const bill = useMemo(
    () => (tenantId ? bills.find((item) => item.tenantId === tenantId) ?? null : null),
    [bills, tenantId],
  );

  const tenant = useMemo(() => {
    const map = new Map(tenants.map((item) => [item.id, item]));
    return bill ? map.get(bill.tenantId) ?? null : null;
  }, [tenants, bill]);
  const tenantName = tenant?.name ?? '';

  const shareOnWhatsApp = () => {
    if (!bill || !property) return;
    const roomNo = fmt.digits(roomNumber(bill.roomId));
    const linesText = slipLines(lang, bill)
      .map((row) => `• ${row.label}: ${fmt.taka(row.amount)}`)
      .join('\n');
    const text = [
      `${property.name}`,
      `${t('বিলের মাস:', 'Bill month:')} ${fmt.month(month)}`,
      `${t('রুম', 'Room')} ${roomNo} · ${tenantName}`,
      `${t('রিসিট নং:', 'Receipt no.:')} ${bill.paperRef}`,
      '',
      linesText,
      `${t('মোট:', 'Total:')} ${fmt.taka(bill.total)}`,
    ].join('\n');
    const digits = asciiDigits(tenant?.phone ?? '').replace(/\D/g, '');
    const waPhone =
      digits.startsWith('0') && digits.length === 11 ? `88${digits}` : digits;
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const requestedMonth = searchParams.get('month');
  const previewBackTo = month
    ? `/bills/preview?month=${month}`
    : isMonthKey(requestedMonth)
      ? `/bills/preview?month=${requestedMonth}`
      : '/bills/preview';

  if (!tenantId) {
    return <Navigate to={previewBackTo} replace />;
  }

  if (loadError) {
    return (
      <div className="min-h-dvh bg-surface text-ink">
        <div className="mx-auto max-w-md px-5 py-10">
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
      <div className="min-h-dvh bg-surface text-ink" aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading…')}>
        <div className="mx-auto max-w-md px-5 py-10" aria-hidden="true">
          <div className="skeleton h-2 w-48" />
          <div className="skeleton mt-2 h-7 w-64 max-w-full" />
          <div className="mt-4 rounded-md border border-border bg-surface-raised px-6 py-6">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-2 h-3 w-40" />
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="mt-4 flex items-center justify-between gap-3">
                <div className="skeleton h-3 w-28" />
                <div className="skeleton h-3 w-16" />
              </div>
            ))}
            <div className="skeleton mt-5 h-px w-full" />
            <div className="skeleton mt-4 h-5 w-36" />
          </div>
        </div>
      </div>
    );
  }

  const toolbarTitle = bill
    ? `${t('হারানো কাগজ', 'Lost slip')} — ${fmt.digits(roomNumber(bill.roomId))} · ${fmt.month(month)}`
    : `${t('হারানো কাগজ', 'Lost slip')} — ${fmt.month(month)}`;

  return (
    <div className="print-21 min-h-dvh bg-surface text-ink">
      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#18264E] px-5 py-3 text-[#F8FBE2] shadow-sm">
        <div className="mx-auto flex max-w-[48rem] items-center justify-between gap-3">
          <Link
            to={previewBackTo}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-white/15 bg-white/10 px-3 py-2 text-sm font-semibold text-[#F8FBE2] transition-colors hover:bg-white/20"
          >
            <BackIcon />
            {t('পেছনে', 'Back')}
          </Link>
          <div className="min-w-0 text-center">
            <h1 className="font-display truncate text-base font-bold text-[#F8FBE2]">{toolbarTitle}</h1>
            <p className="text-xs text-[#C7CE5B]">
              {t(
                'মাসিক কাগজ আবার প্রিন্ট করুন · Margin: None',
                'Reprint the monthly slip · Margin: None',
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={shareOnWhatsApp}
              disabled={!bill}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-[#F8FBE2] transition-colors hover:bg-white/20 disabled:opacity-50"
            >
              <ShareIcon />
              <span className="hidden sm:inline">{t('WhatsApp শেয়ার', 'Share on WhatsApp')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!bill}
              className={buttonClass({
                variant: 'primary',
                className: 'shrink-0 border-[#C7CE5B] bg-[#C7CE5B] px-4 py-2 text-sm text-[#18264E] hover:border-[#D7DD7E] hover:bg-[#D7DD7E] disabled:opacity-50',
              })}
            >
              <PrintIcon />
              {t('প্রিন্ট', 'Print')}
            </button>
          </div>
        </div>
      </header>

      <div className="print-stage overflow-x-auto px-5 py-8">
        {!bill ? (
          <div className="mx-auto w-full max-w-[48rem] rounded-card border border-dashed border-border bg-surface-raised px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">
              {t('এই ভাড়াটের কোনো কাগজ পাওয়া যায়নি।', 'No slip found for this tenant.')}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {t(
                `${fmt.month(month)} মাসে এই ভাড়াটের কাগজ তৈরি হয়নি।`,
                `No slip was created for this tenant in ${fmt.month(month)}.`,
              )}
            </p>
            <Link
              to={previewBackTo}
              className="mt-5 inline-flex items-center justify-center rounded-button border border-secondary bg-surface-raised px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover"
            >
              {t('বিল প্রিভিউতে যান', 'Go to bill preview')}
            </Link>
          </div>
        ) : (
          <div className="mx-auto w-max min-w-[210mm]">
            <div className="print-sheet flex w-[210mm] min-h-[297mm] flex-col rounded-sm border border-border bg-surface-raised shadow-(--shadow-overlay)">
              <div className="receipt-frame flex flex-1 flex-col rounded-sm border-[1.5px] border-border-strong px-14 py-12">
                <p className="text-center text-sm font-semibold tracking-[0.28em] text-ink-muted uppercase">
                  {t('মানি রিসিট', 'Money receipt')}
                </p>
                <div className="mt-5 text-center">
                  <p className="text-2xl leading-snug font-bold text-ink">{property.name}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-muted">{property.address}</p>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    {t('মোবাইল:', 'Mobile:')} {fmt.phone(property.ownerPhone)}
                  </p>
                </div>

                <div className="mt-8 flex items-baseline justify-between border-t border-border pt-4 text-base">
                  <span className="font-mono font-bold text-[#2A468E]">
                    {t(`রিসিট নং ${bill.paperRef}`, `Receipt no. ${bill.paperRef}`)}
                  </span>
                  <span className="text-ink-muted">
                    {t('তারিখ:', 'Date:')} {printedOn}
                  </span>
                </div>

                <p className="mt-8 text-xl font-semibold text-ink">
                  {t(`রুম ${fmt.digits(roomNumber(bill.roomId))}`, `Room ${fmt.digits(roomNumber(bill.roomId))}`)}{' '}
                  · {tenantName}
                </p>
                <p className="mt-1 text-base text-ink-muted">
                  {t('বিলের মাস:', 'Bill month:')} {fmt.month(month)}
                </p>

                <div className="mt-8 border-t-2 border-border-strong">
                  {slipLines(lang, bill).map((row, index) => (
                    <div
                      key={`${row.label}-${index}`}
                      className="flex items-baseline justify-between border-b border-border py-4 text-base"
                    >
                      <span className="text-ink">{row.label}</span>
                      <span
                        className={`text-lg font-semibold ${
                          row.danger ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        {fmt.taka(row.amount)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-baseline justify-between pt-5 text-xl font-bold text-ink">
                    <span>{t('মোট', 'Total')}</span>
                    <span className="text-2xl">{fmt.taka(bill.total)}</span>
                  </div>
                </div>

                <p className="mt-6 text-sm leading-relaxed text-ink-muted">
                  {t(
                    `টাকা অক্ষরে: ${takaInWords(lang, bill.total)} টাকা মাত্র`,
                    `In words: ${takaInWords(lang, bill.total)} Taka only`,
                  )}
                </p>

                <div className="mt-auto flex items-end justify-end pt-10 text-base">
                  <p className="w-64 border-t border-border-strong pt-2 text-right text-ink-muted">
                    {t('আদায়কারীর স্বাক্ষর', 'Collector’s signature')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
