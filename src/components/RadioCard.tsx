import { cn } from '../lib/cn';

/**
 * RentFlow radio card — Cobalt-Ivory Design System.
 * Whole card is the hit target; selected card takes Cobalt border + soft Cobalt tint.
 */
export interface RadioCardProps {
  /** radio group name (grouping key) */
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: string;
  description?: string;
  /** 'radio' (exclusive pick) or 'checkbox' (independent) */
  inputType?: 'radio' | 'checkbox';
  disabled?: boolean;
  className?: string;
}

export default function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  inputType = 'radio',
  disabled = false,
  className,
}: RadioCardProps) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-[12px] border px-4 py-3.5 transition-colors',
        checked
          ? 'border-[#2A468E] bg-[#EBF0FA]'
          : 'border-border bg-surface-raised hover:border-[#4B9CC2]',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <input
        type={inputType}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="sr-only"
      />

      <span
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          checked ? 'border-[#2A468E]' : 'border-border-strong',
        )}
      >
        <span
          className={cn(
            'h-2.5 w-2.5 rounded-full bg-[#2A468E] transition-opacity',
            checked ? 'opacity-100' : 'opacity-0',
          )}
        />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        {description ? (
          <span className="block text-xs text-ink-muted">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
