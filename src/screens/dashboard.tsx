import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useRepository } from '../app/repository'
import Button, { buttonClass } from '../components/Button'
import EmptyState from '../components/EmptyState'
import ErrorState, { loadErrorCopy } from '../components/ErrorState'
import { CheckIcon, ChevronRightIcon } from '../components/Icons'
import MonthSelect from '../components/MonthSelect'
import Sheet from '../components/Sheet'
import StatusChip from '../components/StatusChip'
import { cn } from '../lib/cn'
import { asciiDigits } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { isMonthKey } from '../lib/screen-month'
import type { Bill, DashboardSnapshot, MeterEntry, Property, PropertyRole } from '../lib/types'

/**
 * 02 — হোম / ড্যাশবোর্ড. Every number is recomputed from the repository.
 *
 * ONE month (brief 26): the month whose papers this screen shows. It resolves
 * as ?month= → latest stored papers → this calendar month, and every card,
 * link, sheet and list on the screen carries that same month — there is no
 * second "cash month" any more.
 *
 * ONE job (brief 28): the screen states the single thing to do now, shows
 * `বাকি` as the dominant number, and lists the month's four steps in order.
 * The two small cards and the hero sum the month's stored bills
 * (listBills(month)); no per-bill figure is re-derived here.
 *
 * Loading, load failure and first-month empty are real states (§13 debt 4),
 * not the annotated design previews.
 */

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

const MoonIcon = () => (
  <StrokeIcon size={24}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </StrokeIcon>
)

function timeGreeting(hour: number, t: (bn: string, en: string) => string): {
  text: string
  isNight: boolean
} {
  if (hour >= 5 && hour < 12) {
    return { text: t('শুভ সকাল,', 'Good morning,'), isNight: false }
  }
  if (hour >= 12 && hour < 17) {
    return { text: t('শুভ দুপুর,', 'Good afternoon,'), isNight: false }
  }
  if (hour >= 17 && hour < 21) {
    return { text: t('শুভ সন্ধ্যা,', 'Good evening,'), isNight: true }
  }
  return {
    text: hour >= 21 ? t('শুভ সন্ধ্যা,', 'Good evening,') : t('স্বাগতম,', 'Welcome back,'),
    isNight: true,
  }
}

const BellIcon = () => (
  <StrokeIcon size={22}>
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </StrokeIcon>
)

const CashIcon = ({ size = 16 }: { size?: number }) => (
  <StrokeIcon size={size}>
    <path d="M2 7h20v10H2V7z" />
    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
    <path d="M6 10h.01M18 14h.01" />
  </StrokeIcon>
)

/* ---------- data shape ---------- */

interface DashboardData {
  /** the one month this screen shows — its papers, its dues, its collection */
  month: string
  property: Property
  role: PropertyRole | null
  dashboard: DashboardSnapshot
  bills: Bill[]
  /** every month that holds stored data — the month picker's options */
  dataMonths: string[]
  meter: MeterEntry | null
}

