import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useRepository } from '../app/repository'
import { buttonClass } from '../components/Button'
import EmptyState from '../components/EmptyState'
import MonthSelect from '../components/MonthSelect'
import Sheet from '../components/Sheet'
import { useI18n } from '../lib/i18n'
import { currentMonth } from '../lib/view'
import type { CashflowRow, FinanceEntry } from '../lib/types'

/**
 * Screen 26 — আয়-ব্যয় list (design-output/screens/26-income-expense-list.html).
 *
 * Data rule (handoff §16 brief): entries come from listFinance(activeMonth);
 * the month header numbers come from getCashflow([activeMonth]) so the income
 * figure is the month's billed total, matching 28. Nothing is hardcoded.
 */

type KindFilter = 'all' | 'income' | 'expense'

const BACK_CLASS =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-all hover:border-[#4B9CC2] hover:bg-[#DFF0F7]'

/**
 * Category labels. `FinanceEntry.category` is stored as the Bangla label (the
 * repository writes 'লোন' / 'লোন কিস্তি' for the loan auto-rows), so this map
 * only decides what the owner READS. A category nobody recognises — one the
 * owner typed — passes through untouched.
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
  'লোন': 'Loan',
  'লোন কিস্তি': 'Loan installment',
}

function PlusIcon() {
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
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function ArrowUpIcon() {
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
      <path d="M19 5 5 19M19 13v6h-6" />
    </svg>
  )
}

function ArrowDownIcon() {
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
      <path d="M5 19 19 5M5 11h6v6" />
    </svg>
  )
}

function TrashIcon({ size = 18 }: { size?: number }) {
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
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

function WalletIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 7H5a2 2 0 0 1-2-2 2 2 0 0 1 2-2h13v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15v-4" />
      <path d="M21 12h-4a2 2 0 0 0 0 4h4z" />
    </svg>
  )
}

/** one skeleton row of the annotated loading variant */
function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 p-4" aria-hidden="true">
      <span className="skeleton h-9 w-9 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="skeleton h-3 w-32 rounded" />
        <div className="skeleton h-3 w-24 rounded" />
      </div>
      <div className="skeleton h-4 w-16 rounded" />
    </div>
  )
}

