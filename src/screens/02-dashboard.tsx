import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { addMonths } from '../lib/view'
import { useRepository } from '../app/repository'
import EmptyState from '../components/EmptyState'
import KpiCard, { type KpiTrend } from '../components/KpiCard'
import MonthSelect from '../components/MonthSelect'
import Sheet from '../components/Sheet'
import StatusChip from '../components/StatusChip'
import { cn } from '../lib/cn'
import { useI18n, type Formatter } from '../lib/i18n'
import { isMonthKey } from '../lib/screen-month'
import type {
  Bill,
  CashflowRow,
  DashboardSnapshot,
  LedgerEntry,
  Loan,
  MeterEntry,
  Property,
  Room,
} from '../lib/types'

/**
 * 02 — হোম / ড্যাশবোর্ড. Every number is recomputed from the repository:
 * the viewed month (?month= → latest billed → active) → getDashboard(month) +
 * getCashflow(...) + listBills/rooms/loans/ledger. No canvas figures are
 * hardcoded. Loading and first-month empty are real states (§13 debt 4), not
 * the annotated design previews.
 */

/* ---------- date / axis helpers ---------- */

function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(year, monthNumber - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function lastMonths(month: string, count: number): string[] {
  const months: string[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    months.push(shiftMonth(month, -index))
  }
  return months
}

function niceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const normalized = value / power
  const factor =
    normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 2.5
          ? 2.5
          : normalized <= 5
            ? 5
            : 10
  return factor * power
}

/** Chart axis tick: the month name only, in the active language. */
function shortMonth(month: string, fmt: Formatter): string {
  return fmt.month(month).split(' ')[0]
}

/* ---------- icons (inline stroke SVG, no emoji) ---------- */

function StrokeIcon({
  size = 20,
  children,
}: {
  size?: number
  children: ReactNode
}) {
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
      {children}
    </svg>
  )
}

const SunIcon = () => (
  <StrokeIcon size={26}>
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8" />
  </StrokeIcon>
)

const BellIcon = () => (
  <StrokeIcon size={22}>
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </StrokeIcon>
)

const GaugeIcon = () => (
  <StrokeIcon size={22}>
    <path d="M3.5 18a8.5 8.5 0 1 1 17 0" />
    <path d="m12 14 3-3" />
    <circle cx="12" cy="14" r="1.4" />
  </StrokeIcon>
)

const BillIcon = () => (
  <StrokeIcon size={22}>
    <path d="M6 2h12v20l-2-1.5L14 22l-2-1.5L10 22l-2-1.5L6 22V2z" />
    <path d="M9 7h6M9 11h6M9 15h4" />
  </StrokeIcon>
)

const PrinterIcon = () => (
  <StrokeIcon size={22}>
    <path d="M6 9V3h12v6" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" rx="1" />
  </StrokeIcon>
)

const WalletIcon = () => (
  <StrokeIcon size={22}>
    <path d="M20 7H5a2 2 0 0 1-2-2 2 2 0 0 1 2-2h13v4" />
    <path d="M3 5v14a2 2 0 0 0 2 2h15v-4" />
    <path d="M21 12h-4a2 2 0 0 0 0 4h4z" />
  </StrokeIcon>
)

const CashIcon = ({ size = 16 }: { size?: number }) => (
  <StrokeIcon size={size}>
    <path d="M2 7h20v10H2V7z" />
    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
    <path d="M6 10h.01M18 14h.01" />
  </StrokeIcon>
)

const BoltIcon = ({ size = 18 }: { size?: number }) => (
  <StrokeIcon size={size}>
    <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
  </StrokeIcon>
)

const CreditCardIcon = ({ size = 18 }: { size?: number }) => (
  <StrokeIcon size={size}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
  </StrokeIcon>
)

/* ---------- data shape ---------- */

interface DashboardData {
  /** cash month — the month the owner is standing in (collections + expenses of this month) */
  month: string
  /** bill cycle month = month − 1 (its bills/dues/meter the owner works with this month) */
  billMonth: string
  property: Property
  dashboard: DashboardSnapshot
  previous: DashboardSnapshot
  cashflow: CashflowRow[]
  bills: Bill[]
  rooms: Room[]
  loans: Loan[]
  ledger: LedgerEntry[]
  meter: MeterEntry | null
}

const CONTENT_CLASS =
  'mt-3 rounded-card border border-border bg-surface-raised p-4'
