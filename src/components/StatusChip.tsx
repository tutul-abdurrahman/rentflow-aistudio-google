import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { useI18n, type I18n } from '../lib/i18n'

/**
 * RentFlow status chip — Cobalt-Ivory Design System.
 * Semantic mapping:
 * - paid: Emerald (#047857 / #ECFDF5) — paid / collected money ONLY
 * - partial: Warm Amber (#B45309 / #FFFBEB)
 * - due: Warm Amber (#B45309 / #FFFBEB)
 * - overdue: True Red (#C92A2A / #FEF2F2)
 * - loan / info: Cerulean (#0B6992 / #EDF7FC)
 */
export type StatusChipVariant =
  | 'paid'
  | 'partial'
  | 'due'
  | 'overdue'
  | 'loan'
  | 'info'

export interface StatusChipProps {
  variant: StatusChipVariant
  /** override the default label for the variant (the caller owns the string) */
  label?: string
  children?: ReactNode
  className?: string
}

const STYLES: Record<StatusChipVariant, string> = {
  paid: 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
  partial: 'border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  due: 'border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
  overdue: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
  loan: 'border border-[#8CC3DD] bg-[#EDF7FC] text-[#0B6992]',
  info: 'border border-[#8CC3DD] bg-[#EDF7FC] text-[#0B6992]',
}

const DOTS: Record<StatusChipVariant, string> = {
  paid: 'bg-[#047857]',
  partial: 'bg-[#B45309]',
  due: 'bg-[#B45309]',
  overdue: 'bg-[#C92A2A]',
  loan: 'bg-[#0B6992]',
  info: 'bg-[#0B6992]',
}

const LABELS: Record<StatusChipVariant, (t: I18n['t']) => string> = {
  paid: (t) => t('পরিশোধিত', 'Paid'),
  partial: (t) => t('আংশিক', 'Partial'),
  due: (t) => t('বাকি', 'Due'),
  overdue: (t) => t('বকেয়া', 'Overdue'),
  loan: (t) => t('লোন', 'Loan'),
  info: (t) => t('তথ্য', 'Info'),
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
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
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