export default function IncomeExpenseList() {
  const repo = useRepository()
  const navigate = useNavigate()
  const { t, fmt } = useI18n()

  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState('')
  /** every month that has data — the dropdown offers these plus the current one */
  const [dataMonths, setDataMonths] = useState<string[]>([])
  const [propertyName, setPropertyName] = useState('')
  const [entries, setEntries] = useState<FinanceEntry[]>([])
  const [collections, setCollections] = useState<FinanceEntry[]>([])
  const [cash, setCash] = useState<CashflowRow | null>(null)
  const [filter, setFilter] = useState<KindFilter>('all')
  const [reloadKey, setReloadKey] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState<FinanceEntry | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    ;(async () => {
      const activeMonth = await repo.getActiveMonth()
      // Keep the viewed month on delete-reload; default to the active cycle.
      const target = month || activeMonth
      const [rows, cashRows, property, ledgerRows, dataMonthList] = await Promise.all([
        repo.listFinance(target),
        repo.getCashflow([target]),
        repo.getProperty(),
        repo.listLedger(),
        repo.listDataMonths(),
      ])
      if (!alive) return
      setDataMonths(dataMonthList)
      setMonth(target)
      setEntries(rows)
      // রেন্ট কালেকশন = ক্যাশ আয় — তালিকায়ও দেখাই (display-only, paidAt মাসে)।
      const collections: FinanceEntry[] = ledgerRows
        .filter((row) => row.paidAt.slice(0, 7) === target)
        .map((row) => ({
          id: `ledger-${row.id}`,
          propertyId: row.propertyId,
          kind: 'income' as const,
          category: 'ভাড়া আদায়',
          amount: row.amount,
          date: row.paidAt,
          note: row.note,
          createdAt: row.createdAt,
        }))
      setCollections(collections)
      setCash(cashRows[0] ?? null)
      setPropertyName(property.name)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
    // `month` is intentionally read but not a dependency: the reload effect must
    // not refetch on every pick — pickMonth() handles that path itself.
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
    setMonth(next)
    setLoading(true)
    Promise.all([
      repo.listFinance(next),
      repo.getCashflow([next]),
      repo
        .listLedger()
        .then((rows) => rows.filter((row) => row.paidAt.slice(0, 7) === next)),
    ]).then(([rows, cashRows, ledgerRows]) => {
      setEntries(rows)
      setCash(cashRows[0] ?? null)
      setCollections(
        ledgerRows.map((row) => ({
          id: `ledger-${row.id}`,
          propertyId: row.propertyId,
          kind: 'income' as const,
          category: 'ভাড়া আদায়',
          amount: row.amount,
          date: row.paidAt,
          note: row.note,
          createdAt: row.createdAt,
        })),
      )
      setLoading(false)
    })
  }

  const filtered = useMemo(() => {
    const all = [...entries, ...collections].sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
    return filter === 'all' ? all : all.filter((entry) => entry.kind === filter)
  }, [entries, collections, filter])

  const groups = useMemo(() => {
    const map = new Map<string, FinanceEntry[]>()
    for (const entry of filtered) {
      const bucket = map.get(entry.date)
      if (bucket) bucket.push(entry)
      else map.set(entry.date, [entry])
    }
    return [...map.entries()]
  }, [filtered])

  const income = cash?.income ?? 0
  const expense = cash?.expenses ?? 0
  const net = cash?.net ?? 0

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await repo.deleteFinanceEntry(deleteTarget.id)
      setDeleteTarget(null)
      setReloadKey((key) => key + 1)
    } finally {
      setDeleting(false)
    }
  }

  /** '2026-08-05' → '৫ আগস্ট' (the list groups by day, not full date). */
  const dayMonth = (iso: string): string =>
    fmt.date(iso).split(' ').slice(0, 2).join(' ')

  /** The stored category stays Bangla — only the label the owner reads changes. */
  const categoryLabel = (category: string): string =>
    t(category, CATEGORY_LABELS[category] ?? category)

  const filters: { key: KindFilter; label: string }[] = [
    { key: 'all', label: t('সব', 'All') },
    { key: 'income', label: t('আয়', 'Income') },
    { key: 'expense', label: t('ব্যয়', 'Expense') },
  ]

  return (
    <>
      <header className="pt-5 lg:flex lg:items-start lg:justify-between lg:pt-8">
        <div className="flex items-start gap-2.5">
          <Link to="/" className={BACK_CLASS} aria-label={t('পেছনে যান', 'Go back')}>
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
            <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('আয়-ব্যয়', 'Income & expense')}</h1>
            <p className="mt-0.5 text-sm text-ink-muted">
              {propertyName}
              {month ? ` · ${fmt.month(month)}` : ''}
            </p>
          </div>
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
          <Link
            to="/finance/add"
            className={buttonClass({
              variant: 'primary',
              className: 'px-4 py-2.5 text-sm',
            })}
          >
            <PlusIcon />
            {t('নতুন', 'New')}
          </Link>
        </div>
      </header>

      {/* summary chips */}
      <section
        className="mt-4 overflow-hidden rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
        aria-label={
          month
            ? t(
                `${fmt.month(month)} আয়-ব্যয় সারসংক্ষেপ`,
                `${fmt.month(month)} income & expense summary`,
              )
            : t('আয়-ব্যয় সারসংক্ষেপ', 'Income & expense summary')
        }
      >
        <div className="grid grid-cols-3 divide-x divide-border">
          <div className="bg-[#ECFDF5]/60 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#047857]">
              {t('এই মাসে আয়', 'Income this month')}
            </p>
            <p className="font-display mt-1.5 text-lg font-bold leading-none text-[#047857] tabular-nums sm:text-xl">
              {cash ? fmt.taka(income) : '—'}
            </p>
          </div>
          <div className="bg-[#FEF2F2]/60 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C92A2A]">
              {t('ব্যয়', 'Expense')}
            </p>
            <p className="font-display mt-1.5 text-lg font-bold leading-none text-[#C92A2A] tabular-nums sm:text-xl">
              {cash ? fmt.taka(expense) : '—'}
            </p>
          </div>
          <div className="bg-[#EBF0FA]/50 px-3 py-4 text-center sm:px-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2A468E]">
              {t('নিট', 'Net')}
            </p>
            <p
              className={`font-display mt-1.5 text-lg font-bold leading-none tabular-nums sm:text-xl ${
                net < 0 ? 'text-[#C92A2A]' : 'text-[#2A468E]'
              }`}
            >
              {cash ? `${net < 0 ? '−' : '+'}${fmt.taka(Math.abs(net))}` : '—'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-soft px-4 py-2 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#2A468E]"
              aria-hidden="true"
            />
            {t('মোট আয় − মোট ব্যয়', 'Total income − total expense')}
          </span>
          <Link to="/finance/cashflow" className="font-semibold text-[#2A468E] hover:text-[#1E3570]">
            {t('ক্যাশফ্লো দেখুন', 'See cashflow')}
          </Link>
        </div>
      </section>

      {/* filter tabs */}
      <div
        className="mt-4 flex gap-1.5 rounded-full border border-border bg-surface-raised p-1 md:inline-flex"
        role="group"
        aria-label={t('এন্ট্রির ধরন ফিল্টার', 'Entry type filter')}
      >
        {filters.map(({ key, label }) => {
          const active = filter === key
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={`flex-1 cursor-pointer rounded-full px-4 py-1.5 text-sm transition-colors md:flex-none ${
                active
                  ? 'bg-[#2A468E] font-semibold text-white'
                  : 'font-medium text-ink-muted hover:text-[#2A468E]'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* entries */}
      <section className="mt-4" aria-label={t('এন্ট্রির তালিকা', 'Entry list')}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink">
            {t('এই মাসের এন্ট্রি', 'This month’s entries')}
          </h2>
          <span className="text-xs font-medium text-ink-faint tabular-nums">
            {t(
              `${fmt.digits(filtered.length)}টি এন্ট্রি`,
              `${fmt.digits(filtered.length)} ${filtered.length === 1 ? 'entry' : 'entries'}`,
            )}
          </span>
        </div>

        {loading ? (
          <div
            className="mt-2 divide-y divide-border rounded-[12px] border border-border bg-surface-raised"
            aria-hidden="true"
          >
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            className="mt-2"
            icon={<WalletIcon />}
            title={t('কোনো এন্ট্রি নেই', 'No entries')}
            caption={t(
              'এই মাসে আয় বা ব্যয়ের কোনো হিসাব যোগ করা হয়নি।',
              'No income or expense has been added for this month.',
            )}
            actionLabel={t('নতুন এন্ট্রি যোগ করুন', 'Add a new entry')}
            onAction={() => navigate('/finance/add')}
          />
        ) : (
          <div className="mt-2 divide-y divide-border overflow-hidden rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
            {groups.map(([date, rows]) => (
              <div key={date}>
                <div className="flex items-center bg-[#EBF0FA]/50 px-4 py-2 text-xs font-semibold text-ink-muted">
                  <span>{dayMonth(date)}</span>
                </div>

                {rows.map((entry) => {
                  const isIncome = entry.kind === 'income'
                  const title = entry.note ?? categoryLabel(entry.category)
                  return (
                    <div key={entry.id} className="flex items-start gap-3 p-4">
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isIncome
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FEF2F2] text-[#C92A2A]'
                        }`}
                      >
                        {isIncome ? <ArrowUpIcon /> : <ArrowDownIcon />}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">
                          {title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              isIncome
                                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isIncome ? 'bg-[#047857]' : 'bg-[#C92A2A]'
                              }`}
                              aria-hidden="true"
                            />
                            {isIncome ? t('আয়', 'Income') : t('ব্যয়', 'Expense')}
                          </span>
                          <span className="ml-1.5 tabular-nums">
                            {categoryLabel(entry.category)} · {dayMonth(entry.date)}
                          </span>
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            isIncome ? 'text-[#047857]' : 'text-[#C92A2A]'
                          }`}
                        >
                          {isIncome ? '+' : '−'}
                          {fmt.taka(entry.amount)}
                        </p>
                      </div>

                      {entry.id.startsWith('ledger-') ? (
                        // কালেকশন এন্ট্রি display-only — কালেকশন পেজ থেকে ম্যানেজ হয়
                        <span className="w-8 shrink-0" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-[#FEF2F2] hover:text-[#C92A2A]"
                          aria-label={t(`${title} মুছুন`, `Delete ${title}`)}
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* delete confirm sheet — role=dialog via Sheet */}
      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        ariaLabel={t('এন্ট্রি মুছে ফেলার নিশ্চিতকরণ', 'Confirm deleting the entry')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <TrashIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('এই এন্ট্রি মুছবেন?', 'Delete this entry?')}
            </h2>
            <p className="text-sm text-ink-muted tabular-nums">
              {deleteTarget
                ? t(
                    `${deleteTarget.note ?? categoryLabel(deleteTarget.category)} · ${fmt.taka(deleteTarget.amount)}। `,
                    `${deleteTarget.note ?? categoryLabel(deleteTarget.category)} · ${fmt.taka(deleteTarget.amount)}. `,
                  )
                : ''}
              {t(
                'এই এন্ট্রি স্থায়ীভাবে মুছে যাবে।',
                'This entry will be permanently deleted.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={deleting}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <TrashIcon />
            {t('মুছে ফেলুন', 'Delete')}
          </button>
        </div>
      </Sheet>
    </>
  )
}