const ICON_BUTTON_CLASS =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-button border border-secondary bg-transparent px-3 py-2 text-sm font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active'

/**
 * Payment methods. `value` is what gets persisted in the ledger — it stays
 * Bangla in both languages (it is data, not copy). Only the label is
 * translated for display.
 */
const PAY_METHODS = [
  { value: 'নগদ', bn: 'নগদ', en: 'Cash' },
  { value: 'বিকাশ', bn: 'বিকাশ', en: 'bKash' },
] as const

/* ---------- header ---------- */

function DashboardHeader({
  property,
  month,
  billMonth,
  monthOptions,
  onPickMonth,
  onOpenNotifications,
}: {
  property: Property
  month: string
  /** the bill cycle month being worked on (month − 1) */
  billMonth: string
  /** selectable cash months (derived: previous month has bills) */
  monthOptions: string[]
  onPickMonth: (month: string) => void
  onOpenNotifications: () => void
}) {
  const { t, fmt } = useI18n()
  return (
    <header className="pt-5 lg:flex lg:items-center lg:justify-between lg:pt-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="shrink-0 text-primary">
            <SunIcon />
          </span>
          <div>
            <h1 className="text-lg font-bold leading-tight text-ink">
              {t('শুভ সকাল,', 'Good morning,')} {property.ownerName}
            </h1>
            <p className="text-sm text-ink-muted">{property.name}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2 lg:mt-0 lg:gap-3">
        <span className="text-xs text-ink-faint">
          {`${fmt.month(billMonth)}${t('-এর বিল', ' bills')} · ${fmt.month(month)}${t(
            '-এর আয়-ব্যয়',
            ' income and expenses',
          )}`}
        </span>
        <MonthSelect
          value={month}
          months={monthOptions}
          onChange={onPickMonth}
          align="right"
        />
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-soft"
          aria-label={t('নোটিফিকেশন', 'Notifications')}
        >
          <BellIcon />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger" />
        </button>
      </div>
    </header>
  )
}

/* ---------- cycle tile ---------- */

