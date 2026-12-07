import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * RentFlow buttons — tactile two-stop elevation with hover lift and crisp contrast.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** fills the column: `w-full` (phone CTAs) */
  fullWidth?: boolean;
  /** inline SVG before the label (icon uses stroke-width 1.8, currentColor) */
  leadingIcon?: ReactNode;
}

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-button px-5 py-3 text-base font-semibold transition-all duration-150 cursor-pointer disabled:cursor-not-allowed';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border border-[#095E54] bg-gradient-to-b from-[#118B7C] to-[#0B6A5F] text-white shadow-[0_2px_0_0_#074C44,0_6px_14px_-4px_rgba(13,122,109,0.42)] hover:-translate-y-px hover:brightness-105 active:translate-y-0 active:shadow-none disabled:translate-y-0 disabled:border-transparent disabled:bg-none disabled:bg-primary-disabled disabled:text-white/80 disabled:shadow-none',
  secondary:
    'border border-border-strong bg-surface-raised text-ink shadow-[0_1px_2px_rgba(18,32,42,0.05)] hover:bg-surface-soft hover:border-ink-muted active:bg-border disabled:border-border disabled:text-ink-faint disabled:shadow-none',
  danger:
    'border border-danger/35 bg-danger-tint/45 text-danger hover:bg-danger-tint active:bg-danger-tint disabled:border-border disabled:bg-surface-soft disabled:text-ink-faint',
  ghost:
    'bg-transparent text-ink-muted hover:bg-surface-soft active:bg-border disabled:text-ink-faint',
};

export function buttonClass({
  variant = 'primary',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(BASE, VARIANTS[variant], fullWidth && 'w-full', className);
}

export default function Button({
  variant = 'primary',
  fullWidth = false,
  leadingIcon,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, fullWidth, className })}
      {...rest}
    >
      {leadingIcon}
      {children}
    </button>
  );
}
