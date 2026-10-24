import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { useI18n, type I18n } from '../lib/i18n'

/**
 * RentFlow status chip — port of design-output/components/status-chip.html.
 * Tint background + small dot + label. Semantic mapping:
 * paid=green · partial=amber · due=amber tin+ink · overdue=vermillion · loan=teal.
 *
 * The default label comes from the variant (both languages live here). A
 * `label` prop or children override it — the caller owns that string, so it is
 * never translated twice.
 */
export type StatusChipVariant = 'paid' | 'partial' | 'due' | 'overdue' | 'loan'

export interface StatusChipProps {
  variant: StatusChipVariant
  /** override the default label for the variant (the caller owns the string) */
  label?: string
  children?: ReactNode
  className?: string
}

const STYLES: Record<StatusChipVariant, string> = {
  paid: 'bg-success-tint text-success',
  partial: 'bg-warning-tint text-warning',
  due: 'bg-warning-tint text-ink',
  overdue: 'bg-danger-tint text-danger',
  loan: 'bg-info-tint text-info',
}

const DOTS: Record<StatusChipVariant, string> = {
  paid: 'bg-success',
  partial: 'bg-warning',
  due: 'bg-warning',
  overdue: 'bg-danger',
  loan: 'bg-info',
}

const LABELS: Record<StatusChipVariant, (t: I18n['t']) => string> = {
  paid: (t) => t('পরিশোধিত', 'Paid'),
  partial: (t) => t('আংশিক', 'Partial'),
  due: (t) => t('বাকি', 'Due'),
  overdue: (t) => t('বকেয়া', 'Overdue'),
  loan: (t) => t('লোন', 'Loan'),
}

export default function StatusChip({
  variant,
  label,
  children,
  className,
}: StatusChipProps) {
  const { t } = useI18n()

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill px-2 py-0.5 text-xs font-medium',
        STYLES[variant],
        className,
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full', DOTS[variant])}
        aria-hidden="true"
      />
      {children ?? label ?? LABELS[variant](t)}
    </span>
  )
}
