import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * RentFlow KPI card — Cobalt-Ivory Design System.
 * Supports optional semantic `tone` ('default' | 'paid' | 'due' | 'info' | 'accent')
 * while keeping backward compatibility with all existing callers.
 */
export type KpiTrendTone = 'warning' | 'success' | 'danger' | 'muted';
export type KpiCardTone = 'default' | 'paid' | 'due' | 'info' | 'accent';

export interface KpiTrend {
  text: string;
  tone?: KpiTrendTone;
  /** inline 14px stroke svg */
  icon?: ReactNode;
}

export interface KpiCardProps {
  label: string;
  /** preformatted display string, e.g. fmt.taka(52800) — the screen formats it */
  value: string;
  /** plain muted context line (use when there is no trend) */
  context?: string;
  trend?: KpiTrend;
  tone?: KpiCardTone;
  className?: string;
}

const TONES: Record<KpiTrendTone, string> = {
  warning: 'text-[#B45309]',
  success: 'text-[#047857]',
  danger: 'text-[#C92A2A]',
  muted: 'text-ink-muted',
};

const CARD_TONES: Record<KpiCardTone, { card: string; label: string; value: string }> = {
  default: {
    card: 'border-border bg-surface-raised',
    label: 'text-ink-faint',
    value: 'text-ink',
  },
  paid: {
    card: 'border-[#A7F3D0] bg-[#ECFDF5]',
    label: 'text-[#047857]',
    value: 'text-[#047857]',
  },
  due: {
    card: 'border-[#FCA5A5] bg-[#FEF2F2]',
    label: 'text-[#C92A2A]',
    value: 'text-[#C92A2A]',
  },
  info: {
    card: 'border-[#8CC3DD] bg-[#EDF7FC]',
    label: 'text-[#0B6992]',
    value: 'text-[#0B6992]',
  },
  accent: {
    card: 'border-[#D7DD7E] bg-[#F6F8D4]',
    label: 'text-[#565E0E]',
    value: 'text-[#18264E]',
  },
};

export default function KpiCard({
  label,
  value,
  context,
  trend,
  tone = 'default',
  className,
}: KpiCardProps) {
  const style = CARD_TONES[tone];

  return (
    <div
      className={cn(
        'rounded-[12px] border p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]',
        style.card,
        className,
      )}
    >
      <p className={cn('text-xs font-semibold uppercase tracking-wide', style.label)}>
        {label}
      </p>
      <p className={cn('font-display mt-1.5 text-2xl font-bold tabular-nums', style.value)}>
        {value}
      </p>
      {trend ? (
        <p
          className={cn(
            'mt-1 flex items-center gap-1 text-xs font-medium',
            TONES[trend.tone ?? 'muted'],
          )}
        >
          {trend.icon}
          {trend.text}
        </p>
      ) : context ? (
        <p className="mt-1 text-xs text-ink-muted">{context}</p>
      ) : null}
    </div>
  );
}
