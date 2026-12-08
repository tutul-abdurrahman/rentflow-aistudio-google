import { useId, type InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

/**
 * RentFlow text field — Cobalt-Ivory Design System.
 * Visible label above the control, 8px radius, Cobalt focus halo,
 * helper/error/success line below. Value stays ASCII.
 */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** faint helper line, hidden while error/success is shown */
  helper?: string;
  /** True Red border + message */
  error?: string;
  /** Emerald border + message */
  success?: string;
  /** static adornment inside the field, e.g. '৳' */
  prefix?: string;
  /** static adornment inside the field */
  suffix?: string;
  /** wrapper spacing hook */
  containerClassName?: string;
}

const FIELD =
  'w-full min-h-[44px] rounded-[8px] border bg-surface-raised py-2.5 text-sm sm:text-base text-ink shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors hover:border-[#4B9CC2] placeholder:text-ink-faint focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-ink-faint';

export default function Input({
  label,
  helper,
  error,
  success,
  prefix,
  suffix,
  containerClassName,
  className,
  id,
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;

  const state = error ? 'error' : success ? 'success' : 'default';
  const border =
    state === 'error'
      ? 'border-[#DC2626] bg-[#FEF2F2] focus:border-[#C92A2A] focus:ring-3 focus:ring-[#FCA5A5]/45'
      : state === 'success'
        ? 'border-[#047857] focus:border-[#047857] focus:ring-3 focus:ring-[#A7F3D0]/50'
        : 'border-border-strong focus:border-[#2A468E] focus:ring-3 focus:ring-[#C2D1EE]';

  const padding = prefix
    ? suffix
      ? 'pl-10 pr-16'
      : 'pl-10 pr-3.5'
    : suffix
      ? 'pl-3.5 pr-16'
      : 'px-3.5';

  return (
    <div className={containerClassName}>
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-sm font-semibold text-ink"
      >
        {label}
      </label>

      <div className={prefix || suffix ? 'relative' : undefined}>
        {prefix ? (
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-medium text-ink-faint">
            {prefix}
          </span>
        ) : null}

        <input
          id={inputId}
          className={cn(FIELD, border, padding, className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || success || helper ? messageId : undefined}
          {...rest}
        />

        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-ink-faint">
            {suffix}
          </span>
        ) : null}
      </div>

      {error ? (
        <p id={messageId} className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C92A2A]">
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
          {error}
        </p>
      ) : success ? (
        <p id={messageId} className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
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
            <circle cx="12" cy="12" r="10" />
            <path d="m8 12 3 3 5-6" />
          </svg>
          {success}
        </p>
      ) : helper ? (
        <p id={messageId} className="mt-1.5 text-xs text-ink-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
