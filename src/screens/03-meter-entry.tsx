import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '../components/Button'
import ErrorState, { loadErrorCopy } from '../components/ErrorState'
import MonthSelect from '../components/MonthSelect'
import PageHeader from '../components/PageHeader'
import Sheet from '../components/Sheet'
import { useRepository } from '../app/repository'
import { cn } from '../lib/cn'
import {
  monthTenantByRoom,
  occupiedRoomsInMonth,
  toTenancies,
  type Tenancy,
} from '../lib/engine'
import { asciiDigits } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { isMonthKey, monthPickerOptions } from '../lib/screen-month'
import { addMonths, currentMonth } from '../lib/view'
import type { MeterEntry, Property, PropertyRole, Room } from '../lib/types'

/**
 * 03 — মিটার রিডিং. Monthly cycle step 1: per-room electricity + one building
 * water meter for the cycle month the owner picks.
 *
 * - The picker offers every month with data plus the trailing 12 months; the
 *   opening month is repository.getActiveMonth() (the draft month) unless
 *   ?month= asks for another one.
 * - previous readings auto-fill from the earlier month's saved `current` and
 *   stay editable (move-in reading, or a chain gap after a vacant month).
 * - A month that already has papers is READ-ONLY: nothing is recalculated and
 *   calculatePapers is never called for it.
 * - Rows are the rooms occupied DURING the month (tenancy intervals); a room
 *   vacant that month gets no meter and no bill. Negative readings are rejected
 *   inline BEFORE save (handoff §10).
 */

interface RoomDraft {
  previous: string
  current: string
  isReset: boolean
  touched: boolean
}

const EMPTY_DRAFT: RoomDraft = { previous: '', current: '', isReset: false, touched: false }

