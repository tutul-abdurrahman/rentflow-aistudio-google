import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { useI18n } from '../lib/i18n';

/**
 * RentFlow page header — Cobalt-Ivory Design System.
 * Back is a 40×40 ghost circle, 22px stroke icon.
 * Hub screens omit the back control. Real screens use `pt-5 lg:pt-8`.
 */
export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** renders the ghost back circle as a router Link */
  backTo?: string;
  /** renders the ghost back circle as a button (dynamic parents) */
  onBack?: () => void;
  /** aria-label for the back control (defaults to a localized "Go back") */
  backLabel?: string;
  /** right-aligned slot (actions) at md+ */
  action?: ReactNode;
  className?: string;
}

function BackIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

const BACK_CLASS =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-all hover:border-[#4B9CC2] hover:bg-[#DFF0F7]';

export default function PageHeader({
  title,
  subtitle,
  backTo,
  onBack,
  backLabel,
  action,
  className,
}: PageHeaderProps) {
  const { t } = useI18n();
  const hasBack = Boolean(backTo || onBack);
  const backAriaLabel = backLabel ?? t('পেছনে যান', 'Go back');

  return (
    <header className={cn('pt-5 lg:pt-8', className)}>
      <div
        className={cn(
          hasBack
            ? 'flex items-center gap-2.5'
            : 'flex flex-wrap items-center justify-between gap-3',
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {hasBack ? (
            backTo ? (
              <Link to={backTo} className={BACK_CLASS} aria-label={backAriaLabel}>
                <BackIcon />
              </Link>
            ) : (
              <button type="button" onClick={onBack} className={BACK_CLASS} aria-label={backAriaLabel}>
                <BackIcon />
              </button>
            )
          ) : null}

          <div className="min-w-0">
            <h1
              className={cn(
                'font-display text-xl font-bold tracking-tight text-ink sm:text-2xl',
                !hasBack && 'leading-tight',
              )}
            >
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
            ) : null}
          </div>
        </div>

        {action}
      </div>
    </header>
  );
}
