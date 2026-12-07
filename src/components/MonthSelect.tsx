import { useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { useI18n } from '../lib/i18n'
import { CalendarIcon, CheckIcon, ChevronDownIcon } from './Icons'

/**
 * RentFlow month dropdown — a compact alternative to the old month-picker
 * sheet. Trigger is styled exactly like the dashboard month pill; the panel is
 * a listbox anchored left/right. Not a modal: closes on option, Esc, or an
 * outside click and returns focus to the trigger.
 */
export interface MonthSelectProps {
  /** currently viewed month, 'YYYY-MM' */
  value: string
  /** selectable months, 'YYYY-MM' */
  months: string[]
  onChange: (month: string) => void
  /** panel anchor; mobile always anchors left and only sm+ honours 'right' */
  align?: 'left' | 'right'
  className?: string
}

const TRIGGER_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-pill border border-border bg-surface-raised px-3.5 py-2 text-sm font-semibold leading-none text-ink transition-colors hover:bg-surface-soft active:bg-primary-tint'

const PANEL_CLASS =
  'absolute z-30 mt-1 max-h-72 w-[min(16rem,calc(100vw-1.5rem))] overflow-y-auto rounded-card border border-border bg-surface-raised p-1.5 shadow-pop'

export default function MonthSelect({
  value,
  months,
  onChange,
  align = 'left',
  className,
}: MonthSelectProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const { t, fmt } = useI18n()

  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  const choose = (month: string) => {
    if (month !== value) onChange(month)
    close()
  }

  /** Selected month on top; the rest newest-first regardless of incoming order. */
  const ordered = [
    value,
    ...months
      .filter((month) => month !== value)
      .sort((a, b) => b.localeCompare(a)),
  ]

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={TRIGGER_CLASS}
        aria-label={t('মাস পরিবর্তন করুন', 'Change month')}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center justify-center text-ink-muted">
          <CalendarIcon size={16} />
        </span>
        <span className="leading-snug">{fmt.month(value)}</span>
        <span className="flex items-center justify-center text-ink-muted">
          <ChevronDownIcon size={16} />
        </span>
      </button>

      {open ? (
        <>
          {/* invisible backdrop catches outside clicks (z-20) */}
          <div
            className="fixed inset-0 z-20"
            aria-hidden="true"
            onClick={close}
          />

          <div
            role="listbox"
            aria-label={t('মাস', 'Month')}
            className={cn(
              PANEL_CLASS,
              align === 'right' ? 'right-0' : 'left-0',
            )}
          >
            {ordered.map((month) => {
              const isCurrent = month === value
              return (
                <button
                  key={month}
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  onClick={() => choose(month)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-button px-3 py-2 text-left text-sm',
                    isCurrent
                      ? 'bg-primary-tint font-semibold text-ink'
                      : 'font-medium text-ink-muted hover:bg-surface-soft',
                  )}
                >
                  <span>{fmt.month(month)}</span>
                  {isCurrent ? (
                    <CheckIcon size={14} className="shrink-0 text-primary" />
                  ) : null}
                </button>
              )
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}
