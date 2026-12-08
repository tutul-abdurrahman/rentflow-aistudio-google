import Button from './Button';
import type { I18n } from '../lib/i18n';
import { cn } from '../lib/cn';

/**
 * RentFlow error state — Cobalt-Ivory Design System.
 * True Red surface tint, warning glyph, and single retry action.
 */
export interface ErrorStateProps {
  title: string;
  caption?: string;
  retryLabel: string;
  onRetry: () => void;
  className?: string;
}

function WarningIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3 2.5 20h19L12 3z" />
      <path d="M12 9.5v5" />
      <path d="M12 17.2h.01" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8" />
      <path d="M20 4v4h-4" />
      <path d="M20 12a8 8 0 0 1-13.7 5.6L4 16" />
      <path d="M4 20v-4h4" />
    </svg>
  );
}

export default function ErrorState({
  title,
  caption,
  retryLabel,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2]/60 px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A] ring-1 ring-[#FCA5A5]">
        <WarningIcon />
      </span>
      <h2 className="font-display mt-4 text-lg font-semibold text-ink">{title}</h2>
      {caption ? (
        <p className="mt-1.5 max-w-64 text-sm text-ink-muted">{caption}</p>
      ) : null}
      <Button className="mt-5" onClick={onRetry} leadingIcon={<RetryIcon />}>
        {retryLabel}
      </Button>
    </div>
  );
}

/**
 * The one load-failure copy every screen shows, so the wording can never drift
 * between screens. Returns the three props `ErrorState` needs; the caller owns
 * only the retry behaviour.
 */
export function loadErrorCopy(t: I18n['t']): {
  title: string;
  caption: string;
  retryLabel: string;
} {
  return {
    title: t('তথ্য আনতে পারিনি', 'Could not load this'),
    caption: t(
      'ইন্টারনেট দেখে আবার চেষ্টা করুন।',
      'Check your connection and try again.',
    ),
    retryLabel: t('আবার চেষ্টা করুন', 'Try again'),
  };
}
