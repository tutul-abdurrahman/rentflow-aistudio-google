import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useRepository } from '../app/repository'
import { buttonClass } from '../components/Button'
import ErrorState, { loadErrorCopy } from '../components/ErrorState'
import MonthSelect from '../components/MonthSelect'
import Sheet from '../components/Sheet'
import StatusChip from '../components/StatusChip'
import { asciiDigits } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { resolveScreenMonth } from '../lib/screen-month'
import { currentMonth } from '../lib/view'
import type { MonthlyLedgerRow, Property, Room } from '../lib/types'

/**
 * Screen 22 — মাসিক সারাংশ / লেজার (design-output/screens/22-*.html).
 *
 * One row per room from getMonthlyLedger(month), where month is resolved as
 * ?month= → latest billed → active (the same contract as every bill-side
 * screen); the picker writes the chosen month back into the query string so a
 * refresh or a print keeps the cycle. Sticky first column on screen;
 * A4-landscape print via src/theme/print-summary.css. The ইউনিট column of the
 * canvas is omitted: MonthlyLedgerRow carries the ৳ utilities total, not raw
 * units, and inventing a unit figure would be a fake number.
 */

const TH_CLASS =
  'border-b-2 border-border-strong bg-surface-soft px-3 py-2.5 text-xs font-semibold whitespace-nowrap'
const TD_CLASS =
  'border-b border-border px-3 py-2.5 text-right tabular-nums whitespace-nowrap'

/**
 * Every bill status the chip can show. `BillStatus` (src/lib/types.ts) is
 * 'due' | 'partial' | 'paid'; 'overdue' is the app's fourth state (a bill
 * that carries a previous due), so the map covers all four and no row can
 * ever render without a variant.
 */
const STATUS_VARIANT = {
  paid: 'paid',
  partial: 'partial',
  due: 'due',
  overdue: 'overdue',
} as const

function HomeFilterIcon() {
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
      <path d="M3 9 12 3l9 6v12a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9z" />
    </svg>
  )
}

function PrinterIcon() {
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
      <path d="M6 9V3h12v6" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" rx="1" />
    </svg>
  )
}

function DownloadIcon() {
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
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </svg>
  )
}

