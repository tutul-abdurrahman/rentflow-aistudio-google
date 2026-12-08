import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from '../lib/cn';
import { ChevronDownIcon } from './Icons';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helper?: string;
  error?: string;
  compact?: boolean;
  containerClassName?: string;
}

export default function Select({
  label,
  helper,
  error,
  compact = false,
  containerClassName,
  className,
  id,
  children,
  ...rest
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const messageId = `${selectId}-message`;

  return (
    <div className={containerClassName}>
      {label ? (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-sm font-semibold text-ink"
        >
          {label}
        </label>
      ) : null}

      <div className="relative flex items-center">
        <select
          id={selectId}
          className={cn(
            'w-full appearance-none rounded-[8px] border bg-surface-raised leading-normal text-ink shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors hover:border-[#4B9CC2] focus:outline-none focus:ring-3 disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-ink-faint',
            compact
              ? 'min-h-[36px] py-1.5 pl-3 pr-9 text-xs font-medium'
              : 'min-h-[44px] py-2.5 pl-3.5 pr-10 text-sm font-medium',
            error
              ? 'border-[#DC2626] bg-[#FEF2F2] focus:border-[#C92A2A] focus:ring-[#FCA5A5]/45'
              : 'border-border-strong focus:border-[#2A468E] focus:ring-[#C2D1EE]',
            className,
          )}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || helper ? messageId : undefined}
          {...rest}
        >
          {children}
        </select>
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-y-0 flex items-center justify-center text-ink-muted',
            compact ? 'right-2.5' : 'right-3.5',
          )}
        >
          <ChevronDownIcon size={compact ? 14 : 16} />
        </span>
      </div>

      {error ? (
        <p id={messageId} className="mt-1.5 text-xs font-semibold text-[#C92A2A]">
          {error}
        </p>
      ) : helper ? (
        <p id={messageId} className="mt-1.5 text-xs text-ink-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