function CycleTile({
  to,
  done,
  step,
  title,
  caption,
  icon,
}: {
  to: string
  done: boolean
  step: string
  title: string
  caption: string
  icon: ReactNode
}) {
  return (
    <Link
      to={to}
      className="rounded-card border border-border bg-surface-raised p-4 transition-colors hover:bg-surface-soft"
    >
      <div className="flex items-start justify-between">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            done
              ? 'bg-primary-tint text-primary'
              : 'bg-surface-soft text-ink-muted'
          }`}
        >
          {step}
        </span>
        <span
          className={done ? 'shrink-0 text-primary' : 'shrink-0 text-ink-faint'}
        >
          {icon}
        </span>
      </div>
      <p className="mt-4 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{caption}</p>
    </Link>
  )
}

/* ---------- skeleton (real loading state) ---------- */

function DashboardSkeleton() {
  const { t } = useI18n()
  return (
    <div aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading…')}>
      <div className="pt-5 lg:pt-8" aria-hidden="true">
        <div className="skeleton h-5 w-40" />
        <div className="skeleton mt-2 h-3 w-28" />
      </div>
      <div
        className="mt-4 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className={CONTENT_CLASS}>
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-3 h-6 w-24" />
            <div className="skeleton mt-3 h-3 w-16" />
          </div>
        ))}
      </div>
      <div
        className="mt-3 divide-y divide-border rounded-card border border-border bg-surface-raised"
        aria-hidden="true"
      >
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="skeleton h-3 w-32" />
              <div className="skeleton h-3 w-24" />
            </div>
            <div className="skeleton h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- screen ---------- */

export default function Dashboard() {
  const navigate = useNavigate()
  const repo = useRepository()
  const { t, fmt } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  /**
   * anchor = the latest billed month (the picker window anchors here);
   * chosen = the month the owner picked to view, null → anchor.
   */
  const [months, setMonths] = useState<{
    anchor: string | null
    chosen: string | null
  }>({
    anchor: null,
    chosen: isMonthKey(searchParams.get('month'))
      ? searchParams.get('month')
      : null,
  })
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [payFor, setPayFor] = useState<{
    billId: string
    roomNumber: string
    tenantName: string
    due: number
  } | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<'নগদ' | 'বিকাশ'>('নগদ')
  const [payNote, setPayNote] = useState('')
  const [payError, setPayError] = useState<string | null>(null)
  const [payBusy, setPayBusy] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const now = new Date()
      const deviceMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      const anchor = months.anchor ?? deviceMonth
      const month = months.chosen ?? anchor
      if (!alive) return
      if (!months.anchor) setMonths((current) => ({ ...current, anchor }))
      /** bill cycle worked on during `month` = the previous month's papers. */
      const billMonth = shiftMonth(month, -1)
      const window = lastMonths(month, 6)
      const [
        property,
        dashboard,
        previous,
        cashflow,
        bills,
        rooms,
        loans,
        ledger,
        meter,
      ] = await Promise.all([
        repo.getProperty(),
        repo.getDashboard(billMonth),
        repo.getDashboard(shiftMonth(billMonth, -1)),
        repo.getCashflow(window),
        repo.listBills(billMonth),
        repo.listRooms(),
        repo.listLoans(),
        repo.listLedger(),
        repo.getMeterEntry(billMonth),
      ])
      if (!alive) return
      setData({
        month,
        billMonth,
        property,
        dashboard,
        previous,
        cashflow,
        bills,
        rooms,
        loans,
        ledger,
        meter,
      })
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [repo, months, reloadKey])

  const pickMonth = (month: string) => {
    if (!data || month === data.month) return
    setSearchParams({ month }, { replace: true })
    setMonths((current) => ({ ...current, chosen: month }))
    setData(null)
    setLoading(true)
  }

  if (loading || !data) {
    return <DashboardSkeleton />
  }

  const {
    month,
    billMonth,
    property,
    dashboard,
    previous,
    cashflow,
    bills,
    rooms,
    loans,
    ledger,
    meter,
  } = data

  /** Dropdown = cash months whose previous month has papers (bill generated).
   * Current device month qualifies only when its bill-month has bills —
   * “bill generate korle then ei mas asbe”. */
  const nowNow = new Date()
  const deviceNow = `${nowNow.getFullYear()}-${String(nowNow.getMonth() + 1).padStart(2, '0')}`
  const billedHere = new Set(
    cashflow.filter((row) => row.billed > 0).map((row) => row.month),
  )
  const monthOptions = [
    ...new Set([
      month,
      ...[...billedHere]
        .map((m) => addMonths(m, 1))
        .filter((m) => m <= deviceNow),
    ]),
  ]
    .filter((m) => billedHere.has(shiftMonth(m, -1)) || m === month)
    .sort((a, b) => b.localeCompare(a))

  if (bills.length === 0) {
    // বিল-সাইকেল মাসের কোনো কাগজ নেই — শুধু এই ক্যাশ মাসের আয়-ব্যয় দেখাই।
    const cash = cashflow.find((row) => row.month === month)
    return (
      <>
        <DashboardHeader
          property={property}
          month={month}
          billMonth={billMonth}
          monthOptions={monthOptions}
          onPickMonth={pickMonth}
          onOpenNotifications={() => setNotifyOpen(true)}
        />
        <EmptyState
          className="mt-4"
          title={`${fmt.month(billMonth)}${t(
            '-এর বিল এখনো হয়নি',
            ' bills have not been made yet',
          )}`}
          caption={t(
            'মিটার রিডিং দিয়ে বিল বানালে সেই হিসাব এখানে আসবে।',
            'When you build bills from the meter readings, the figures will appear here.',
          )}
          actionLabel={t('বিল তৈরি করুন', 'Create bill')}
          onAction={() => navigate('/bills/meters')}
        />
        {cash && (cash.income > 0 || cash.expenses > 0) ? (
          <section
            className="mt-3 rounded-card border border-border bg-surface-raised p-4"
            aria-label={t('এই মাসের আয়-ব্যয়', 'This month’s income and expenses')}
          >
            <h2 className="text-base font-semibold text-ink">
              {`${fmt.month(month)}${t('-এর আয়-ব্যয়', ' income and expenses')}`}
            </h2>
            <div className="mt-3 grid grid-cols-3 divide-x divide-border text-center">
              <div>
                <p className="text-xs text-ink-faint">{t('আয়', 'Income')}</p>
                <p className="mt-1 text-lg font-bold text-success">
                  {fmt.taka(cash.income)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-faint">{t('ব্যয়', 'Expense')}</p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {fmt.taka(cash.expenses)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-faint">{t('নিট', 'Net')}</p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {cash.net < 0 ? '−' : '+'}
                  {fmt.taka(Math.abs(cash.net))}
                </p>
              </div>
            </div>
          </section>
        ) : null}
      </>
    )
  }
  /** Below this base a Δ% is noise; show taka instead. */
  const MIN_TREND_BASE = 1000
  let dueTrend: KpiTrend
  if (previous.dueTotal <= 0) {
    dueTrend = { text: t('গত মাসে বকেয়া ছিল না', 'No due last month'), tone: 'muted' }
  } else if (previous.dueTotal < MIN_TREND_BASE) {
    const delta = dashboard.dueTotal - previous.dueTotal
    dueTrend = {
      text: `${t('গত মাসের চেয়ে', 'Compared to last month')} ${
        delta >= 0 ? '+' : '−'
      }${fmt.taka(Math.abs(delta))}`,
      tone: delta >= 0 ? 'warning' : 'success',
    }
  } else {
    const change = Math.round(
      ((dashboard.dueTotal - previous.dueTotal) / previous.dueTotal) * 100,
    )
    const up = change >= 0
    dueTrend = {
      text: `${t('গত মাসের চেয়ে', 'Compared to last month')} ${
        up ? '+' : '−'
      }${fmt.number(Math.abs(change))}%`,
      tone: up ? 'warning' : 'success',
    }
  }

  const monthCashflow = cashflow.find((row) => row.month === month)
  /* ---- chart geometry (viewBox 0 0 560 232, same as canvas) ---- */
  const BASE_Y = 206
  const TOP_Y = 15.5
  const PLOT_H = BASE_Y - TOP_Y
  const rawMax = Math.max(
    1,
    ...cashflow.flatMap((row) => [row.income, row.expenses]),
  )
  const axisMax = niceStep(rawMax / 3) * 3
  const guideRows = [3, 2, 1, 0].map((step) => ({
    y: BASE_Y - (PLOT_H * step) / 3,
    value: (axisMax * step) / 3,
  }))

  /* ---- due list ---- */
  const billByTenant = new Map(bills.map((bill) => [bill.tenantId, bill]))
  const roomById = new Map(rooms.map((room) => [room.id, room]))

  /* ---- monthly cycle ---- */
  const tile1Done = meter !== null
  const tile2Done = bills.length > 0
  const tile3Done = false
  const tile4Done = bills.length > 0 && dashboard.dueList.length === 0
  const doneCount = [tile1Done, tile2Done, tile3Done, tile4Done].filter(
    Boolean,
  ).length

  /* ---- loans ---- */
  const activeLoans = loans.filter((loan) => loan.status === 'active')
  const loanRemaining = activeLoans.reduce(
    (sum, loan) =>
      sum +
      Math.max(
        0,
        loan.totalAmount - loan.paidInstallments * loan.installmentAmount,
      ),
    0,
  )
  const loanCaption =
    activeLoans.length > 0
      ? `${fmt.number(activeLoans.length)}${t(
          'টি চলমান',
          activeLoans.length === 1 ? ' active loan' : ' active loans',
        )} · ${t('বাকি', 'Remaining')} ${fmt.taka(loanRemaining)}`
      : t('কোনো চলমান লোন নেই', 'No active loans')

  /* ---- finance ---- */
  const net = monthCashflow?.net ?? 0
  const netText = net >= 0 ? `+${fmt.taka(net)}` : `−${fmt.taka(Math.abs(net))}`

  /* ---- recent activity ---- */
  type Activity = {
    key: string
    date: string
    tone: 'success' | 'primary' | 'info'
    icon: ReactNode
    title: string
    detail: string
    time: string
  }
  const billById = new Map(bills.map((bill) => [bill.id, bill]))
  const activities: Activity[] = []
  if (meter) {
    activities.push({
      key: 'meter',
      date: `${billMonth}-01`,
      tone: 'primary',
      icon: <BoltIcon />,
      title: `${fmt.month(billMonth)} ${t('মিটার এন্ট্রি', 'meter entry')}`,
      detail: t('খসড়া সেভ হয়েছে', 'Draft saved'),
      time: fmt.date(`${billMonth}-01`),
    })
  }
  for (const bill of bills) {
    const date = bill.createdAt.slice(0, 10)
    activities.push({
      key: `bill-${bill.id}`,
      date,
      tone: 'info',
      icon: <BillIcon />,
      title: `${t('বিল তৈরি — রুম', 'Bill created — room')} ${fmt.digits(
        roomById.get(bill.roomId)?.number ?? '',
      )}`,
      detail: `${fmt.taka(bill.total)} · ${t(
        'প্রিন্টের জন্য প্রস্তুত',
        'Ready to print',
      )}`,
      time: fmt.date(date),
    })
  }
  for (const entry of ledger) {
    const bill = billById.get(entry.billId)
    const roomNumber = bill ? (roomById.get(bill.roomId)?.number ?? '') : ''
    activities.push({
      key: `ledger-${entry.id}`,
      date: entry.paidAt,
      tone: 'success',
      icon: <CashIcon />,
      title: `${t('কালেকশন — রুম', 'Collection — room')} ${fmt.digits(roomNumber)}`,
      detail: `${fmt.taka(entry.amount)} ${t('আদায় হয়েছে', 'collected')}`,
      time: fmt.date(entry.paidAt),
    })
  }
  activities.sort(
    (a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key),
  )
  const recent = activities.slice(0, 3)

  const activityTone: Record<Activity['tone'], string> = {
    success: 'bg-success-tint text-success',
    primary: 'bg-primary-tint text-primary',
    info: 'bg-info-tint text-info',
  }

  return (
    <>
      <DashboardHeader
        property={property}
        month={month}
        billMonth={billMonth}
        monthOptions={monthOptions}
        onPickMonth={pickMonth}
        onOpenNotifications={() => setNotifyOpen(true)}
      />

      <Sheet
        open={payFor !== null}
        onClose={() => setPayFor(null)}
        ariaLabel={t('আদায় নিশ্চিত করুন', 'Confirm collection')}
      >
        {payFor ? (
          <>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
                <CashIcon />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-ink">
                  {`${fmt.taka(payFor.due)} ${t(
                    'আদায় নিশ্চিত করুন',
                    'Confirm collection',
                  )}`}
                </h2>
                <p className="text-sm text-ink-muted">
                  {`${t('রুম', 'Room')} ${fmt.digits(payFor.roomNumber)} · ${
                    payFor.tenantName
                  } · ${fmt.month(month)}`}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="dash-amount"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('আদায়ের পরিমাণ', 'Amount collected')}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-md font-medium text-ink-faint">
                  ৳
                </span>
                <input
                  id="dash-amount"
                  type="text"
                  inputMode="numeric"
                  value={payAmount}
                  onChange={(event) => setPayAmount(event.target.value)}
                  className="w-full rounded-input border border-border bg-surface-raised py-3 pl-10 pr-4 text-md font-semibold text-ink transition-colors focus:border-border-focus"
                />
              </div>
            </div>

            <p className="mt-4 text-sm font-medium text-ink">
              {t('আদায়ের মাধ্যম', 'Payment method')}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {PAY_METHODS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPayMethod(option.value)}
                  aria-pressed={payMethod === option.value}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-card border px-4 py-3 text-sm font-semibold text-ink transition-colors',
                    payMethod === option.value
                      ? 'border-border-focus bg-primary-tint'
                      : 'border-border bg-surface-raised hover:bg-surface-soft',
                  )}
                >
                  <span
                    className={cn(
                      'h-3 w-3 rounded-full border-[1.5px]',
                      payMethod === option.value
                        ? 'border-primary bg-primary'
                        : 'border-border-strong bg-transparent',
                    )}
                  />
                  {t(option.bn, option.en)}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label
                htmlFor="dash-note"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('নোট (ইচ্ছা হলে)', 'Note (optional)')}
              </label>
              <input
                id="dash-note"
                type="text"
                value={payNote}
                onChange={(event) => setPayNote(event.target.value)}
                placeholder={t('যেমন: বিকাশে পাঠিয়েছে', 'e.g. Sent via bKash')}
                className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors placeholder:text-ink-faint focus:border-border-focus"
              />
            </div>

            {payError ? (
              <p className="mt-3 text-sm text-danger">{payError}</p>
            ) : null}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setPayFor(null)}
                className="flex-1 rounded-button border border-secondary bg-transparent px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
              >
                {t('বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={payBusy}
                onClick={async () => {
                  const parsed = Number(payAmount)
                  if (
                    payAmount === '' ||
                    !Number.isFinite(parsed) ||
                    parsed <= 0
                  ) {
                    setPayError(t('আদায়ের পরিমাণ দিন।', 'Enter the amount collected.'))
                    return
                  }
                  setPayBusy(true)
                  try {
                    await repo.recordPayment({
                      billId: payFor.billId,
                      amount: parsed,
                      paidAt: new Date().toISOString().slice(0, 10),
                      method: payMethod,
                      note: payNote.trim() || undefined,
                    })
                    setPayFor(null)
                    setPayBusy(false)
                    setReloadKey((key) => key + 1)
                  } catch (caught) {
                    setPayError(
                      caught instanceof Error
                        ? caught.message
                        : t('আদায় লেখা যায়নি', 'Could not record the collection'),
                    )
                    setPayBusy(false)
                  }
                }}
                className="flex-1 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-ink-faint"
              >
                {t('আদায় নিশ্চিত করুন', 'Confirm collection')}
              </button>
            </div>
          </>
        ) : null}
      </Sheet>

      <NotificationSheet
        open={notifyOpen}
        onClose={() => setNotifyOpen(false)}
        dashboard={dashboard}
        month={billMonth}
      />

      {/* মডেল নোট: বিল/বকেয়া = আগের মাসের কাগজ; আয়-ব্যয় = এই মাসের ক্যাশ */}

      {/* KPI — বকেয়া/বিল = বিল-মাসের (আগের মাস); আদায়/ব্যয় = এই মাসের ক্যাশ */}
      <section className="mt-4 grid grid-cols-2 gap-3 md:mt-6 md:gap-4 lg:grid-cols-4">
        <KpiCard
          label={`${fmt.month(billMonth)}${t('-এর বকেয়া', ' due')}`}
          value={fmt.taka(dashboard.dueTotal)}
          trend={dueTrend}
        />
        <KpiCard
          label={t('এই মাসে আদায়', 'Collected this month')}
          value={fmt.taka(monthCashflow?.collected ?? 0)}
          trend={{
            text: `${fmt.month(month)}${t('-এ ক্যাশ আদায়', ' cash collected')}`,
            tone: 'success',
          }}
        />
        <KpiCard
          label={t('এই মাসের ব্যয়', 'Expenses this month')}
          value={fmt.taka(monthCashflow?.expenses ?? 0)}
          context={t('বিল + মেরামত', 'Bills + repairs')}
        />
        <KpiCard
          label={t('খালি রুম', 'Vacant rooms')}
          value={`${fmt.digits(dashboard.vacantRooms)}/${fmt.digits(dashboard.totalRooms)}`}
          context={`${fmt.number(dashboard.totalRooms - dashboard.vacantRooms)} ${t(
            'রুম ভাড়া আছে',
            'rooms rented',
          )}`}
        />
      </section>

      {/* chart + due list */}
      <div className="xl:mt-4 xl:grid xl:grid-cols-3 xl:gap-4">
        <section
          className="mt-3 flex flex-col rounded-card border border-border bg-surface-raised xl:col-span-2 xl:mt-0"
          aria-label={t(
            'গত ৬ মাসের আয়-ব্যয় চার্ট',
            'Income and expenses chart for the last 6 months',
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <h2 className="text-base font-semibold text-ink">
              {t('আয়-ব্যয় (গত ৬ মাস)', 'Income and expenses (last 6 months)')}
            </h2>
            <div className="flex shrink-0 items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                {t('আয়', 'Income')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <span className="h-2.5 w-2.5 rounded-full bg-info" />
                {t('ব্যয়', 'Expenses')}
              </span>
            </div>
          </div>

          <svg
            className="mt-1 w-full flex-1 px-1 pb-3"
            viewBox="-24 0 580 226"
            role="img"
            aria-label={t(
              'শেষ ছয় মাসের প্রতি মাসের আয়-ব্যয়ের গ্রুপড কলাম চার্ট',
              'Grouped column chart of the monthly income and expenses for the last six months',
            )}
          >
            {guideRows.map((guide) => (
              <line
                key={guide.y}
                x1="44"
                y1={guide.y}
                x2="548"
                y2={guide.y}
                stroke="var(--color-border)"
                strokeDasharray="2 4"
              />
            ))}
            {guideRows.map((guide) => (
              <text
                key={`label-${guide.y}`}
                x="38"
                y={guide.y + 4}
                textAnchor="end"
                fontSize="11"
                fontWeight="500"
                fill="var(--color-ink-faint)"
              >
                {fmt.taka(guide.value)}
              </text>
            ))}
            {cashflow.map((row, index) => {
              const centerX = 86 + index * 84
              const incomeHeight = (row.income / axisMax) * PLOT_H
              const expenseHeight = (row.expenses / axisMax) * PLOT_H
              return (
                <g key={row.month}>
                  <rect
                    x={centerX - 26}
                    y={BASE_Y - incomeHeight}
                    width="24"
                    height={incomeHeight}
                    rx="2.5"
                    fill="var(--color-primary)"
                  />
                  <rect
                    x={centerX + 2}
                    y={BASE_Y - expenseHeight}
                    width="24"
                    height={expenseHeight}
                    rx="2.5"
                    fill="var(--color-info)"
                  />
                </g>
              )
            })}
            {cashflow.map((row, index) => (
              <text
                key={`month-${row.month}`}
                x={86 + index * 84}
                y="224"
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="500"
                fill="var(--color-ink-muted)"
              >
                {index === cashflow.length - 1
                  ? fmt.month(row.month)
                  : shortMonth(row.month, fmt)}
              </text>
            ))}
          </svg>
        </section>

        <section className="mt-3 rounded-card border border-border bg-surface-raised p-4 xl:col-span-1 xl:mt-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">
              {t('বকেয়া তালিকা', 'Due list')}
            </h2>
            <Link
              to={`/collection?month=${billMonth}`}
              className="text-sm font-medium text-primary"
            >
              {t('সব দেখুন', 'See all')}
            </Link>
          </div>
          <div className="mt-2 divide-y divide-border">
            {dashboard.dueList.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                {t('এই মাসে কোনো বকেয়া নেই।', 'No dues this month.')}
              </p>
            ) : (
              dashboard.dueList.slice(0, 4).map((row) => {
                const bill = billByTenant.get(row.tenantId)
                const overdue =
                  bill?.lines.some(
                    (line) => line.kind === 'prev_due' && line.amount > 0,
                  ) ?? false
                return (
                  <div
                    key={row.tenantId}
                    className="flex items-center gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {row.tenantName}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {`${t('রুম', 'Room')} ${fmt.digits(row.roomNumber)}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-sm font-bold ${
                          overdue ? 'text-danger' : 'text-ink'
                        }`}
                      >
                        {fmt.taka(row.amount)}
                      </p>
                      <StatusChip
                        className="mt-0.5"
                        variant={overdue ? 'overdue' : 'due'}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPayAmount(String(row.amount))
                        setPayMethod('নগদ')
                        setPayNote('')
                        setPayError(null)
                        const bill = billByTenant.get(row.tenantId)
                        setPayFor({
                          billId: bill?.id ?? '',
                          roomNumber: row.roomNumber,
                          tenantName: row.tenantName,
                          due: row.amount,
                        })
                      }}
                      className={ICON_BUTTON_CLASS}
                      aria-label={t(
                        `${row.tenantName} থেকে আদায়`,
                        `Collect from ${row.tenantName}`,
                      )}
                    >
                      <CashIcon />
                      {t('আদায়', 'Collect')}
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>

      {/* monthly cycle + quick access + recent activity */}
      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-4">
        <section
          className="mt-3 rounded-card border border-border bg-surface-raised p-4 lg:mt-0"
          aria-label={t('এই মাসের কাজ', 'This month’s work')}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">
              {t('এই মাসের কাজ', 'This month’s work')}
            </h2>
            <span className="text-xs font-medium text-ink-faint">
              {`${fmt.digits(doneCount)}/${fmt.digits(4)} ${t(
                'ধাপ সম্পন্ন',
                'steps done',
              )}`}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <CycleTile
              to="/bills/meters"
              done={tile1Done}
              step={fmt.digits(1)}
              title={t('মিটার লিখুন', 'Enter meter readings')}
              caption={t('বিদ্যুৎ ও পানি রিডিং', 'Electricity and water readings')}
              icon={<GaugeIcon />}
            />
            <CycleTile
              to={`/bills/preview?month=${billMonth}`}
              done={tile2Done}
              step={fmt.digits(2)}
              title={t('বিল দেখুন', 'View bills')}
              caption={
                bills.length > 0
                  ? `${fmt.number(bills.length)}${t(
                      'টি বিল প্রস্তুত',
                      ' bills ready',
                    )}`
                  : t('এখনও বিল হয়নি', 'No bills yet')
              }
              icon={<BillIcon />}
            />
            <CycleTile
              to={`/bills/print?month=${billMonth}`}
              done={tile3Done}
              step={fmt.digits(3)}
              title={t('প্রিন্ট করুন', 'Print')}
              caption={t('ভাড়াটেদের মাসিক বিল', 'Monthly bills for the tenants')}
              icon={<PrinterIcon />}
            />
            <CycleTile
              to={`/collection?month=${billMonth}`}
              done={tile4Done}
              step={fmt.digits(4)}
              title={t('কালেকশন', 'Collection')}
              caption={
                dashboard.dueList.length > 0
                  ? `${fmt.number(dashboard.dueList.length)} ${t(
                      'জনের বাকি',
                      'tenants have dues',
                    )}`
                  : t('সব আদায় হয়েছে', 'All collected')
              }
              icon={<WalletIcon />}
            />
          </div>
        </section>

        <section
          className="mt-4 lg:order-3 lg:col-span-2 lg:mt-0"
          aria-label={t('লোন ও আয়-ব্যয়', 'Loans and income and expenses')}
        >
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <Link
              to="/loans"
              className="rounded-card border border-border bg-surface-raised p-4 transition-colors hover:bg-surface-soft"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-info-tint text-info">
                <CreditCardIcon />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">
                {t('লোন', 'Loan')}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">{loanCaption}</p>
            </Link>
            <Link
              to="/finance"
              className="rounded-card border border-border bg-surface-raised p-4 transition-colors hover:bg-surface-soft"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-success-tint text-success">
                <WalletIcon />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">
                {t('আয়-ব্যয়', 'Income and expenses')}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {`${t('এই মাসে নিট', 'Net this month')} ${netText}`}
              </p>
            </Link>
          </div>
        </section>

        <section className="mt-4 rounded-card border border-border bg-surface-raised p-4 lg:mt-0">
          <h2 className="text-base font-semibold text-ink">
            {t('সাম্প্রতিক কার্যক্রম', 'Recent activity')}
          </h2>
          <div className="mt-2 divide-y divide-border">
            {recent.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-muted">
                {t('এখনও কোনো কার্যক্রম নেই।', 'No activity yet.')}
              </p>
            ) : (
              recent.map((event) => (
                <div key={event.key} className="flex items-start gap-3 py-3">
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      activityTone[event.tone]
                    }`}
                  >
                    {event.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">
                      {event.title}
                    </p>
                    <p className="text-xs text-ink-muted">{event.detail}</p>
                  </div>
                  <span className="text-xs text-ink-faint">{event.time}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  )
}

