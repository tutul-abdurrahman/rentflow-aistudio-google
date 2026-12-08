import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRepository } from '../app/repository'
import { useI18n } from '../lib/i18n'
import type { CashflowRow, MonthlyLedgerRow } from '../lib/types'

/**
 * Screen 28 — ক্যাশফ্লো (design-output/screens/28-cashflow-summary.html).
 *
 * Per-month rows come from getCashflow over the last six months (ending at the
 * active month); the two breakdown cards derive income from getMonthlyLedger
 * and expenses from listFinance, so no figure is hardcoded.
 */

const BACK_CLASS =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-all hover:border-[#4B9CC2] hover:bg-[#DFF0F7]'

const CHART_BASELINE = 206
const CHART_TOP = 8
const CHART_HEIGHT = CHART_BASELINE - CHART_TOP // 198
const BAR_WIDTH = 24
const GROUP_STEP = 84

/**
 * Category labels. `FinanceEntry.category` is stored as the Bangla label, so
 * this map only decides what the owner READS. A category nobody recognises —
 * one the owner typed — passes through untouched.
 */
const CATEGORY_LABELS: Record<string, string> = {
  'ভাড়া': 'Rent',
  'ভাড়া আদায়': 'Rent collection',
  'পার্কিং': 'Parking',
  'পেনাল্টি': 'Penalty',
  'সার্ভিস চার্জ': 'Service charge',
  'মেরামত': 'Repair',
  'বিদ্যুৎ বিল': 'Electricity bill',
  'ইউটিলিটি বিল': 'Utility bill',
  'ওয়েস্ট': 'Waste',
  'স্টাফ বেতন': 'Staff salary',
  'অন্যান্য': 'Other',
}

function lastMonths(month: string, count: number): string[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const out: string[] = []
  for (let back = count - 1; back >= 0; back -= 1) {
    const date = new Date(year, monthNumber - 1 - back, 1)
    out.push(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
    )
  }
  return out
}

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
  )
}

function FormulaIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9m0-18v18m-6-6v4a2 2 0 0 0 2 2h4" />
    </svg>
  )
}

interface ChartProps {
  rows: CashflowRow[]
  activeMonth: string
}

