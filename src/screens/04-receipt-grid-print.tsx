import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { buttonClass } from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { asciiDigits } from '../lib/format';
import { adjustmentTypeLabel, extraChargeLabel } from '../lib/i18n/common';
import { pick, useI18n, type Lang } from '../lib/i18n';
import { resolveScreenMonth } from '../lib/screen-month';
import type { Bill, BillLine, Property, Room, Tenant } from '../lib/types';

/**
 * 04 — মাসিক কাগজ (A4 portrait, 2×3 = 6 slips). Monthly cycle step 3: printed
 * BEFORE collection (handoff §8/§11/§14). Each slip carries the unique
 * bill.paperRef, the property header, blank hand-collection signature fields
 * (আদায়কারী, right) and the `1.5px dashed #bbb` cut lines on print.
 * The grid stays 6 slots — never 8.
 *
 * The printed slip follows the selected language: the Bangla UI is unchanged,
 * and the English slip is the same document with English labels.
 */

/** Bangla 0–99 words — used for the receipt "টাকা অক্ষরে" line. */
const BN_TENS = [
  'শূন্য',
  'এক',
  'দুই',
  'তিন',
  'চার',
  'পাঁচ',
  'ছয়',
  'সাত',
  'আট',
  'নয়',
  'দশ',
  'এগারো',
  'বারো',
  'তেরো',
  'চোদ্দ',
  'পনেরো',
  'ষোল',
  'সতেরো',
  'আঠারো',
  'উনিশ',
  'বিশ',
  'একুশ',
  'বাইশ',
  'তেইশ',
  'চব্বিশ',
  'পঁচিশ',
  'ছাব্বিশ',
  'সাতাশ',
  'আটাশ',
  'ঊনত্রিশ',
  'ত্রিশ',
  'একত্রিশ',
  'বত্রিশ',
  'তেত্রিশ',
  'চৌত্রিশ',
  'পঁয়ত্রিশ',
  'ছত্রিশ',
  'সাঁইত্রিশ',
  'আটত্রিশ',
  'ঊনচল্লিশ',
  'চল্লিশ',
  'একচল্লিশ',
  'বিয়াল্লিশ',
  'তেতাল্লিশ',
  'চুয়াল্লিশ',
  'পঁয়তাল্লিশ',
  'ছেচল্লিশ',
  'সাতচল্লিশ',
  'আটচল্লিশ',
  'ঊনপঞ্চাশ',
  'পঞ্চাশ',
  'একান্ন',
  'বায়ান্ন',
  'তিপ্পান্ন',
  'চুয়ান্ন',
  'পঞ্চান্ন',
  'ছাপ্পান্ন',
  'সাতান্ন',
  'আটান্ন',
  'ঊনষাট',
  'ষাট',
  'একষট্টি',
  'বাষট্টি',
  'তেষট্টি',
  'চৌষট্টি',
  'পঁয়ষট্টি',
  'ছেষট্টি',
  'সাতষট্টি',
  'আটষট্টি',
  'ঊনসত্তর',
  'সত্তর',
  'একাত্তর',
  'বাহাত্তর',
  'তিয়াত্তর',
  'চুয়াত্তর',
  'পঁচাত্তর',
  'ছিয়াত্তর',
  'সাতাত্তর',
  'আটাত্তর',
  'ঊনআশি',
  'আশি',
  'একাশি',
  'বিরাশি',
  'তিরাশি',
  'চুরাশি',
  'পঁচাশি',
  'ছিয়াশি',
  'সাতাশি',
  'আটাশি',
  'ঊননব্বই',
  'নব্বই',
  'একানব্বই',
  'বিরানব্বই',
  'তিরানব্বই',
  'চুরানব্বই',
  'পঁচানব্বই',
  'ছিয়ানব্বই',
  'সাতানব্বই',
  'আটানব্বই',
  'নিরানব্বই',
] as const;

function underThousand(value: number): string {
  if (value < 100) return BN_TENS[value];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  return `${BN_TENS[hundreds]}শ${rest ? ` ${BN_TENS[rest]}` : ''}`;
}