function WarnIcon() {
  return (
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
      <path d="M12 3 1 21h22L12 3z" />
      <path d="M12 10v5" />
      <path d="M12 18h.01" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg
      className="mt-0.5 shrink-0 text-info"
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
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

export default function MeterEntry() {
  const repo = useRepository()
  const navigate = useNavigate()
  const { t, fmt } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  /** the load itself failed — the page shows ErrorState, never a stuck skeleton */
  const [loadError, setLoadError] = useState(false)
  /** bump to re-run both load effects — the retry button */
  const [reloadKey, setReloadKey] = useState(0)

  const [month, setMonth] = useState('')
  const [monthOptions, setMonthOptions] = useState<string[]>([])
  const [property, setProperty] = useState<Property | null>(null)
  const [role, setRole] = useState<PropertyRole | null>(null)
  const [rooms, setRooms] = useState<Room[]>([])
  const [tenancies, setTenancies] = useState<Tenancy[]>([])
  const [hasPapers, setHasPapers] = useState(false)
  const [monthHasPayments, setMonthHasPayments] = useState(false)
  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)

  const [drafts, setDrafts] = useState<Record<string, RoomDraft>>({})
  const [waterPrevious, setWaterPrevious] = useState('')
  const [waterCurrent, setWaterCurrent] = useState('')
  const [waterTouched, setWaterTouched] = useState(false)
  const [rate, setRate] = useState('')
  const [waste, setWaste] = useState('')

  // Opening month + picker options + property/rooms/tenancies (once).
  useEffect(() => {
    let alive = true
    setLoadError(false)
    setLoading(true)
    ;(async () => {
      const requested = searchParams.get('month')
      const [activeMonth, prop, myRole, roomList, tenantList, dataMonths] =
        await Promise.all([
          repo.getActiveMonth(),
          repo.getProperty(),
          repo.getMyRole(),
          repo.listRooms(),
          repo.listTenants(),
          repo.listDataMonths(),
        ])
      if (!alive) return
      setProperty(prop)
      setRole(myRole)
      setRooms(roomList)
      setTenancies(toTenancies(tenantList))
      setMonthOptions(monthPickerOptions(dataMonths, currentMonth()))
      setMonth(isMonthKey(requested) ? requested : activeMonth)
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

  // Selected month: load its saved draft (or open an empty one) + its papers.
  useEffect(() => {
    if (!month) return
    let alive = true
    setLoading(true)
    setLoadError(false)
    setSaved(false)
    setFormError(null)
    ;(async () => {
      const [entry, bills, lastKnown] = await Promise.all([
        repo.getMeterEntry(month),
        repo.listBills(month),
        repo.getLastKnownReadings(month),
      ])
      if (!alive) return

      const nextDrafts: Record<string, RoomDraft> = {}
      const draftMonth = bills.length === 0
      for (const room of rooms) {
        const row = entry?.rooms.find((item) => item.roomId === room.id)
        const previous = row
          ? String(row.previous)
          : String(lastKnown.rooms.get(room.id) ?? 0)
        // ড্রাফট মাসে বর্তমান == পূর্ববর্তী (০ ব্যবহৃত) মানে আসল রিডিং এখনো দেওয়া হয়নি —
        // ক্ষেত্র ফাঁকা দেখাই যেন ওনার ক্লিক করে নিজে লেখেন।
        const current = row
          ? draftMonth && row.current === row.previous
            ? ''
            : String(row.current)
          : ''
        nextDrafts[room.id] = {
          previous,
          current,
          isReset: Boolean(row?.isReset),
          touched: false,
        }
      }

      setDrafts(nextDrafts)
      setWaterPrevious(
        entry ? String(entry.water.previous) : String(lastKnown.water),
      )
      setWaterCurrent(
        entry
          ? bills.length === 0 &&
            Number(entry.water.current) === Number(entry.water.previous)
            ? ''
            : String(entry.water.current)
          : '',
      )
      setWaterTouched(false)
      setHasPapers(bills.length > 0)
      setMonthHasPayments(bills.some((b) => b.paidAmount > 0))
      setUnlockError(null)
      setRate(String(property?.electricityRate ?? 0))
      setWaste(String(property?.wasteFee ?? 0))
      setLoading(false)
    })().catch(() => {
      if (!alive) return
      setLoadError(true)
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [repo, month, rooms, tenancies, property, reloadKey])

  /** Papers exist → the month is a finished preview, never a draft again. */
  const readOnly = hasPapers

  const sortedRooms = useMemo(
    () =>
      [...rooms].sort((a, b) =>
        asciiDigits(a.number).localeCompare(asciiDigits(b.number), undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      ),
    [rooms],
  )

  const monthTenants = useMemo(
    () => monthTenantByRoom(tenancies, month),
    [tenancies, month],
  )
  const occupiedRooms = useMemo(
    () => occupiedRoomsInMonth(sortedRooms, tenancies, month),
    [sortedRooms, tenancies, month],
  )

  const vacantNumbers = useMemo(() => {
    const occupied = new Set(occupiedRooms.map((room) => room.id))
    return sortedRooms
      .filter((room) => !occupied.has(room.id))
      .map((room) => fmt.digits(room.number))
  }, [sortedRooms, occupiedRooms, fmt])

  const electricityRows = useMemo(
    () =>
      sortedRooms.map((room) => {
        const draft = drafts[room.id] ?? EMPTY_DRAFT
        const previous =
          draft.previous === '' ? Number.NaN : Number(draft.previous)
        const current =
          draft.current === '' ? Number.NaN : Number(draft.current)
        const previousValid =
          draft.previous !== '' && !Number.isNaN(previous) && previous >= 0
        const currentValid =
          draft.current !== '' && !Number.isNaN(current) && current >= 0
        const valid =
          previousValid &&
          currentValid &&
          (draft.isReset || current >= previous)

        let error: string | null = null
        if (!previousValid)
          error = t(
            'পূর্বের রিডিং ০ বা তার বেশি হতে হবে',
            'Previous reading must be 0 or more',
          )
        else if (draft.current === '')
          error = t('বর্তমান রিডিং লিখুন', 'Enter the current reading')
        else if (Number.isNaN(current) || current < 0)
          error = t(
            'বর্তমান রিডিং ০ বা তার বেশি হতে হবে',
            'Current reading must be 0 or more',
          )
        else if (!draft.isReset && current < previous)
          error = t(
            'বর্তমান রিডিং পূর্বের চেয়ে কম',
            'Current reading is lower than the previous one',
          )

        return {
          room,
          tenant: monthTenants.get(room.id),
          occupied: monthTenants.has(room.id),
          draft,
          valid,
          error,
          showError: !valid && draft.touched,
          used: valid ? (draft.isReset ? current : current - previous) : null,
        }
      }),
    [sortedRooms, drafts, monthTenants, t],
  )

  const waterPreviousNumber =
    waterPrevious === '' ? Number.NaN : Number(waterPrevious)
  const waterCurrentNumber =
    waterCurrent === '' ? Number.NaN : Number(waterCurrent)
  const waterPreviousValid =
    waterPrevious !== '' &&
    !Number.isNaN(waterPreviousNumber) &&
    waterPreviousNumber >= 0
  const waterValid =
    waterPreviousValid &&
    waterCurrent !== '' &&
    !Number.isNaN(waterCurrentNumber) &&
    waterCurrentNumber >= waterPreviousNumber
  const waterError = !waterPreviousValid
    ? t('পূর্বের রিডিং ০ বা তার বেশি হতে হবে', 'Previous reading must be 0 or more')
    : waterCurrent === ''
      ? t('বর্তমান রিডিং লিখুন', 'Enter the current reading')
      : t(
          'বর্তমান রিডিং পূর্বের চেয়ে কম',
          'Current reading is lower than the previous one',
        )
  const waterShowError = !waterValid && waterTouched

  const rateValue = Number(rate)
  const wasteValue = Number(waste)
  const rateValid = rate !== '' && !Number.isNaN(rateValue) && rateValue > 0
  const wasteValid =
    waste !== '' && !Number.isNaN(wasteValue) && wasteValue >= 0

  const allValid =
    rateValid &&
    wasteValid &&
    waterValid &&
    electricityRows.every((row) => row.valid)

  const nextMonth = month ? addMonths(month, 1) : ''
  const canStartNextMonth =
    readOnly && nextMonth !== '' && nextMonth <= currentMonth()

  const markAllTouched = () => {
    setDrafts((prev) => {
      const next: Record<string, RoomDraft> = {}
      for (const [id, draft] of Object.entries(prev))
        next[id] = { ...draft, touched: true }
      return next
    })
    setWaterTouched(true)
  }

  const buildEntry = (): MeterEntry => ({
    month,
    // সব রুমের রিডিং ক্যারি করা হয় — খালি রুমও (চেইন ভাঙবে না), বিল শুধু ভাড়া-থাকা রুমেই হয়।
    rooms: sortedRooms.map((room) => {
      const draft = drafts[room.id]
      const previous = Number(draft?.previous || 0)
      // ফাঁকা বর্তমান → পূর্ববর্তীই বসে (usage ০), চেইন ভাঙে না।
      const current =
        draft?.current === '' || draft?.current === undefined
          ? previous
          : Number(draft.current)
      return {
        roomId: room.id,
        roomNumber: room.number,
        tenantName: monthTenants.get(room.id)?.name,
        previous,
        current,
        ...(draft?.isReset ? { isReset: true } : {}),
      }
    }),
    water: {
      previous: Number(waterPrevious || 0),
      current:
        waterCurrent === '' ? Number(waterPrevious || 0) : Number(waterCurrent),
    },
  })

  const persistDraft = async () => {
    await repo.updateProperty({
      electricityRate: rateValue,
      wasteFee: wasteValue,
    })
    await repo.saveMeterEntry(month, buildEntry())
  }

  const selectMonth = (next: string) => {
    if (!next || next === month) return
    setSearchParams({ month: next }, { replace: true })
    setMonth(next)
  }

  const confirmUnlock = async () => {
    setUnlocking(true)
    setUnlockError(null)
    try {
      await repo.unlockMonthBills(month)
      setUnlockOpen(false)
      setReloadKey((value) => value + 1)
    } catch (err) {
      const code = err instanceof Error ? err.message : ''
      setUnlockError(
        code === 'MONTH_HAS_PAYMENTS'
          ? t(
              'পেমেন্ট এন্ট্রি আছে — আগে পেমেন্ট বাতিল করুন বা সমন্বয় ব্যবহার করুন।',
              'Payments exist — void the payments first or use adjustments.',
            )
          : t(
              'বিল আনলক করা যায়নি। আবার চেষ্টা করুন।',
              'Could not unlock the bills. Please try again.',
            ),
      )
    } finally {
      setUnlocking(false)
    }
  }

  const onSaveDraft = async () => {
    setFormError(null)
    // আংশিক সেভ: যা দেওয়া আছে তাই জমা হবে — ফাঁকা বর্তমান থাকলে পূর্ববর্তীই থাকবে।
    // পূর্ণ validation শুধু 'বিল হিসাব করুন'-এ।
    setBusy(true)
    try {
      await persistDraft()
      setSaved(true)
    } catch {
      setFormError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      )
    } finally {
      setBusy(false)
    }
  }

  const onPrimary = async () => {
    setFormError(null)
    // A month that already has papers is a preview: never recalculate it.
    if (readOnly) {
      navigate(`/bills/preview?month=${month}`)
      return
    }
    if (!allValid) {
      markAllTouched()
      return
    }
    setBusy(true)
    try {
      await persistDraft()
      await repo.calculatePapers(month)
      navigate(`/bills/preview?month=${month}`)
    } catch {
      setFormError(
        t(
          'বিল হিসাব করা যায়নি। আবার চেষ্টা করুন।',
          'Could not calculate the bills. Please try again.',
        ),
      )
      setBusy(false)
    }
  }

  if (loadError) {
    return (
      <>
        <PageHeader
          title={t('মিটার রিডিং', 'Meter reading')}
          backTo="/"
        />
        <div className="mt-4">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      </>
    )
  }

  if (loading || !property || !month) {
    return (
      <>
        <PageHeader
          title={t('মিটার রিডিং', 'Meter reading')}
          subtitle={t('লোড হচ্ছে…', 'Loading…')}
          backTo="/"
        />
        <div aria-busy="true" aria-label={t('লোড হচ্ছে', 'Loading')}>
          <div
            className="mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
            aria-hidden="true"
          >
            <div className="flex items-center justify-between px-5 py-4">
              <div className="skeleton h-4 w-32" />
              <div className="skeleton h-3 w-24" />
            </div>
            {[0, 1, 2, 3, 4].map((index) => (
              <div
                key={index}
                className="flex items-center gap-3 border-t border-border px-5 py-3.5"
                aria-hidden="true"
              >
                <div className="skeleton h-4 w-12" />
                <div className="skeleton h-4 w-28 max-w-[40%] flex-1" />
                <div className="skeleton h-4 w-4 flex-1" />
                <div className="skeleton h-9 w-24" />
                <div className="skeleton h-4 w-12" />
              </div>
            ))}
          </div>
          <div
            className="mt-4 rounded-card border border-border bg-surface-raised px-5 py-4"
            aria-hidden="true"
          >
            <div className="skeleton h-4 w-48" />
            <div className="skeleton mt-3 h-3 w-64 max-w-full" />
          </div>
          <div className="mt-5 flex gap-3" aria-hidden="true">
            <div className="skeleton h-10 w-28" />
            <div className="skeleton h-10 w-32" />
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('মিটার রিডিং', 'Meter reading')}
        subtitle={`${property.name} · ${readOnly ? t('হিসাব হয়েছে', 'Calculated') : t('খসড়া', 'Draft')} ${fmt.month(month)}`}
        backTo="/"
        action={
          <MonthSelect
            className="ml-auto"
            value={month}
            months={monthOptions}
            onChange={selectMonth}
            align="right"
          />
        }
      />

      {readOnly ? (
        <div className="mt-4 flex flex-col gap-3 rounded-card border border-[#8CC3DD] bg-[#EDF7FC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <LockIcon />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                {t(
                  'এই মাসের বিল ইতিমধ্যে হিসাব হয়েছে — বদলানো যাবে না',
                  "This month's bill is already calculated — it cannot be changed",
                )}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                {monthHasPayments
                  ? t(
                      'পেমেন্ট এন্ট্রি আছে — আগে পেমেন্ট বাতিল করুন বা সমন্বয় ব্যবহার করুন।',
                      'Payments exist — void payments first or use adjustments.',
                    )
                  : t(
                      'রিডিং শুধু দেখার জন্য। নতুন মাসের রিডিং দিতে পরের মাসের খসড়া শুরু করুন।',
                      'Readings are view-only. Start next month’s draft to enter new readings.',
                    )}
              </p>
            </div>
          </div>
          {role === 'owner' && !monthHasPayments ? (
            <Button
              variant="secondary"
              onClick={() => {
                setUnlockError(null)
                setUnlockOpen(true)
              }}
              className="shrink-0"
            >
              {t('আনলক করে ঠিক করুন', 'Unlock & edit')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <section
        className="mt-4 overflow-hidden rounded-card border border-border bg-surface-raised"
        aria-label={t('বিদ্যুৎ সাব-মিটার', 'Electricity sub-meters')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-ink">
              {t('বিদ্যুৎ সাব-মিটার', 'Electricity sub-meters')}
            </h2>
            <span className="rounded-full border border-[#8CC3DD] bg-[#EBF0FA] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#2A468E]">
              {`${fmt.digits(occupiedRooms.length)}/${fmt.digits(sortedRooms.length)}`}
            </span>
          </div>
          <span className="text-right text-xs text-ink-faint">
            {readOnly
              ? t('হিসাব হয়ে যাওয়া মাস', 'A month already calculated')
              : t(
                  'পূর্বের রিডিং আগের মাস থেকে বসেছে — দরকার হলে বদলাতে পারবেন',
                  'Previous reading is filled in from last month — change it if you need to',
                )}
          </span>
        </div>

        <div className="hidden border-t border-border bg-surface-soft px-5 py-2.5 lg:grid lg:grid-cols-[4.5rem_minmax(0,1fr)_7rem_8rem_5rem] lg:gap-3">
          <p className="text-xs font-semibold text-ink">{t('রুম', 'Room')}</p>
          <p className="text-xs font-semibold text-ink">{t('নাম', 'Name')}</p>
          <p className="text-right text-xs font-semibold text-ink-muted">
            {t('পূর্ববর্তী', 'Previous')}
          </p>
          <p className="text-right text-xs font-semibold text-ink-muted">
            {t('বর্তমান', 'Current')}
          </p>
          <p className="text-right text-xs font-semibold text-ink">
            {t('ব্যবহৃত', 'Used')}
          </p>
        </div>

        <div className="divide-y divide-border">
          {electricityRows.map(
            ({
              room,
              tenant,
              occupied,
              draft,
              valid,
              error,
              showError,
              used,
            }) => (
              <div key={room.id} className="px-5 py-3.5">
                <div className="grid grid-cols-[minmax(0,1fr)_5.25rem_5.25rem_2.25rem] items-center gap-2 lg:grid-cols-[4.5rem_minmax(0,1fr)_7rem_8rem_5rem] lg:gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      <span className="inline-flex items-center justify-center rounded-md border border-[#8CC3DD]/60 bg-[#EBF0FA] px-2 py-0.5 text-xs font-bold tabular-nums text-[#2A468E]">
                        {fmt.digits(room.number)}
                      </span>
                      {!occupied ? (
                        <span className="ml-1.5 rounded-pill border border-border bg-surface-soft px-1.5 py-0.5 text-[10px] font-medium text-ink-faint">
                          {t('খালি', 'Vacant')}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-faint lg:hidden">
                      {tenant?.name ?? t('খালি', 'Vacant')}
                    </p>
                  </div>
                  <p className="hidden truncate text-sm text-ink lg:block">
                    {tenant?.name ?? t('খালি', 'Vacant')}
                  </p>
                  <div>
                    <label
                      htmlFor={`prev-${room.id}`}
                      className="block text-[10px] text-ink-faint lg:hidden"
                    >
                      {t('পূর্ববর্তী', 'Previous')}
                    </label>
                    <input
                      id={`prev-${room.id}`}
                      type="number"
                      inputMode="numeric"
                      disabled={readOnly}
                      value={draft.previous}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [room.id]: {
                            ...prev[room.id],
                            previous: event.target.value,
                            touched: true,
                          },
                        }))
                      }
                      className={cn(
                        'w-full min-w-0 rounded-input border bg-surface-raised px-1.5 py-2 text-right text-sm font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted lg:px-3 lg:text-md',
                        showError && !valid ? 'border-danger' : 'border-border',
                      )}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`curr-${room.id}`}
                      className="block text-[10px] text-ink-faint lg:hidden"
                    >
                      {t('বর্তমান', 'Current')}
                    </label>
                    <input
                      id={`curr-${room.id}`}
                      type="number"
                      inputMode="numeric"
                      disabled={readOnly}
                      value={draft.current}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [room.id]: {
                            ...prev[room.id],
                            current: event.target.value,
                            touched: true,
                          },
                        }))
                      }
                      className={cn(
                        'w-full min-w-0 rounded-input border bg-surface-raised px-1.5 py-2 text-right text-sm font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted lg:px-3 lg:text-md',
                        showError ? 'border-danger' : 'border-border',
                      )}
                    />
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-ink-faint lg:hidden">
                      {t('ব্যবহৃত', 'Used')}
                    </p>
                    <p
                      className={cn(
                        'text-sm font-semibold',
                        valid ? 'text-ink' : 'text-danger',
                      )}
                    >
                      {used === null ? '—' : fmt.number(used)}
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={draft.isReset}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [room.id]: {
                            ...(prev[room.id] ?? EMPTY_DRAFT),
                            isReset: event.target.checked,
                            touched: true,
                          },
                        }))
                      }
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span>{t('মিটার বদলানো / রিসেট', 'Meter reset')}</span>
                  </label>
                  {draft.isReset ? (
                    <span className="text-[11px] font-medium text-info">
                      {t('নতুন মিটার: ০ থেকে হিসাব হবে', 'New meter: usage = current reading')}
                    </span>
                  ) : null}
                </div>
                {showError && error ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
                    <WarnIcon />
                    {error}
                  </p>
                ) : null}
              </div>
            ),
          )}
          {electricityRows.length === 0 ? (
            <p className="px-5 py-4 text-sm text-ink-muted">
              {t(
                'এই মাসে কোনো রুম ভাড়া ছিল না — কারও সাব-মিটার নেই।',
                'No room was rented this month — no sub-meters.',
              )}
            </p>
          ) : null}
        </div>

        <p className="border-t border-border px-5 py-3 text-xs text-ink-faint">
          {`${t('রুম', 'Rooms')} ${vacantNumbers.join(', ') || '—'} ${t(
            'এই মাসে খালি — বিল হবে না, তবে রিডিং দিয়ে রাখলে চেইন ঠিক থাকবে।',
            'are vacant this month — no bill, but entering a reading keeps the chain intact.',
          )}`}
        </p>
      </section>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 md:items-stretch">
        <section
          className="flex flex-col rounded-card border border-[#8CC3DD] bg-[#EDF7FC]/45 px-5 py-4"
          aria-label={t('পানি মেইন মিটার', 'Water main meter')}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">
              {t('পানি · মেইন মিটার', 'Water · main meter')}
            </h2>
            <span className="rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B6992]">
              {t('÷ (ভাড়াটে + ১)', '÷ (occupied + 1)')}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            {/* The divisor is the rooms OCCUPIED DURING this month + 1 (the
                engine's rule) — never the total room count. occupiedRooms is
                the same list the engine bills from, so the caption and the
                bill always agree. */}
            {`${fmt.digits(occupiedRooms.length)}${t(
              'টি ভাড়া থাকা রুম + ১ দিয়ে ভাগ হয়। খালি রুম বাদ।',
              ' rented rooms + 1. Vacant rooms are excluded.',
            )}`}
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <label
                htmlFor="water-prev"
                className="block text-xs font-medium text-ink-muted"
              >
                {t('পূর্ববর্তী', 'Previous')}
              </label>
              <input
                id="water-prev"
                type="number"
                inputMode="numeric"
                disabled={readOnly}
                value={waterPrevious}
                onChange={(event) => {
                  setWaterPrevious(event.target.value)
                  setWaterTouched(true)
                }}
                className={cn(
                  'mt-1 w-28 rounded-input border bg-surface-raised px-3 py-2 text-right text-md font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted',
                  waterShowError && !waterPreviousValid
                    ? 'border-danger'
                    : 'border-border',
                )}
              />
            </div>
            <div>
              <label
                htmlFor="water-curr"
                className="block text-xs font-medium text-ink-muted"
              >
                {t('বর্তমান', 'Current')}
              </label>
              <input
                id="water-curr"
                type="number"
                inputMode="numeric"
                disabled={readOnly}
                value={waterCurrent}
                onChange={(event) => {
                  setWaterCurrent(event.target.value)
                  setWaterTouched(true)
                }}
                className={cn(
                  'mt-1 w-28 rounded-input border bg-surface-raised px-3 py-2 text-right text-md font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted',
                  waterShowError ? 'border-danger' : 'border-border',
                )}
              />
            </div>
            <div>
              <p className="text-xs text-ink-faint">{t('ব্যবহৃত', 'Used')}</p>
              <p
                className={cn(
                  'mt-1 text-lg font-semibold tabular-nums',
                  waterValid ? 'text-ink' : 'text-danger',
                )}
              >
                {waterValid
                  ? fmt.number(waterCurrentNumber - waterPreviousNumber)
                  : '—'}
              </p>
            </div>
            {waterShowError ? (
              <p className="flex basis-full items-center gap-1.5 text-xs text-danger">
                <WarnIcon />
                {waterError}
              </p>
            ) : null}
          </div>
        </section>

        <section
          className="flex flex-col rounded-card border border-border bg-surface-raised px-5 py-4"
          aria-label={t('রেট ও ফি', 'Rate & fee')}
        >
          <h2 className="text-base font-semibold text-ink">
            {t('রেট ও ফি', 'Rate & fee')}
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {readOnly
              ? t(
                  'এই মাসের কাগজ তৈরি হয়ে গেছে — রেট বদলালে পরের মাসের হিসাবে বসবে।',
                  "This month's slips are already made — a new rate applies to next month's calculation.",
                )
              : t(
                  'বদলালে এই মাসের বিল হিসাবের সময় এই রেট বসবে।',
                  "This rate is used when this month's bill is calculated.",
                )}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="prop-rate"
                className="mb-1 block text-xs font-medium text-ink-muted"
              >
                {t('বিদ্যুৎ (৳/ইউনিট)', 'Electricity (৳/unit)')}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-ink-faint">
                  ৳
                </span>
                <input
                  id="prop-rate"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  disabled={readOnly}
                  value={rate}
                  onChange={(event) => setRate(event.target.value)}
                  className={cn(
                    'w-full rounded-input border bg-surface-raised py-2 pl-8 pr-3 text-md font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted',
                    rateValid ? 'border-border' : 'border-danger',
                  )}
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="prop-waste"
                className="mb-1 block text-xs font-medium text-ink-muted"
              >
                {t('ওয়েস্ট (৳/রুম)', 'Waste (৳/room)')}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-ink-faint">
                  ৳
                </span>
                <input
                  id="prop-waste"
                  type="number"
                  inputMode="numeric"
                  disabled={readOnly}
                  value={waste}
                  onChange={(event) => setWaste(event.target.value)}
                  className={cn(
                    'w-full rounded-input border bg-surface-raised py-2 pl-8 pr-3 text-md font-medium text-ink outline-none focus:border-border-focus disabled:bg-surface-soft disabled:text-ink-muted',
                    wasteValid ? 'border-border' : 'border-danger',
                  )}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {formError ? (
        <p className="mt-3 text-sm text-danger">{formError}</p>
      ) : null}

      <div className="mt-5 flex flex-col-reverse gap-2 pb-1 sm:flex-row sm:items-center sm:justify-end">
        {readOnly ? (
          canStartNextMonth ? (
            <Button
              variant="secondary"
              onClick={() => selectMonth(nextMonth)}
              disabled={busy}
              className="w-full sm:w-auto"
            >
              {t('পরের মাসের খসড়া শুরু করুন', "Start next month's draft")}
            </Button>
          ) : null
        ) : (
          <Button
            variant="secondary"
            onClick={onSaveDraft}
            disabled={busy}
            className="w-full sm:w-auto"
          >
            {t('খসড়া সেভ করুন', 'Save draft')}
          </Button>
        )}
        <Button
          onClick={onPrimary}
          disabled={busy}
          className="w-full sm:w-auto"
        >
          {readOnly ? t('বিল দেখুন', 'View bill') : t('বিল হিসাব করুন', 'Calculate bill')}
        </Button>
      </div>
      <p className="mt-2 text-xs text-ink-faint sm:text-right">
        {readOnly
          ? t(
              'প্রিন্ট করতে বিল প্রিভিউতে যান। টাকা পরে লেজারে লেখা হবে।',
              'Go to the bill preview to print. Payments are recorded in the ledger later.',
            )
          : t(
              'বিল হিসাব করার পর প্রিন্ট করবেন। টাকা পরে লেজারে লেখা হবে।',
              'Print after calculating the bill. Payments are recorded in the ledger later.',
            )}
      </p>
      {saved ? (
        <p className="mt-1 text-xs text-success sm:text-right">
          {t('খসড়া সেভ হয়েছে।', 'Draft saved.')}
        </p>
      ) : null}

      <Sheet
        open={unlockOpen}
        onClose={() => setUnlockOpen(false)}
        ariaLabel={t('বিল আনলক করুন', 'Unlock bills')}
      >
        <div className="mt-4 flex items-start gap-3">
          <LockIcon />
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {t('আনলক করে ঠিক করুন', 'Unlock & edit')}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {t(
                `${fmt.month(month)} মাসের তৈরি করা বিল মুছে খসড়ায় ফেরত যাবে, যাতে মিটার রিডিং বা রেট ঠিক করে আবার বিল তৈরি করতে পারেন।`,
                `This removes the calculated slips for ${fmt.month(month)} and reopens the draft so you can fix meter readings or rates and recalculate.`,
              )}
            </p>
          </div>
        </div>
        {unlockError ? (
          <p className="mt-3 text-sm text-danger">{unlockError}</p>
        ) : null}
        <div className="mt-5 flex gap-3">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => setUnlockOpen(false)}
          >
            {t('বাতিল', 'Cancel')}
          </Button>
          <Button
            className="flex-1"
            disabled={unlocking}
            onClick={confirmUnlock}
          >
            {unlocking
              ? t('আনলক হচ্ছে…', 'Unlocking…')
              : t('নিশ্চিত করুন', 'Confirm unlock')}
          </Button>
        </div>
      </Sheet>
    </>
  )
}