function CashflowChart({ rows, activeMonth }: ChartProps) {
  const { t, fmt } = useI18n()
  const peak = rows.reduce(
    (max, row) => Math.max(max, row.income, row.expenses),
    0,
  )
  const niceMax = Math.max(30000, Math.ceil(peak / 30000) * 30000)
  const scale = CHART_HEIGHT / niceMax
  const guides = [niceMax, (niceMax * 2) / 3, niceMax / 3]
  const guideY = guides.map((value) => CHART_BASELINE - value * scale)

  return (
    <svg
      className="mt-3 w-full"
      viewBox="0 0 560 232"
      role="img"
      aria-label={t(
        'গত ছয় মাসের প্রতি মাসের আয়-ব্যয়ের গ্রুপড কলাম চার্ট',
        'Grouped column chart of monthly income and expense over the last six months',
      )}
    >
      {guideY.map((y, index) => (
        <line
          key={`guide-${index}`}
          className="stroke-border"
          strokeDasharray="2 4"
          x1="44"
          y1={y}
          x2="548"
          y2={y}
        />
      ))}
      <line
        className="stroke-border-strong"
        x1="44"
        y1={CHART_BASELINE}
        x2="548"
        y2={CHART_BASELINE}
      />

      {guides.map((value, index) => (
        <text
          key={`ylab-${index}`}
          className="fill-ink-faint text-[11px] font-medium"
          x="38"
          y={guideY[index] + 12}
          textAnchor="end"
        >
          {fmt.taka(Math.round(value))}
        </text>
      ))}
      <text
        className="fill-ink-faint text-[11px] font-medium"
        x="38"
        y={CHART_BASELINE + 4}
        textAnchor="end"
      >
        {fmt.taka(0)}
      </text>

      {rows.map((row, index) => {
        const incomeX = 60 + index * GROUP_STEP
        const expenseX = incomeX + BAR_WIDTH + 4
        const incomeHeight =
          row.income > 0 ? Math.max(3, row.income * scale) : 0
        const expenseHeight =
          row.expenses > 0 ? Math.max(3, row.expenses * scale) : 0
        return (
          <g key={row.month}>
            {incomeHeight > 0 ? (
              <rect
                className="fill-[#047857]"
                x={incomeX}
                y={CHART_BASELINE - incomeHeight}
                width={BAR_WIDTH}
                height={incomeHeight}
                rx="2.5"
              />
            ) : null}
            {expenseHeight > 0 ? (
              <rect
                className="fill-[#C92A2A]"
                x={expenseX}
                y={CHART_BASELINE - expenseHeight}
                width={BAR_WIDTH}
                height={expenseHeight}
                rx="2.5"
              />
            ) : null}
            <text
              className="fill-ink-muted text-[11.5px] font-medium"
              x={incomeX + 26}
              y="224"
              textAnchor="middle"
            >
              {row.month === activeMonth
                ? fmt.month(row.month)
                : fmt.month(row.month).split(' ')[0]}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function CashflowSummary() {
  const repo = useRepository()
  const { t, fmt } = useI18n()

  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState('')
  const [propertyName, setPropertyName] = useState('')
  const [rows, setRows] = useState<CashflowRow[]>([])
  const [ledger, setLedger] = useState<MonthlyLedgerRow[]>([])
  const [expenseByCategory, setExpenseByCategory] = useState<
    { category: string; amount: number }[]
  >([])

  useEffect(() => {
    let alive = true
    setLoading(true)
    ;(async () => {
      const activeMonth = await repo.getActiveMonth()
      const months = lastMonths(activeMonth, 6)
      const [cashRows, ledgerRows, finance, property] = await Promise.all([
        repo.getCashflow(months),
        repo.getMonthlyLedger(activeMonth),
        repo.listFinance(activeMonth),
        repo.getProperty(),
      ])
      if (!alive) return

      const grouped = new Map<string, number>()
      for (const entry of finance) {
        if (entry.kind !== 'expense') continue
        grouped.set(
          entry.category,
          (grouped.get(entry.category) ?? 0) + entry.amount,
        )
      }

      setMonth(activeMonth)
      setRows(cashRows)
      setLedger(ledgerRows)
      setExpenseByCategory(
        [...grouped.entries()]
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount),
      )
      setPropertyName(property.name)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [repo])

  const current = rows.find((row) => row.month === month) ?? null
  const billed = current?.billed ?? 0
  const income = current?.income ?? 0
  const expenses = current?.expenses ?? 0
  const net = current?.net ?? 0
  const collected = current?.collected ?? 0
  const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0

  const rentTotal = ledger.reduce((sum, row) => sum + row.rent, 0)
  const utilitiesTotal = ledger.reduce(
    (sum, row) => sum + row.utilitiesTotal,
    0,
  )
  const wasteTotal = ledger.reduce((sum, row) => sum + row.wasteFee, 0)
  const prevDueTotal = ledger.reduce((sum, row) => sum + row.prevDue, 0)
  const adjustmentTotal = ledger.reduce((sum, row) => sum + row.adjustments, 0)
  const secondaryTotal = billed - rentTotal

  const dash = (value: number) => (loading ? '—' : fmt.taka(value))

  /** The stored category stays Bangla — only the label the owner reads changes. */
  const categoryLabel = (category: string): string =>
    t(category, CATEGORY_LABELS[category] ?? category)

  const secondaryBn = `বিদ্যুৎ+পানি ${fmt.taka(utilitiesTotal)} · ওয়েস্ট ${fmt.taka(wasteTotal)} · আগের বাকি ${fmt.taka(prevDueTotal)}${
    adjustmentTotal !== 0 ? ` · সমন্বয় ${fmt.taka(adjustmentTotal)}` : ''
  }`
  const secondaryEn = `Electricity + water ${fmt.taka(utilitiesTotal)} · Waste ${fmt.taka(wasteTotal)} · Previous due ${fmt.taka(prevDueTotal)}${
    adjustmentTotal !== 0 ? ` · Adjustment ${fmt.taka(adjustmentTotal)}` : ''
  }`

  return (
    <>
      <header className="pt-5 lg:flex lg:items-start lg:justify-between lg:pt-8">
        <div className="flex items-start gap-2.5">
          <Link to="/finance" className={BACK_CLASS} aria-label={t('পেছনে যান', 'Go back')}>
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
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('ক্যাশফ্লো', 'Cashflow')}</h1>
            <p className="mt-0.5 text-sm text-ink-muted">{propertyName}</p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-0 lg:shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3.5 py-2 text-sm font-semibold text-ink tabular-nums">
            <CalendarIcon />
            {month ? fmt.month(month) : '—'}
          </span>
          <Link
            to="/finance"
            className="inline-flex items-center justify-center gap-2 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-4 py-2 text-sm font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('আয়-ব্যয়', 'Income & expense')}
          </Link>
        </div>
      </header>

      {/* KPI 2×2 / 4-across */}
      <section
        className="mt-4 grid grid-cols-2 gap-3 md:mt-6 md:grid-cols-4 md:gap-4"
        aria-label={
          month
            ? t(
                `${fmt.month(month)} ক্যাশফ্লো সারসংক্ষেপ`,
                `${fmt.month(month)} cashflow summary`,
              )
            : t('ক্যাশফ্লো সারসংক্ষেপ', 'Cashflow summary')
        }
      >
        <div className="rounded-[12px] border border-[#A7F3D0] bg-[#ECFDF5] p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">{t('এই মাসের আয়', 'Income this month')}</p>
          <p className="font-display mt-2 text-2xl font-bold leading-none text-[#047857] tabular-nums">
            {dash(income)}
          </p>
          <p className="mt-2 text-xs font-medium text-[#047857]">
            {t('ভাড়া আদায় + অন্যান্য আয়', 'Rent collection + other income')}
          </p>
        </div>
        <div className="rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#C92A2A]">{t('এই মাসের ব্যয়', 'Expense this month')}</p>
          <p className="font-display mt-2 text-2xl font-bold leading-none text-[#C92A2A] tabular-nums">
            {dash(expenses)}
          </p>
          <p className="mt-2 text-xs font-medium text-[#C92A2A]">
            {t('বিল + মেরামত + বেতন', 'Bills + repairs + salary')}
          </p>
        </div>
        <div className="rounded-[12px] border border-[#2A468E]/30 bg-[#EBF0FA] p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#2A468E]">{t('নিট ক্যাশফ্লো', 'Net cashflow')}</p>
          <p className={`font-display mt-2 text-2xl font-bold leading-none tabular-nums ${net < 0 ? 'text-[#C92A2A]' : 'text-[#2A468E]'}`}>
            {loading ? '—' : `${net < 0 ? '−' : '+'}${fmt.taka(Math.abs(net))}`}
          </p>
          <p className="mt-2 text-xs font-medium text-[#2A468E]">{t('আয় − ব্যয়', 'Income − expense')}</p>
        </div>
        <div className="rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
            {t('এই মাসের আদায়ের হার', 'Collection rate this month')}
          </p>
          <p className="font-display mt-2 text-2xl font-bold leading-none text-ink tabular-nums">
            {loading ? '—' : `${fmt.digits(rate)}%`}
          </p>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">
            {t(`${fmt.taka(collected)} আদায় হয়েছে`, `${fmt.taka(collected)} collected`)}
          </p>
        </div>
      </section>

      {/* chart + formula */}
      <div className="md:mt-4 md:grid md:grid-cols-3 md:gap-4">
        <section
          className="mt-3 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)] md:col-span-2 md:mt-0"
          aria-label={t('গত ৬ মাসের আয়-ব্যয় চার্ট', 'Income & expense chart for the last 6 months')}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('আয়-ব্যয় (গত ৬ মাস)', 'Income & expense (last 6 months)')}
            </h2>
            <div className="flex shrink-0 items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857]">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-[#047857]"
                  aria-hidden="true"
                />
                {t('আয়', 'Income')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C92A2A]">
                <span
                  className="h-2.5 w-2.5 rounded-full bg-[#C92A2A]"
                  aria-hidden="true"
                />
                {t('ব্যয়', 'Expense')}
              </span>
            </div>
          </div>

          {loading || rows.length === 0 ? (
            <div
              className="mt-3 h-40 rounded-[8px] bg-surface-soft"
              aria-hidden="true"
            />
          ) : (
            <CashflowChart rows={rows} activeMonth={month} />
          )}
        </section>

        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)] md:mt-0"
          aria-label={t('নিট ক্যাশফ্লো সূত্র', 'Net cashflow formula')}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF0FA] text-[#2A468E]">
            <FormulaIcon />
          </span>
          <h2 className="font-display mt-3 text-base font-semibold text-ink">{t('সূত্র', 'Formula')}</h2>
          <p className="mt-1.5 text-sm font-bold text-ink">
            {t(
              'নিট ক্যাশফ্লো = মোট আয় − মোট ব্যয়',
              'Net cashflow = total income − total expense',
            )}
          </p>
          <p className="mt-2 text-sm text-ink-muted tabular-nums">
            <span className="font-semibold text-[#047857]">{fmt.taka(income)}</span> −{' '}
            <span className="font-semibold text-[#C92A2A]">{fmt.taka(expenses)}</span> ={' '}
            <span className={`font-bold ${net < 0 ? 'text-[#C92A2A]' : 'text-[#2A468E]'}`}>
              {net < 0 ? '−' : '+'}
              {fmt.taka(Math.abs(net))}
            </span>
          </p>
          <p className="mt-3 border-t border-border pt-3 text-xs text-ink-faint">
            {t(
              'এক মাসে হাতে থাকা টাকার হিসাব — আয় থেকে সব ব্যয় বাদ দিলে যা থাকে।',
              'What stays in hand for the month — total income minus every expense.',
            )}
          </p>
        </section>
      </div>

      {/* breakdown */}
      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-4">
        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)] md:mt-0"
          aria-label={t('আয়ের খাত', 'Income breakdown')}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('আয়ের খাত', 'Income breakdown')}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#047857]"
                aria-hidden="true"
              />
              {t('আয়', 'Income')}
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-muted">{t('মূল ভাড়া', 'Base rent')}</span>
              <span className="font-semibold text-ink tabular-nums">
                {fmt.taka(rentTotal)}
              </span>
            </div>
            <div>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-muted">{t('অন্যান্য', 'Other')}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {fmt.taka(secondaryTotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-faint tabular-nums">
                {t(secondaryBn, secondaryEn)}
              </p>
            </div>
            <div className="flex items-baseline justify-between border-t-2 border-border-strong pt-2.5 text-sm font-bold text-ink">
              <span>{t('মোট আয়', 'Total income')}</span>
              <span className="text-base text-[#047857] tabular-nums">{fmt.taka(billed)}</span>
            </div>
          </div>
        </section>

        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)] md:mt-0"
          aria-label={t('ব্যয়ের খাত', 'Expense breakdown')}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('ব্যয়ের খাত', 'Expense breakdown')}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C92A2A]">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#C92A2A]"
                aria-hidden="true"
              />
              {t('ব্যয়', 'Expense')}
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {expenseByCategory.length === 0 ? (
              <p className="text-sm text-ink-faint">
                {t(
                  'এই মাসে কোনো ব্যয় যোগ করা হয়নি।',
                  'No expense has been added for this month.',
                )}
              </p>
            ) : (
              expenseByCategory.map((row) => (
                <div
                  key={row.category}
                  className="flex items-baseline justify-between text-sm"
                >
                  <span className="text-ink-muted">{categoryLabel(row.category)}</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {fmt.taka(row.amount)}
                  </span>
                </div>
              ))
            )}
            <div className="flex items-baseline justify-between border-t-2 border-border-strong pt-2.5 text-sm font-bold text-ink">
              <span>{t('মোট ব্যয়', 'Total expense')}</span>
              <span className="text-base text-[#C92A2A] tabular-nums">{fmt.taka(expenses)}</span>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