const ICON_BUTTON_CLASS =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-3 py-2 text-xs font-semibold text-[#2A468E] transition-all hover:border-[#4B9CC2] hover:bg-[#2A468E] hover:text-white active:scale-[0.98]'

function compareRooms(a: string, b: string): number {
  return asciiDigits(a).localeCompare(asciiDigits(b), undefined, {
    numeric: true,
    sensitivity: 'base',
  })
}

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
  hasDues,
  monthOptions,
  onPickMonth,
  onOpenNotifications,
}: {
  property: Property
  month: string
  /** true when the shown month still has open dues — the bell's red dot */
  hasDues: boolean
  /** selectable months (derived: months with stored papers + this month) */
  monthOptions: string[]
  onPickMonth: (month: string) => void
  onOpenNotifications: () => void
}) {
  const { t } = useI18n()
  const greeting = timeGreeting(new Date().getHours(), t)
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 pt-4 lg:pt-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-[#2A468E]">
          {greeting.isNight ? <MoonIcon /> : <SunIcon />}
        </span>
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F8D4] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#565E0E]">
            {property.name}
          </span>
          <h1 className="font-display mt-0.5 text-base font-bold leading-tight text-ink sm:text-xl">
            {greeting.text} {property.ownerName}
          </h1>
          {property.address ? (
            <p className="text-xs text-ink-muted">{property.address}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 lg:gap-3">
        <MonthSelect
          value={month}
          months={monthOptions}
          onChange={onPickMonth}
          align="right"
        />
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-raised text-ink-muted transition-colors hover:border-[#4B9CC2] hover:bg-[#ECF6FB] hover:text-[#2A468E]"
          aria-label={t('নোটিফিকেশন', 'Notifications')}
        >
          <BellIcon />
          {hasDues ? (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#C92A2A]" />
          ) : null}
        </button>
      </div>
    </header>
  )
}

/* ---------- one row of the ordered month ---------- */

function StepRow({
  to,
  step,
  title,
  stateLine,
  done,
  current,
}: {
  to: string
  step: string
  title: string
  stateLine: string
  done: boolean
  current: boolean
}) {
  const { t } = useI18n()
  return (
    <Link
      to={to}
      className={cn(
        'flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-soft',
        current && 'bg-primary-tint/35',
      )}
    >
      <span
        className={cn(
          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
          done
            ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
            : current
              ? 'bg-[#2A468E] text-white'
              : 'bg-surface-soft text-ink-muted',
        )}
      >
        {done ? <CheckIcon size={13} /> : step}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{stateLine}</span>
      </span>
      {current ? (
        <span className="shrink-0 rounded-full border border-[#D7DD7E] bg-[#F6F8D4] px-2.5 py-0.5 text-[11px] font-semibold text-[#565E0E]">
          {t('এখন', 'Next')}
        </span>
      ) : null}
      <span className="shrink-0 text-ink-faint">
        <ChevronRightIcon size={16} />
      </span>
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
      {/* the skeleton mirrors the real shape: one hero card, then two small ones */}
      <div className="mt-4 md:mt-6" aria-hidden="true">
        <div className="rounded-card border border-border bg-surface-raised p-4">
          <div className="skeleton h-3 w-16" />
          <div className="skeleton mt-3 h-7 w-32" />
          <div className="skeleton mt-3 h-3 w-20" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {[0, 1].map((index) => (
            <div
              key={index}
              className="rounded-card border border-border bg-surface-raised p-4"
            >
              <div className="skeleton h-3 w-16" />
              <div className="skeleton mt-3 h-6 w-24" />
            </div>
          ))}
        </div>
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
   * anchor = the month the screen opens on (latest stored papers → this
   * calendar month); chosen = the month the owner picked to view, null → anchor.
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
  /** the load itself failed — the screen shows ErrorState, never a stuck skeleton */
  const [loadError, setLoadError] = useState(false)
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
    setLoadError(false)
    setLoading(true)
    ;(async () => {
      const now = new Date()
      const deviceMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      // Never open on an empty month: the papers that exist are what the owner
      // works with. This calendar month is only the fallback for a fresh owner.
      const anchor =
        months.anchor ?? (await repo.getLatestBilledMonth()) ?? deviceMonth
      const month = months.chosen ?? anchor
      if (!alive) return
      if (!months.anchor) setMonths((current) => ({ ...current, anchor }))
      const [property, role, dashboard, bills, meter, dataMonths] = await Promise.all([
        repo.getProperty(),
        repo.getMyRole(),
        repo.getDashboard(month),
        repo.listBills(month),
        repo.getMeterEntry(month),
        repo.listDataMonths(),
      ])
      if (!alive) return
      setData({ month, property, role, dashboard, bills, meter, dataMonths })
      setLoading(false)
    })().catch(() => {
      if (!alive) return
      setLoadError(true)
      setLoading(false)
    })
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

  if (loadError) {
    return (
      <div className="pt-5 lg:pt-8">
        <ErrorState
          {...loadErrorCopy(t)}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    )
  }

  if (loading || !data) {
    return <DashboardSkeleton />
  }

  const { month, property, role, dashboard, bills, meter, dataMonths } = data
  const isCaretaker = role === 'caretaker'

  /** Dropdown = every month that holds stored data, plus the month on screen
   * (so the picker is never empty). Newest first; MonthSelect keeps the
   * selected month on top. */
  const monthOptions = [...new Set([month, ...dataMonths])].sort((a, b) =>
    b.localeCompare(a),
  )

  /** The month's own money, summed from the stored papers — nothing re-derived.
   * `বাকি` clamps per bill: an overpayment on one room never cancels another
   * room's due (same basis as the ledger and DashboardSnapshot.dueTotal). */
  const billedTotal = bills.reduce((sum, bill) => sum + bill.total, 0)
  const paidTotal = bills.reduce((sum, bill) => sum + bill.paidAmount, 0)
  const openTotal = bills.reduce(
    (sum, bill) => sum + Math.max(0, bill.total - bill.paidAmount),
    0,
  )

  if (bills.length === 0) {
    // এই মাসের কোনো কাগজ নেই — বিল বানালেই হিসাব এখানে আসবে।
    return (
      <>
        <DashboardHeader
          property={property}
          month={month}
          hasDues={false}
          monthOptions={monthOptions}
          onPickMonth={pickMonth}
          onOpenNotifications={() => setNotifyOpen(true)}
        />
        <EmptyState
          className="mt-4"
          title={`${fmt.month(month)}${t(
            '-এর বিল এখনো হয়নি',
            ' bills have not been made yet',
          )}`}
          caption={t(
            'মিটার রিডিং দিয়ে বিল বানালে সেই হিসাব এখানে আসবে।',
            'When you build bills from the meter readings, the figures will appear here.',
          )}
          actionLabel={t('বিল তৈরি করুন', 'Create bill')}
          onAction={() => navigate(`/bills/meters?month=${month}`)}
        />
      </>
    )
  }

  /* ---- due list (sorted naturally by room number) ---- */
  const billByTenant = new Map(bills.map((bill) => [bill.tenantId, bill]))
  const sortedDueList = [...dashboard.dueList].sort((a, b) =>
    compareRooms(a.roomNumber, b.roomNumber),
  )

  const hasBills = bills.length > 0
  const duesLeft = sortedDueList.length

  /* ---- the one action (a month with no bills is the EmptyState above) ---- */
  const action = isCaretaker
    ? {
        title: t('আজকের কাজ: মিটার রিডিং', 'Today’s job: meter readings'),
        caption: t(
          'এই মাসের মিটার রিডিং এন্ট্রি বা যাচাই করুন।',
          'Enter or review meter readings for this month.',
        ),
        actionLabel: t('মিটার রিডিং', 'Meter readings'),
        target: `/bills/meters?month=${month}`,
      }
    : duesLeft > 0
      ? {
          title: t('আজকের কাজ: আদায়', 'Today’s job: collect'),
          caption: `${fmt.digits(String(duesLeft))} ${t(
            'জনের কাছে',
            'tenants owe',
          )} ${fmt.taka(openTotal)}`,
          actionLabel: t('আদায় করুন', 'Collect'),
          target: `/collection?month=${month}`,
        }
      : {
          title: t('এই মাসের সব আদায় হয়ে গেছে', 'All collected for this month'),
          caption: `${t('মোট জমা', 'Total collected')} ${fmt.taka(paidTotal)}`,
          actionLabel: t('খাতা দেখুন', 'View ledger'),
          target: `/summary?month=${month}`,
        }

  /* ---- this month's steps, in order ---- */
  const steps = [
    {
      key: 'meter',
      to: `/bills/meters?month=${month}`,
      title: t('মিটার রিডিং', 'Meter readings'),
      done: meter !== null,
      readyPrint: false,
    },
    {
      key: 'bills',
      to: `/bills/preview?month=${month}`,
      title: t('বিল তৈরি', 'Bills made'),
      done: hasBills,
      readyPrint: false,
    },
    {
      key: 'print',
      to: `/bills/print?month=${month}`,
      title: t('কাগজ প্রিন্ট', 'Print slips'),
      done: hasBills,
      readyPrint: hasBills,
    },
    ...(isCaretaker
      ? []
      : [
          {
            key: 'collection',
            to: `/collection?month=${month}`,
            title: t('আদায়', 'Collection'),
            done: hasBills && duesLeft === 0,
            readyPrint: false,
          },
        ]),
  ]
  /** the first step still to do */
  const currentStep = steps.findIndex((step) => !step.done)
  const collectionPct =
    billedTotal > 0 ? Math.min(100, Math.round((paidTotal / billedTotal) * 100)) : 0
  const occupiedRooms = Math.max(0, dashboard.totalRooms - dashboard.vacantRooms)

  return (
    <>
      <DashboardHeader
        property={property}
        month={month}
        hasDues={dashboard.dueList.length > 0}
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
              <Button
                variant="secondary"
                onClick={() => setPayFor(null)}
                className="flex-1"
              >
                {t('বাতিল', 'Cancel')}
              </Button>
              <Button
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
                  } catch {
                    setPayError(
                      t(
                        'আদায় রেকর্ড করা যায়নি। আবার চেষ্টা করুন।',
                        'Could not record the collection. Please try again.',
                      ),
                    )
                    setPayBusy(false)
                  }
                }}
                className="flex-1"
              >
                {t('আদায় নিশ্চিত করুন', 'Confirm collection')}
              </Button>
            </div>
          </>
        ) : null}
      </Sheet>

      <NotificationSheet
        open={notifyOpen}
        onClose={() => setNotifyOpen(false)}
        dashboard={dashboard}
        sortedDueList={sortedDueList}
        month={month}
        isCaretaker={isCaretaker}
      />

      {/* Top Bento Row: Deep Cobalt-Navy Hero + Primary Action & Quick Shortcuts */}
      <section className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-card bg-gradient-to-br from-[#18264E] via-[#213364] to-[#2A468E] p-5 text-white shadow-[0_12px_28px_-10px_rgba(24,38,78,0.45)] lg:col-span-7">
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#4B9CC2]/20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-16 left-10 h-32 w-32 rounded-full bg-[#C7CE5B]/10"
            aria-hidden="true"
          />
          <div className="relative flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#F8FBE2]/80">
                {t('বাকি (এই মাস)', 'Due (this month)')}
              </p>
              <p
                className={cn(
                  'font-display mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-display',
                  openTotal > 0 ? 'text-white' : 'text-[#C7CE5B]',
                )}
              >
                {fmt.taka(openTotal)}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <span
                className={cn(
                  'rounded-full px-3 py-0.5 text-xs font-semibold',
                  duesLeft > 0
                    ? 'bg-[#C92A2A]/25 text-[#FECACA] ring-1 ring-[#FCA5A5]/45'
                    : 'bg-[#047857]/30 text-[#A7F3D0] ring-1 ring-[#6EE7B7]/40',
                )}
              >
                {duesLeft > 0
                  ? `${fmt.digits(String(duesLeft))} ${t('জনের বাকি', 'tenants due')}`
                  : t('সব আদায় হয়েছে', 'All collected')}
              </span>
              <span className="text-xs font-medium text-[#ECF6FB]/85">
                {`${fmt.digits(String(collectionPct))}% ${t('আদায় সম্পন্ন', 'collected')}`}
              </span>
            </div>
          </div>

          <div className="relative mt-4">
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-white/15"
              aria-hidden="true"
            >
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  collectionPct >= 100
                    ? 'bg-[#C7CE5B]'
                    : 'bg-gradient-to-r from-[#4B9CC2] to-[#C7CE5B]',
                )}
                style={{ width: `${collectionPct}%` }}
              />
            </div>
          </div>

          <div className="relative mt-4 grid grid-cols-3 gap-3 border-t border-white/15 pt-3.5">
            <div>
              <p className="text-xs text-[#F8FBE2]/75">{t('আদায়', 'Collected')}</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#6EE7B7] sm:text-lg">
                {fmt.taka(paidTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#F8FBE2]/75">{t('মোট বিল', 'Total billed')}</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-white sm:text-lg">
                {fmt.taka(billedTotal)}
              </p>
              <p className="text-[11px] text-[#ECF6FB]/75">
                {`${fmt.number(bills.length)}${t('টি বিল', ' bills')}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#F8FBE2]/75">{t('রুম অবস্থা', 'Occupancy')}</p>
              <p className="mt-0.5 text-base font-bold tabular-nums text-white sm:text-lg">
                {`${fmt.digits(String(occupiedRooms))}/${fmt.digits(String(dashboard.totalRooms))}`}
              </p>
              <p className="text-[11px] text-[#ECF6FB]/75">
                {`${t('খালি:', 'Vacant:')} ${fmt.digits(String(dashboard.vacantRooms))}`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3.5 rounded-card border border-border bg-surface-raised p-5 lg:col-span-5">
          <div className="flex flex-col gap-3 rounded-lg border border-[#8CC3DD] border-l-4 border-l-[#2A468E] bg-[#ECF6FB]/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">{action.title}</h2>
              <p className="mt-0.5 text-xs font-medium text-ink-muted">{action.caption}</p>
            </div>
            <Button
              onClick={() => navigate(action.target)}
              className="shrink-0 px-4 py-2 text-sm"
            >
              {action.actionLabel}
            </Button>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              {t('দ্রুত কাজ', 'Quick shortcuts')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to={`/bills/meters?month=${month}`}
                className="flex items-center justify-between rounded-[8px] border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-ink transition-all hover:border-[#4B9CC2] hover:bg-[#ECF6FB]/60"
              >
                <span>{t('মিটার এন্ট্রি', 'Meters')}</span>
                <ChevronRightIcon size={14} className="text-[#2A468E]" />
              </Link>
              <Link
                to={`/bills/preview?month=${month}`}
                className="flex items-center justify-between rounded-[8px] border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-ink transition-all hover:border-[#4B9CC2] hover:bg-[#ECF6FB]/60"
              >
                <span>{t('বিল প্রিভিউ', 'Bill preview')}</span>
                <ChevronRightIcon size={14} className="text-[#2A468E]" />
              </Link>
              {!isCaretaker ? (
                <Link
                  to={`/bills/adjustments?month=${month}`}
                  className="flex items-center justify-between rounded-[8px] border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-ink transition-all hover:border-[#4B9CC2] hover:bg-[#ECF6FB]/60"
                >
                  <span>{t('বিল সমন্বয়', 'Adjustments')}</span>
                  <ChevronRightIcon size={14} className="text-[#2A468E]" />
                </Link>
              ) : null}
              <Link
                to={`/summary?month=${month}`}
                className="flex items-center justify-between rounded-[8px] border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-ink transition-all hover:border-[#4B9CC2] hover:bg-[#ECF6FB]/60"
              >
                <span>{t('মাসিক খাতা', 'Ledger')}</span>
                <ChevronRightIcon size={14} className="text-[#2A468E]" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Bento Row: Due List + Monthly Cycle */}
      <section className="mt-3 grid gap-3 lg:mt-4 lg:grid-cols-12 lg:items-start lg:gap-4">
        <div className="lg:col-span-7">
          {duesLeft > 0 ? (
            <div className="overflow-hidden rounded-card border border-border bg-surface-raised">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-ink">
                    {t('বকেয়া তালিকা', 'Due list')}
                  </h2>
                  <span className="rounded-pill bg-danger-tint px-2 py-0.5 text-xs font-semibold text-danger">
                    {fmt.digits(String(duesLeft))}
                  </span>
                </div>
                <Link
                  to={isCaretaker ? `/bills/preview?month=${month}` : `/collection?month=${month}`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  {t('সব দেখুন', 'See all')}
                </Link>
              </div>
              <div className="divide-y divide-border">
                {sortedDueList.slice(0, 5).map((row) => {
                  const bill = billByTenant.get(row.tenantId)
                  const overdue =
                    bill?.lines.some(
                      (line) => line.kind === 'prev_due' && line.amount > 0,
                    ) ?? false
                  return (
                    <div
                      key={row.tenantId}
                      className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[#ECF6FB]/40"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD]/60 bg-[#EBF0FA] text-xs font-bold tabular-nums text-[#2A468E]">
                        {fmt.digits(row.roomNumber)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {row.tenantName}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {`${t('রুম', 'Room')} ${fmt.digits(row.roomNumber)}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold tabular-nums text-[#C92A2A]">
                          {fmt.taka(row.amount)}
                        </p>
                        <StatusChip
                          className="mt-0.5"
                          variant={overdue ? 'overdue' : 'due'}
                        />
                      </div>
                      {!isCaretaker ? (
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
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-card border border-success/30 bg-success-tint/40 p-5 text-center">
              <p className="text-sm font-semibold text-success">
                {t('এই মাসের সব বিল পরিশোধিত!', 'All bills for this month are settled!')}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {`${t('মোট আদায় হয়েছে', 'Total collected')} ${fmt.taka(paidTotal)}`}
              </p>
            </div>
          )}
        </div>

        <section
          className="overflow-hidden rounded-card border border-border bg-surface-raised lg:col-span-5"
          aria-label={t('এই মাসের কাজ', 'This month’s work')}
        >
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">
              {t('এই মাসের কাজ', 'This month’s work')}
            </h2>
          </div>
          <div className="divide-y divide-border">
            {steps.map((step, index) => {
              const isCurrent = index === currentStep
              let stateLine = t('এখনো হয়নি', 'Not yet')
              if (step.readyPrint) {
                stateLine = t('প্রিন্ট করুন', 'Print slips')
              } else if (step.done) {
                stateLine = t('হয়ে গেছে', 'Done')
              } else if (isCurrent) {
                stateLine = t('এবার করুন', 'Do this now')
              }
              return (
                <StepRow
                  key={step.key}
                  to={step.to}
                  step={fmt.digits(index + 1)}
                  title={step.title}
                  stateLine={stateLine}
                  done={step.done}
                  current={isCurrent}
                />
              )
            })}
          </div>
        </section>
      </section>
    </>
  )
}

/* ---------- notification sheet ---------- */

function NotificationSheet({
  open,
  onClose,
  dashboard,
  sortedDueList,
  month,
  isCaretaker,
}: {
  open: boolean
  onClose: () => void
  dashboard: DashboardSnapshot
  sortedDueList: DashboardSnapshot['dueList']
  /** the month the dashboard is showing — the 'আদায়' link must carry it */
  month: string
  isCaretaker: boolean
}) {
  const { t, fmt } = useI18n()
  const dues = sortedDueList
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
                  {!isCaretaker ? (
                    <Link
                      to={`/collection?month=${month}`}
                      onClick={onClose}
                      className={buttonClass({
                        variant: 'primary',
                        className: 'px-3 py-1.5 text-xs shadow-none',
                      })}
                    >
                      {t('আদায়', 'Collect')}
                    </Link>
                  ) : null}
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
    </Sheet>
  )
}
