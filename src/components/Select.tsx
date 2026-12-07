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
          className="mb-1.5 block text-sm font-medium text-ink"
        >
          {label}
        </label>
      ) : null}

      <div className="relative flex items-center">
        <select
          id={selectId}
          className={cn(
            'w-full appearance-none rounded-input border bg-surface-raised leading-normal text-ink shadow-[0_1px_2px_rgba(18,32,42,0.03)] transition-colors hover:border-border-strong focus:border-border-focus disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-faint',
            compact
              ? 'py-2 pl-3.5 pr-9 text-xs font-medium'
              : 'py-3 pl-4 pr-10 text-sm font-medium',
            error ? 'border-danger' : 'border-border',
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
            'pointer-events-none absolute inset-y-0 flex items-center justify-center text-ink-faint',
            compact ? 'right-2.5' : 'right-3.5',
          )}
        >
          <ChevronDownIcon size={compact ? 14 : 16} />
        </span>
      </div>

      {error ? (
        <p id={messageId} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : helper ? (
        <p id={messageId} className="mt-1.5 text-xs text-ink-faint">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
