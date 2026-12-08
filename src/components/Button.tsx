import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * RentFlow buttons — Cobalt-Ivory Design System.
 * Solid Deep Cobalt primary, Cerulean-tinted secondary, True Red danger, ghost.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** fills the column: `w-full` (phone CTAs) */
  fullWidth?: boolean;
  /** inline SVG before the label (icon uses stroke-width 1.8, currentColor) */
  leadingIcon?: ReactNode;
}

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] font-semibold transition-all duration-150 cursor-pointer disabled:cursor-not-allowed';

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base',
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border border-[#2A468E] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] hover:border-[#1E3570] hover:bg-[#1E3570] active:translate-y-px active:bg-[#192B5C] disabled:translate-y-0 disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 disabled:shadow-none',
  secondary:
    'border border-[#8CC3DD] bg-[#EBF0FA] text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.04)] hover:border-[#4B9CC2] hover:bg-[#DCE6F7] active:bg-[#C2D1EE] disabled:border-border disabled:bg-surface-soft disabled:text-ink-faint disabled:shadow-none',
  danger:
    'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A] hover:border-[#C92A2A] hover:bg-[#C92A2A] hover:text-white active:bg-[#B91C1C] disabled:border-border disabled:bg-surface-soft disabled:text-ink-faint',
  ghost:
    'bg-transparent text-ink-muted hover:bg-[#EBF0FA]/80 hover:text-[#2A468E] active:bg-[#EBF0FA] disabled:text-ink-faint',
};

export function buttonClass({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return cn(BASE, SIZES[size], VARIANTS[variant], fullWidth && 'w-full', className);
}

export default function Button({
  variant = 'primary',
  size = 'md',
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
      className={buttonClass({ variant, size, fullWidth, className })}
      {...rest}
    >
      {leadingIcon}
      {children}
    </button>
  );
}