/* ---------- notification sheet ---------- */

function NotificationSheet({
  open,
  onClose,
  dashboard,
  month,
}: {
  open: boolean
  onClose: () => void
  dashboard: DashboardSnapshot
  /** the month the dashboard is showing — the 'আদায়' link must carry it */
  month: string
}) {
  const { t, fmt } = useI18n()
  const dues = dashboard.dueList
  return (
    <Sheet open={open} onClose={onClose} ariaLabel={t('নোটিফিকেশন', 'Notifications')}>
      <h2 className="px-1 text-base font-semibold text-ink">
        {t('নোটিফিকেশন', 'Notifications')}
      </h2>

      {dues.length > 0 ? (
        <>
          <p className="mt-1 px-1 text-xs text-ink-muted">
            {`${fmt.digits(String(dues.length))} ${t(
              'জনের বকেয়া আছে · মোট',
              'tenants have dues · total',
            )} ${fmt.taka(dashboard.dueTotal)}`}
          </p>
          <ul className="mt-3 space-y-1.5 pb-1">
            {dues.map((row) => (
              <li
                key={row.tenantId}
                className="flex items-center justify-between gap-3 rounded-button border border-border bg-surface-raised px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {row.tenantName}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {`${t('রুম', 'Room')} ${fmt.digits(row.roomNumber)} · ${t(
                      'বকেয়া',
                      'Due',
                    )}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-bold text-danger">
                    {fmt.taka(row.amount)}
                  </span>
                  <Link
                    to={`/collection?month=${month}`}
                    onClick={onClose}
                    className="rounded-button bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-hover"
                  >
                    {t('আদায়', 'Collect')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 px-1 text-sm text-ink-muted">
          {t(
            'এখন কোনো বকেয়ার বার্তা নেই।',
            'No due notifications right now.',
          )}
        </p>
      )}

      <p className="mt-3 px-1 text-xs text-ink-faint">
        {t(
          'মিটার ও লোনের রিমাইন্ডার — শীঘ্রই আসছে।',
          'Meter and loan reminders — coming soon.',
        )}
      </p>
    </Sheet>
  )
}
