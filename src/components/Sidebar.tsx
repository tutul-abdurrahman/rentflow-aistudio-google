import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '../lib/cn';
import { useI18n, type I18n, type Lang } from '../lib/i18n';
import type { Property, PropertyRole } from '../lib/types';

export type PropertyWithRole = Property & { role: PropertyRole };

export interface SidebarProps {
  ownerName?: string;
  propertyName?: string;
  /** true while the property is still loading (skeleton bars, no names) */
  loading?: boolean;
  properties?: PropertyWithRole[];
  activeProperty?: PropertyWithRole | null;
  role?: PropertyRole | null;
  isAdmin?: boolean;
  onSwitchProperty?: (id: string) => void;
  onChangeLang?: (lang: Lang) => void;
}

interface NavItem {
  key: string;
  /** the label in the active language — both strings live at the call site */
  label: (t: I18n['t']) => string;
  to: string;
  icon: ReactNode;
  isActive: (pathname: string) => boolean;
}

function StrokeIcon({ size = 20, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const ITEMS: NavItem[] = [
  {
    key: 'home',
    label: (t) => t('ড্যাশবোর্ড', 'Home'),
    to: '/',
    isActive: (p) => p === '/',
    icon: (
      <StrokeIcon>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </StrokeIcon>
    ),
  },
  {
    key: 'bills',
    label: (t) => t('বিল ও মিটার', 'Bills'),
    to: '/bills/meters',
    isActive: (p) => p.startsWith('/bills') || p.startsWith('/collection'),
    icon: (
      <StrokeIcon>
        <path d="M6 2h12v20l-2-1.5L14 22l-2-1.5L10 22l-2-1.5L6 22V2z" />
        <path d="M9 7h6M9 11h6M9 15h4" />
      </StrokeIcon>
    ),
  },
  {
    key: 'tenants',
    label: (t) => t('রেন্টি', 'Tenants'),
    to: '/tenants',
    isActive: (p) => p.startsWith('/tenants'),
    icon: (
      <StrokeIcon>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </StrokeIcon>
    ),
  },
  {
    key: 'ledger',
    label: (t) => t('খাতা', 'Ledger'),
    to: '/summary',
    isActive: (p) => p.startsWith('/summary'),
    icon: (
      <StrokeIcon>
        <path d="M3 3v18h18" />
        <path d="M8 17v-5" />
        <path d="M13 17V7" />
        <path d="M18 17v-8" />
      </StrokeIcon>
    ),
  },
  {
    key: 'finance',
    label: (t) => t('ফিনান্স', 'Finance'),
    to: '/finance',
    isActive: (p) => p.startsWith('/finance'),
    icon: (
      <StrokeIcon>
        <path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" />
        <path d="M16 13h4" />
        <path d="M16 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2" />
      </StrokeIcon>
    ),
  },
  {
    key: 'settings',
    label: (t) => t('আরও', 'Settings'),
    to: '/more',
    isActive: (p) => p === '/more' || p.startsWith('/settings') || p === '/profile',
    icon: (
      <StrokeIcon>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </StrokeIcon>
    ),
  },
];

function roleLabel(role: PropertyRole | null | undefined, t: I18n['t']): string {
  if (role === 'manager') return t('ম্যানেজার', 'Manager');
  if (role === 'caretaker') return t('কেয়ারটেকার', 'Caretaker');
  return t('মালিক', 'Owner');
}

function statusDotClass(prop: Property): string {
  if (
    prop.approvalStatus === 'approved' &&
    prop.subscriptionStatus !== 'expired' &&
    prop.subscriptionStatus !== 'suspended'
  ) {
    return 'bg-[#047857]';
  }
  if (prop.approvalStatus === 'pending') return 'bg-[#C7CE5B]';
  return 'bg-[#DC2626]';
}

export default function Sidebar({
  ownerName,
  propertyName,
  loading = false,
  properties = [],
  activeProperty,
  role,
  isAdmin = false,
  onSwitchProperty,
  onChangeLang,
}: SidebarProps) {
  const { pathname } = useLocation();
  const { lang, setLang, t } = useI18n();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const visibleItems = ITEMS.filter((item) => {
    if (role === 'caretaker' && item.key === 'finance') return false;
    return true;
  });

  const currentName = activeProperty?.name || propertyName || '—';
  const currentRole = activeProperty?.role ?? role;
  const switchLang = (next: Lang) => {
    if (onChangeLang) onChangeLang(next);
    else setLang(next);
  };

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-[#F8FBE2]/[0.13] bg-[#18264E] text-[#F8FBE2] lg:flex"
      aria-label={t('সাইডবার', 'Sidebar')}
    >
      <div className="flex items-center gap-3 border-b border-[#F8FBE2]/[0.13] px-5 py-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#4B9CC2]/40 bg-[#213364] text-[#C7CE5B] shadow-[0_4px_12px_rgba(22,35,71,0.35)]">
          <StrokeIcon size={20}>
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9.5V21h14V9.5" />
          </StrokeIcon>
        </span>
        <div className="min-w-0">
          <p className="font-display truncate text-base font-bold tracking-tight text-[#F8FBE2]">
            RentFlow
          </p>
          <p className="truncate text-xs text-[#B8D4E6]">
            {t('ভাড়া ও বিল ব্যবস্থাপনা', 'Rent and bill management')}
          </p>
        </div>
      </div>

      {/* Property Switcher */}
      <div className="border-b border-[#F8FBE2]/[0.13] px-3 py-3">
        {loading ? (
          <div className="h-12 w-full animate-pulse rounded-[8px] bg-[#F8FBE2]/10" aria-hidden="true" />
        ) : (
          <div className="relative">
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              className="flex w-full items-center justify-between gap-2 rounded-[8px] border border-[#F8FBE2]/15 bg-[#213364] px-3 py-2.5 text-left transition-colors hover:border-[#4B9CC2]/60 hover:bg-[#253668]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#F8FBE2]">
                  {currentName}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#C7CE5B]">
                  {roleLabel(currentRole, t)}
                </p>
              </div>
              <svg
                className={cn(
                  'shrink-0 text-[#B8D4E6] transition-transform',
                  switcherOpen && 'rotate-180',
                )}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {switcherOpen ? (
              <div className="mt-1.5 rounded-[8px] border border-[#F8FBE2]/15 bg-[#213364] p-1.5 shadow-pop">
                <div className="max-h-48 space-y-0.5 overflow-y-auto">
                  {properties.map((prop) => {
                    const selected = activeProperty?.id === prop.id;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          if (!selected) onSwitchProperty?.(prop.id);
                        }}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-xs transition-colors',
                          selected
                            ? 'bg-[#2A468E] font-semibold text-white ring-1 ring-[#C7CE5B]/60'
                            : 'text-[#F8FBE2]/85 hover:bg-[#F8FBE2]/[0.08]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full',
                            statusDotClass(prop),
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{prop.name}</span>
                        <span
                          className={cn(
                            'shrink-0 text-[10px]',
                            selected ? 'text-[#C7CE5B]' : 'text-[#B8D4E6]',
                          )}
                        >
                          {roleLabel(prop.role, t)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <Link
                  to="/properties/new"
                  onClick={() => setSwitcherOpen(false)}
                  className="mt-1 flex items-center gap-1.5 border-t border-[#F8FBE2]/[0.13] px-2.5 pt-2 pb-1 text-xs font-semibold text-[#C7CE5B] hover:text-[#FAFBE8]"
                >
                  <span>{t('+ নতুন প্রপার্টি', '+ Add property')}</span>
                </Link>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3.5">
        {visibleItems.map((item) => {
          const active = item.isActive(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                'flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm transition-all',
                active
                  ? 'bg-[#2A468E] font-semibold text-white shadow-[inset_3px_0_0_#C7CE5B]'
                  : 'text-[#B8D4E6] hover:bg-[#F8FBE2]/[0.08] hover:text-[#F8FBE2]',
              )}
              aria-current={active ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label(t)}</span>
            </Link>
          );
        })}

        {isAdmin ? (
          <Link
            to="/admin"
            className="mt-3 flex items-center gap-3 rounded-[8px] border border-[#C7CE5B]/35 bg-[#C7CE5B]/12 px-3 py-2.5 text-sm font-semibold text-[#C7CE5B] transition-colors hover:bg-[#C7CE5B]/20"
          >
            <StrokeIcon>
              <path d="M12 2 3 7v6c0 5.5 3.8 9.7 9 11 5.2-1.3 9-5.5 9-11V7l-9-5z" />
            </StrokeIcon>
            <span>{t('সুপার অ্যাডমিন', 'Super Admin')}</span>
          </Link>
        ) : null}
      </nav>

      <div className="space-y-3 border-t border-[#F8FBE2]/[0.13] px-4 py-4">
        <div
          className="flex items-center justify-between gap-2"
          role="group"
          aria-label={t('ভাষা পরিবর্তন', 'Language switch')}
        >
          <span className="text-xs font-medium text-[#B8D4E6]">
            {t('ভাষা', 'Language')}
          </span>
          <div className="inline-flex items-center rounded-full border border-[#F8FBE2]/15 bg-[#213364] p-0.5">
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => switchLang('en')}
              className={cn(
                'min-h-[28px] rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer',
                lang === 'en'
                  ? 'bg-[#C7CE5B] text-[#18264E]'
                  : 'text-[#B8D4E6] hover:text-[#F8FBE2]',
              )}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={lang === 'bn'}
              onClick={() => switchLang('bn')}
              className={cn(
                'min-h-[28px] rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer',
                lang === 'bn'
                  ? 'bg-[#C7CE5B] text-[#18264E]'
                  : 'text-[#B8D4E6] hover:text-[#F8FBE2]',
              )}
            >
              {t('বাংলা', 'বাংলা')}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#F8FBE2]/10" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-24 animate-pulse rounded bg-[#F8FBE2]/10" />
              <div className="h-3 w-32 animate-pulse rounded bg-[#F8FBE2]/10" />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#213364] text-sm font-bold text-[#C7CE5B] ring-1 ring-[#4B9CC2]/40">
              {ownerName ? ownerName.charAt(0) : '—'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#F8FBE2]">
                {ownerName || '—'}
              </p>
              <p className="truncate text-xs text-[#B8D4E6]">{currentName}</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