/** 14948 → 'চোদ্দ হাজার নয়শ আটচল্লিশ' (receipts render '<words> টাকা মাত্র'). */
function takaInWordsBn(value: number): string {
  const amount = Math.round(Math.abs(value));
  if (amount === 0) return 'শূন্য';
  const crore = Math.floor(amount / 10000000);
  const lakh = Math.floor((amount % 10000000) / 100000);
  const thousand = Math.floor((amount % 100000) / 1000);
  const rest = amount % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${crore >= 100 ? underThousand(crore) : BN_TENS[crore]} কোটি`);
  if (lakh) parts.push(`${BN_TENS[lakh]} লক্ষ`);
  if (thousand) parts.push(`${BN_TENS[thousand]} হাজার`);
  if (rest) parts.push(underThousand(rest));
  return parts.join(' ');
}

/* ------------------------------------------------------------------ *
 * English number-to-words.
 *
 * Same Indian/Bangla scale the app groups numbers with (12,34,567), so
 * 1234567 reads 'Twelve Lakh Thirty-Four Thousand Five Hundred
 * Sixty-Seven' — not 'One Million …'. Compound tens are hyphenated
 * ('Thirty-Four'), there is no 'and' and no serial comma, which is the
 * plain form a Bangladeshi property owner reads on a printed receipt.
 * ------------------------------------------------------------------ */

/** English 1–19. */
const EN_ONES = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
] as const;

/** English round tens — 20, 30 … 90. */
const EN_TENS = [
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
] as const;

/** 0–19 → 'Zero' … 'Nineteen'. */
function enUnder20(value: number): string {
  return value === 0 ? 'Zero' : EN_ONES[value - 1];
}

/** 0–99 → 'Thirty-Four' (hyphenated, no 'and'). */
function enUnder100(value: number): string {
  if (value < 20) return enUnder20(value);
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  // EN_TENS[0] is 'Twenty', so tens value T lives at index T - 2.
  return ones ? `${EN_TENS[tens - 2]}-${EN_ONES[ones - 1]}` : EN_TENS[tens - 2];
}

/** 0–999 → 'Nine Hundred Forty-Eight'. */
function enUnder1000(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const parts: string[] = [];
  if (hundreds) parts.push(`${EN_ONES[hundreds - 1]} Hundred`);
  if (rest) parts.push(enUnder100(rest));
  return parts.join(' ');
}

/**
 * 14948 → 'Fourteen Thousand Nine Hundred Forty-Eight'.
 * 1234567 → 'Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven'.
 * 0 → 'Zero'; a negative amount keeps its sign as 'Minus …'.
 */
function takaInWordsEn(value: number): string {
  const negative = value < 0;
  const amount = Math.round(Math.abs(value));
  if (amount === 0) return 'Zero';
  const crore = Math.floor(amount / 10000000);
  const lakh = Math.floor((amount % 10000000) / 100000);
  const thousand = Math.floor((amount % 100000) / 1000);
  const rest = amount % 1000;
  const parts: string[] = [];
  if (crore) parts.push(`${enUnder1000(crore)} Crore`);
  if (lakh) parts.push(`${enUnder1000(lakh)} Lakh`);
  if (thousand) parts.push(`${enUnder1000(thousand)} Thousand`);
  if (rest) parts.push(enUnder1000(rest));
  const words = parts.join(' ');
  return negative ? `Minus ${words}` : words;
}

/**
 * The amount in words, in the active language.
 *
 * Bangla → 'চোদ্দ হাজার নয়শ আটচল্লিশ' (receipts render '<words> টাকা মাত্র').
 * English → 'Fourteen Thousand Nine Hundred Forty-Eight'
 *          (receipts render 'In words: <words> Taka only').
 *
 * Used by 04, 20, 21 and 33 — all four must move together.
 */
export function takaInWords(lang: Lang, value: number): string {
  return lang === 'en' ? takaInWordsEn(value) : takaInWordsBn(value);
}

const sumKind = (bill: Bill, kind: BillLine['kind']): number =>
  bill.lines.filter((line) => line.kind === kind).reduce((sum, line) => sum + line.amount, 0);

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

function PrintIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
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

export interface SlipLine {
  label: string;
  amount: number;
  danger?: boolean;
}

/**
 * Merged slip lines: electricity + water are one 'বিদ্যুৎ ও পানি' row.
 *
 * The labels follow the active language. `line.detail` on an adjustment is the
 * adjustment TYPE name that screen 18 stored ('অতিরিক্ত ইউনিট' …) — it is
 * data, so it is translated for display only, through the one shared table in
 * src/lib/i18n/common.ts. The owner's own text is `adjustment.note`, never the
 * line detail, and an unknown detail passes through unchanged.
 */
export function slipLines(lang: Lang, bill: Bill): SlipLine[] {
  const rows: SlipLine[] = [
    { label: pick(lang, 'ভাড়া', 'Rent'), amount: sumKind(bill, 'rent') },
    {
      label: pick(lang, 'বিদ্যুৎ ও পানি', 'Electricity and water'),
      amount: bill.utilitiesTotal,
    },
    { label: pick(lang, 'ময়লা/ওয়েস্ট', 'Waste'), amount: sumKind(bill, 'waste') },
  ];
  for (const line of bill.lines.filter((item) => item.kind === 'extra')) {
    rows.push({
      label: extraChargeLabel(lang, line.label),
      amount: line.amount,
    });
  }
  for (const line of bill.lines.filter((item) => item.kind === 'adjustment')) {
    rows.push({
      label: line.detail
        ? `${pick(lang, 'সমন্বয়', 'Adjustment')} · ${adjustmentTypeLabel(lang, line.detail)}`
        : pick(lang, 'সমন্বয়', 'Adjustment'),
      amount: line.amount,
      danger: line.amount < 0,
    });
  }
  const prevDue = sumKind(bill, 'prev_due');
  rows.push({
    label: pick(lang, 'আগের বাকি', 'Previous due'),
    amount: prevDue,
    danger: prevDue > 0,
  });
  return rows;
}

export default function ReceiptGridPrint() {
  const repo = useRepository();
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

  const tenantName = useMemo(() => {
    const map = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));
    return (tenantId: string): string => map.get(tenantId) ?? '';
  }, [tenants]);

  const sortedBills = useMemo(() => {
    const numMap = new Map(rooms.map((r) => [r.id, r.number]));
    return [...bills].sort((a, b) =>
      asciiDigits(numMap.get(a.roomId) ?? '').localeCompare(
        asciiDigits(numMap.get(b.roomId) ?? ''),
        undefined,
        { numeric: true, sensitivity: 'base' },
      ),
    );
  }, [bills, rooms]);

  /** 6 slips per A4 page; vacant room 106 is never billed — its slot stays blank. */
  const pages = useMemo<Array<Array<Bill | null>>>(() => {
    const result: Array<Array<Bill | null>> = [];
    if (sortedBills.length === 0) return result;
    for (let index = 0; index < sortedBills.length; index += 6) {
      const slice: Array<Bill | null> = sortedBills.slice(index, index + 6);
      while (slice.length < 6) slice.push(null);
      result.push(slice);
    }
    return result;
  }, [sortedBills]);

  if (loadError) {
    return (
      <div className="min-h-dvh bg-surface text-ink">
        <div className="mx-auto max-w-3xl px-5 py-10">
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
        <div className="mx-auto max-w-3xl px-5 py-10" aria-hidden="true">
          <div className="skeleton h-7 w-56 max-w-full" />
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div
                key={index}
                className="rounded-card border border-border bg-surface-raised px-5 py-6"
              >
                <div className="skeleton h-2 w-24" />
                <div className="skeleton mt-2 h-5 w-36 max-w-full" />
                <div className="skeleton mt-2 h-3 w-44 max-w-full" />
                {[0, 1, 2].map((row) => (
                  <div key={row} className="mt-4 flex items-center justify-between gap-3">
                    <div className="skeleton h-3 w-20" />
                    <div className="skeleton h-3 w-14" />
                  </div>
                ))}
                <div className="skeleton mt-5 h-px w-full" />
                <div className="skeleton mt-3 h-4 w-28" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Actual non-blank slips — the padded slot for vacant 106 must not count.
  const slipCount = sortedBills.length;

  return (
    <div className="print-04 min-h-dvh bg-surface text-ink">
      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#18264E] px-5 py-3 text-[#F8FBE2] shadow-sm">
        <div className="mx-auto flex max-w-[48rem] items-center justify-between gap-3">
          <Link
            to={`/bills/preview?month=${month}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-white/15 bg-white/10 px-3 py-2 text-sm font-semibold text-[#F8FBE2] transition-colors hover:bg-white/20"
          >
            <BackIcon />
            {t('পেছনে', 'Back')}
          </Link>
          <div className="min-w-0 text-center">
            <h1 className="font-display truncate text-base font-bold text-[#F8FBE2]">
              {t('মাসিক কাগজ', 'Monthly slips')} — {fmt.month(month)}
              {slipCount > 0
                ? ` · ${t(`${fmt.digits(slipCount)}টি / A4`, `${fmt.digits(slipCount)} slips / A4`)}`
                : ''}
            </h1>
            <p className="text-xs text-[#C7CE5B]">
              {t('এখন ভাড়াটেদের হাতে দিন · Margin: None', 'Hand them to the tenants now · Margin: None')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className={buttonClass({
              variant: 'primary',
              className: 'shrink-0 border-[#C7CE5B] bg-[#C7CE5B] px-4 py-2 text-sm text-[#18264E] hover:border-[#D7DD7E] hover:bg-[#D7DD7E]',
            })}
          >
            <PrintIcon />
            {t('প্রিন্ট', 'Print')}
          </button>
        </div>
      </header>

      <div className="print-stage overflow-x-auto px-5 py-8">
        {pages.length === 0 ? (
          <div className="mx-auto w-full max-w-[48rem] rounded-card border border-dashed border-border bg-surface-raised px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">
              {t('এই মাসে কোনো কাগজ নেই।', 'No slips for this month.')}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {t(
                'বিল প্রিভিউ থেকে কাগজ তৈরি হলে এখানে প্রিন্ট করা যাবে।',
                'Once the slips are created from the bill preview, you can print them here.',
              )}
            </p>
            <Link
              to={`/bills/preview?month=${month}`}
              className="mt-5 inline-flex items-center justify-center rounded-button border border-secondary bg-surface-raised px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover"
            >
              {t('বিল প্রিভিউতে যান', 'Go to bill preview')}
            </Link>
          </div>
        ) : (
          <div className="mx-auto w-max min-w-[210mm]">
            {pages.map((page, pageIndex) => (
              <div
                key={`page-${pageIndex}`}
                className="print-sheet flex w-[210mm] min-h-[297mm] flex-col rounded-sm border border-border bg-surface-raised shadow-(--shadow-overlay)"
              >
              <div className="receipt-grid grid flex-1 grid-cols-2 grid-rows-3">
                {page.map((bill, slotIndex) =>
                  bill ? (
                    <article
                      key={bill.id}
                      className="receipt flex h-full min-h-0 flex-col border border-dashed border-border px-5 pt-3.5 pb-5"
                      aria-label={t(
                        `কাগজ ${bill.paperRef} — রুম ${roomNumber(bill.roomId)}`,
                        `Slip ${bill.paperRef} — Room ${roomNumber(bill.roomId)}`,
                      )}
                    >
                      <p className="text-center text-[11px] font-semibold tracking-[0.2em] text-ink-muted uppercase">
                        {t('মানি রিসিট', 'Money receipt')}
                      </p>
                      <div className="mt-1 text-center">
                        <p className="text-[13px] leading-tight font-bold text-ink">
                          {property.name}
                        </p>
                        <p className="text-[10px] leading-tight text-ink-muted">{property.address}</p>
                        <p className="text-[10px] leading-tight text-ink-muted">
                          {t('মোবাইল:', 'Mobile:')} {fmt.phone(property.ownerPhone)}
                        </p>
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between text-[11.5px]">
                        <span className="font-mono font-bold text-[#2A468E]">
                          {t(`রিসিট নং ${bill.paperRef}`, `Receipt no. ${bill.paperRef}`)}
                        </span>
                        <span className="text-ink-muted">
                          {t('তারিখ:', 'Date:')} {printedOn}
                        </span>
                      </div>
                      <p className="mt-2 text-[14px] leading-snug font-semibold text-ink">
                        {t(
                          `রুম ${fmt.digits(roomNumber(bill.roomId))}`,
                          `Room ${fmt.digits(roomNumber(bill.roomId))}`,
                        )}{' '}
                        · {tenantName(bill.tenantId)}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {t('বিলের মাস:', 'Bill month:')} {fmt.month(month)}
                      </p>

                      <div className="mt-1.5 border-t border-border-strong">
                        {slipLines(lang, bill).map((row, rowIndex) => (
                          <div
                            key={`${bill.id}-${row.label}-${rowIndex}`}
                            className={`flex items-baseline justify-between py-[3px] text-[11.5px] ${
                              rowIndex === 0 ? 'text-ink' : 'border-t border-border'
                            }`}
                          >
                            <span>{row.label}</span>
                            <span
                              className={`text-[12px] ${row.danger ? 'text-danger' : 'text-ink'}`}
                            >
                              {fmt.taka(row.amount)}
                            </span>
                          </div>
                        ))}
                        <div className="mt-1 flex items-baseline justify-between border-t-2 border-border-strong pt-1.5 text-[12.5px] font-bold text-ink">
                          <span>{t('মোট', 'Total')}</span>
                          <span className="text-[14.5px]">{fmt.taka(bill.total)}</span>
                        </div>
                      </div>

                      <p className="mt-1.5 text-[10.5px] leading-relaxed text-ink-muted">
                        {t(
                          `টাকা অক্ষরে: ${takaInWords(lang, bill.total)} টাকা মাত্র`,
                          `In words: ${takaInWords(lang, bill.total)} Taka only`,
                        )}
                      </p>

                      <div className="mt-auto flex min-h-[24px] items-end justify-end pt-3 text-[11px] text-ink-muted">
                        <p className="w-40 border-t border-border-strong pt-1 text-right">
                          {t('আদায়কারীর স্বাক্ষর', 'Collector’s signature')}
                        </p>
                      </div>
                    </article>
                  ) : (
                    <article
                      key={`blank-${pageIndex}-${slotIndex}`}
                      className="receipt border border-dashed border-border"
                      aria-hidden="true"
                    />
                  ),
                )}
              </div>
            </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