function csvEscape(value: string | number): string {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export default function MonthlySummaryLedger() {
  const repo = useRepository()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, fmt } = useI18n()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [month, setMonth] = useState('')
  /** every month that has data — the dropdown offers these plus the current one */
  const [dataMonths, setDataMonths] = useState<string[]>([])
  const [property, setProperty] = useState<Property | null>(null)
  const [rooms, setRooms] = useState<Room[]>([])
  const [rows, setRows] = useState<MonthlyLedgerRow[]>([])
  const [roomFilter, setRoomFilter] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)

  // Scopes print-summary.css to this screen only (see the file header).
  useEffect(() => {
    document.body.classList.add('print-summary')
    return () => document.body.classList.remove('print-summary')
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError(false)
    ;(async () => {
      const resolvedMonth = await resolveScreenMonth(
        repo,
        searchParams.get('month'),
      )
      const [ledgerRows, roomRows, propertyRow, dataMonthList] = await Promise.all([
        repo.getMonthlyLedger(resolvedMonth),
        repo.listRooms(),
        repo.getProperty(),
        repo.listDataMonths(),
      ])
      if (!alive) return
      setMonth(resolvedMonth)
      setDataMonths(dataMonthList)
      setRows(ledgerRows)
      setRooms(roomRows)
      setProperty(propertyRow)
      setLoading(false)
    })().catch(() => {
      if (!alive) return
      setLoadError(true)
      setLoading(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, reloadKey])

  /**
   * The dropdown offers the months that actually hold data plus the current
   * month — a month with no data yet is legitimate (it may be prepared), but
   * a blind trailing-12 window only offered months with nothing in them.
   */
  const monthOptions = useMemo(
    () =>
      [...new Set([...dataMonths, currentMonth()])].sort((a, b) =>
        b.localeCompare(a),
      ),
    [dataMonths],
  )

  const pickMonth = (next: string) => {
    if (!next || next === month) return
    setSearchParams({ month: next }, { replace: true })
    setMonth(next)
    setLoading(true)
    setLoadError(false)
    repo
      .getMonthlyLedger(next)
      .then((ledgerRows) => {
        setRows(ledgerRows)
        setLoading(false)
      })
      .catch(() => {
        setLoadError(true)
        setLoading(false)
      })
  }

  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) =>
        asciiDigits(a.roomNumber).localeCompare(asciiDigits(b.roomNumber), undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      ),
    [rows],
  )

  const roomOptions = useMemo(
    () => [...new Set(sortedRows.map((row) => row.roomNumber))],
    [sortedRows],
  )

  const visibleRows = useMemo(
    () =>
      roomFilter
        ? sortedRows.filter((row) => row.roomNumber === roomFilter)
        : sortedRows,
    [sortedRows, roomFilter],
  )

  const totals = useMemo(
    () =>
      visibleRows.reduce(
        (acc, row) => ({
          rent: acc.rent + row.rent,
          utilities: acc.utilities + row.utilitiesTotal,
          waste: acc.waste + row.wasteFee,
          adjustments: acc.adjustments + row.adjustments,
          prevDue: acc.prevDue + row.prevDue,
          total: acc.total + row.total,
          paid: acc.paid + row.paid,
        }),
        {
          rent: 0,
          utilities: 0,
          waste: 0,
          adjustments: 0,
          prevDue: 0,
          total: 0,
          paid: 0,
        },
      ),
    [visibleRows],
  )

  const dueTotal = totals.total - totals.paid
  const vacantRooms = rooms.filter((room) => room.status === 'vacant')
  const occupiedCount = rooms.length - vacantRooms.length

  /** 7.5 → '৳৭.৫' (the number formatter rounds, so rates need their own) */
  const rate = (value: number): string => `৳${fmt.digits(String(value))}`

  const exportCsv = () => {
    const header = [
      t('রুম', 'Room'),
      t('রেন্টি', 'Tenant'),
      t('রিসিট নং', 'Paper Ref'),
      t('ভাড়া', 'Rent'),
      t('বিদ্যুৎ ও পানি', 'Utilities'),
      t('ওয়েস্ট', 'Waste'),
      t('সমন্বয়', 'Adjustments'),
      t('আগের বাকি', 'Previous Due'),
      t('মোট', 'Total'),
      t('পরিশোধিত', 'Paid'),
      t('অবস্থা', 'Status'),
    ]
    const lines = [
      header.map(csvEscape).join(','),
      ...visibleRows.map((row) =>
        [
          row.roomNumber,
          row.tenantName,
          row.paperRef,
          row.rent,
          row.utilitiesTotal,
          row.wasteFee,
          row.adjustments,
          row.prevDue,
          row.total,
          row.paid,
          row.status,
        ]
          .map(csvEscape)
          .join(','),
      ),
    ]
    const csv = `\uFEFF${lines.join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `rentflow-ledger-${month || 'export'}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loadError) {
    return (
      <>
        <header className="no-print pt-5 lg:pt-8">
          <h1 className="text-xl font-bold text-ink">
            {t('মাসিক সারাংশ', 'Monthly summary')}
          </h1>
        </header>
        <div className="mt-4">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      </>
    )
  }

  return (
    <>
      <header className="no-print pt-5 lg:flex lg:items-start lg:justify-between lg:pt-8">
        <div>
          <h1 className="text-xl font-bold text-ink">{t('মাসিক সারাংশ', 'Monthly summary')}</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            {property?.name ?? ''}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-0 lg:shrink-0">
          {month ? (
            <MonthSelect
              value={month}
              months={monthOptions}
              onChange={pickMonth}
              align="right"
            />
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface-raised px-3.5 py-2 text-sm font-semibold text-ink">
              —
            </span>
          )}

          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface-raised px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-soft"
            aria-label={t('রুম ফিল্টার', 'Room filter')}
          >
            <HomeFilterIcon />
            {roomFilter
              ? `${t('রুম', 'Room')} ${fmt.digits(roomFilter)}`
              : t('সব রুম', 'All rooms')}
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
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={loading || visibleRows.length === 0}
            className={buttonClass({
              variant: 'secondary',
              className: 'px-3.5 py-2.5 text-sm',
            })}
          >
            <DownloadIcon />
            {t('CSV ডাউনলোড', 'Export CSV')}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className={buttonClass({
              variant: 'primary',
              className: 'px-4 py-2.5 text-sm',
            })}
          >
            <PrinterIcon />
            {t('প্রিন্ট', 'Print')}
          </button>
        </div>
      </header>

      {/* print-only title */}
      <div className="print-only">
        <p className="text-lg font-bold text-ink">
          {`${t('মাসিক সারাংশ লেজার', 'Monthly summary ledger')} — ${month ? fmt.month(month) : ''}`}
        </p>
        <p className="text-sm text-ink-muted">
          {property
            ? `${property.name} · ${property.address} · ${fmt.digits(property.ownerPhone)}`
            : ''}
        </p>
        <p className="mt-1 text-xs text-ink-faint">
          {t(
            'প্রিন্টে স্বাক্ষরের জায়গা হাতে পূরণ করা হবে।',
            'The signature space on the print will be filled in by hand.',
          )}
        </p>
      </div>

      {/* summary chips */}
      <section
        className="no-print mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
        aria-label={
          month
            ? `${fmt.month(month)} ${t('লেজারের সারসংক্ষেপ', 'ledger summary')}`
            : t('লেজারের সারসংক্ষেপ', 'ledger summary')
        }
      >
        <div
          className="h-1 w-full bg-gradient-to-r from-[#2A468E] to-[#4B9CC2]"
          aria-hidden="true"
        />
        <div className="grid grid-cols-3 divide-x divide-border">
          <div className="px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{t('মোট বিল', 'Total billed')}</p>
            <p className="font-display mt-1 text-lg font-bold leading-none tabular-nums text-ink sm:text-xl">
              {loading ? '—' : fmt.taka(totals.total)}
            </p>
          </div>
          <div className="bg-[#ECFDF5]/40 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">{t('আদায়', 'Collected')}</p>
            <p className="font-display mt-1 text-lg font-bold leading-none tabular-nums text-[#047857] sm:text-xl">
              {loading ? '—' : fmt.taka(totals.paid)}
            </p>
          </div>
          <div className="bg-[#FEF2F2]/40 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C92A2A]">{t('নিট বাকি', 'Net due')}</p>
            <p
              className={`font-display mt-1 text-lg font-bold leading-none tabular-nums sm:text-xl ${
                dueTotal > 0 ? 'text-[#C92A2A]' : 'text-[#047857]'
              }`}
            >
              {loading ? '—' : fmt.taka(dueTotal)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-[#EDF7FC]/60 px-4 py-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#2A468E]"
              aria-hidden="true"
            />
            {`${fmt.digits(occupiedCount)}${t('টি সক্রিয় রুম', ' active rooms')}`}
            {vacantRooms.length > 0
              ? ` · ${vacantRooms.map((room) => fmt.digits(room.number)).join(', ')} ${t('খালি', 'vacant')}`
              : ''}
          </span>
          <span>
            {`${t('বর্তমান রেট', 'Current rate')}: ${t('বিদ্যুৎ', 'Electricity')} ${rate(property?.electricityRate ?? 0)}/${t('ইউনিট', 'unit')} · ${t('ওয়েস্ট', 'Waste')} ${rate(property?.wasteFee ?? 0)}/${t('রুম', 'room')}`}
          </span>
        </div>
      </section>

      {/* ledger table */}
      <section
        className="ledger-card mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
        aria-label={t('মাসিক লেজার — রুম অনুযায়ী', 'Monthly ledger — by room')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-ink">{t('মাসিক লেজার', 'Monthly ledger')}</h2>
          <span className="text-xs font-medium text-ink-faint">
            {`${month ? fmt.month(month) : ''} · ${fmt.digits(visibleRows.length)}${t('টি এন্ট্রি', ' entries')}`}
          </span>
        </div>

        <p className="no-print flex items-center gap-1.5 px-4 pt-2.5 text-xs text-ink-faint xl:hidden">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12h16M14 6l6 6-6 6" />
          </svg>
          {t('ডানে স্ক্রল করুন — সব কলাম দেখতে', 'Scroll right to see all columns')}
        </p>

        <div className="ledger-scroll overflow-x-auto">
          <table className="ledger-table w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className={`${TH_CLASS} sticky left-0 z-10 text-ink`}>
                  {t('রুম · রেন্টি', 'Room · Tenant')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>
                  {t('বিদ্যুৎ ও পানি', 'Electricity & water')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>
                  {t('ওয়েস্ট', 'Waste')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>
                  {t('ভাড়া', 'Rent')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>
                  {t('সমন্বয়', 'Adjustment')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>
                  {t('আগের বাকি', 'Previous due')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink`}>{t('মোট', 'Total')}</th>
                <th className={`${TH_CLASS} text-right text-ink`}>
                  {t('পরিশোধিত', 'Paid')}
                </th>
                <th className={`${TH_CLASS} text-right text-ink-muted`}>{t('অবস্থা', 'Status')}</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {loading ? (
                <>
                  {[0, 1, 2, 3, 4].map((index) => (
                    <tr key={index} aria-hidden="true">
                      <td
                        className="sticky left-0 z-10 border-b border-border bg-surface-raised px-3 py-2.5"
                        colSpan={1}
                      >
                        <div className="skeleton h-4 w-12" />
                      </td>
                      <td className={TD_CLASS} colSpan={9}>
                        <div className="flex gap-4">
                          <div className="skeleton h-4 flex-1 max-w-40" />
                          <div className="skeleton h-4 w-20" />
                          <div className="skeleton h-4 w-16" />
                          <div className="skeleton h-4 w-16" />
                          <div className="skeleton h-4 w-14" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td
                    className="border-b border-border px-3 py-2.5 text-center text-ink-faint"
                    colSpan={9}
                  >
                    {t('এই মাসে কোনো বিল নেই।', 'No bills this month.')}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.paperRef || row.roomNumber}
                    className="transition-colors hover:bg-[#ECF6FB]/40"
                  >
                    <td className="sticky left-0 z-10 border-b border-border bg-surface-raised px-3 py-2.5 whitespace-nowrap">
                      <span className="block text-sm font-bold tabular-nums text-[#2A468E]">
                        {fmt.digits(row.roomNumber)}
                      </span>
                      <span className="block max-w-28 truncate text-xs text-ink-muted">
                        {row.tenantName}
                      </span>
                      <span className="block text-[10px] text-ink-faint">
                        {row.paperRef}
                      </span>
                    </td>
                    <td className={`${TD_CLASS} text-ink`}>
                      {fmt.taka(row.utilitiesTotal)}
                    </td>
                    <td className={`${TD_CLASS} text-ink-muted`}>
                      {rate(row.wasteFee)}
                    </td>
                    <td className={`${TD_CLASS} text-ink`}>
                      {fmt.taka(row.rent)}
                    </td>
                    <td
                      className={`${TD_CLASS} ${row.adjustments === 0 ? 'text-ink-faint' : 'text-ink'}`}
                    >
                      {fmt.taka(row.adjustments)}
                    </td>
                    <td
                      className={`${TD_CLASS} ${row.prevDue > 0 ? 'font-semibold text-[#C92A2A]' : row.prevDue < 0 ? 'font-semibold text-[#047857]' : 'text-ink-muted'}`}
                    >
                      {fmt.taka(row.prevDue)}
                    </td>
                    <td className={`${TD_CLASS} font-bold text-ink`}>
                      {fmt.taka(row.total)}
                    </td>
                    <td
                      className={`${TD_CLASS} font-semibold ${
                        row.paid >= row.total ? 'text-[#047857]' : 'text-ink'
                      }`}
                    >
                      {fmt.taka(row.paid)}
                    </td>
                    <td className={`${TD_CLASS} text-right`}>
                      <StatusChip variant={STATUS_VARIANT[row.status]} />
                    </td>
                  </tr>
                ))
              )}

              {!loading && visibleRows.length > 0 ? (
                <tr className="bg-surface-soft">
                  <td className="sticky left-0 z-10 border-t-2 border-border-strong bg-surface-soft px-3 py-3 text-sm font-bold whitespace-nowrap text-ink">
                    {t('মোট', 'Total')}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink">
                    {fmt.taka(totals.utilities)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink">
                    {fmt.taka(totals.waste)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink">
                    {fmt.taka(totals.rent)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink-faint">
                    {fmt.taka(totals.adjustments)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-sm font-bold whitespace-nowrap text-ink">
                    {fmt.taka(totals.prevDue)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-base font-bold whitespace-nowrap text-ink">
                    {fmt.taka(totals.total)}
                  </td>
                  <td className="border-t-2 border-border-strong px-3 py-3 text-right text-base font-bold tabular-nums whitespace-nowrap text-[#047857]">
                    {fmt.taka(totals.paid)}
                  </td>
                  <td
                    className={`border-t-2 border-border-strong px-3 py-3 text-sm font-bold tabular-nums whitespace-nowrap ${
                      dueTotal > 0 ? 'text-[#C92A2A]' : 'text-[#047857]'
                    }`}
                  >
                    {`${t('নিট বাকি', 'Net due')} ${fmt.taka(dueTotal)}`}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="no-print flex items-center justify-between gap-3 border-t border-border bg-surface-soft px-4 py-2.5 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <svg
              width="14"
              height="14"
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
            {t(
              'প্রিন্ট ডায়ালগে Margin: None রাখুন — কাগজের জন্য A4 ল্যান্ডস্কেপ সেট করা আছে।',
              'In the print dialog set Margins to None — A4 landscape is configured for the paper.',
            )}
          </span>
        </div>
      </section>

      {/* room filter sheet */}
      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        ariaLabel={t('রুম ফিল্টার', 'Room filter')}
      >
        <div className="mt-4 space-y-1">
          <button
            type="button"
            onClick={() => {
              setRoomFilter(null)
              setFilterOpen(false)
            }}
            className={`flex w-full items-center rounded-md px-4 py-3 text-left text-sm ${
              roomFilter === null
                ? 'bg-primary-tint font-semibold text-primary'
                : 'text-ink-muted hover:bg-surface-soft'
            }`}
          >
            {t('সব রুম', 'All rooms')}
          </button>
          {roomOptions.map((roomNumber) => (
            <button
              key={roomNumber}
              type="button"
              onClick={() => {
                setRoomFilter(roomNumber)
                setFilterOpen(false)
              }}
              className={`flex w-full items-center rounded-md px-4 py-3 text-left text-sm ${
                roomFilter === roomNumber
                  ? 'bg-primary-tint font-semibold text-primary'
                  : 'text-ink-muted hover:bg-surface-soft'
              }`}
            >
            {`${t('রুম', 'Room')} ${fmt.digits(roomNumber)}`}
          </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
