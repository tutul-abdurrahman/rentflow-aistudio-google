import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { signOut } from '../lib/auth';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { PropertyPlanName, PropertyRole, SubscriptionStatus } from '../lib/types';
import type { ReactNode } from 'react';

/**
 * Screen 29 — সেটিংস হাব (design-output/screens/29-settings-hub.html).
 *
 * Includes Team & permissions (/settings/team), Activity log (/settings/audit),
 * Add property (/properties/new), Finance (/finance, /finance/cashflow), and
 * Super Admin (/admin) when platform admin.
 */

const GROUP_HEADING =
  'px-4 pt-4 text-xs font-semibold uppercase tracking-wide text-ink-faint';

function ChevronIcon() {
  return (
    <svg
      className="shrink-0 text-ink-faint"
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
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

interface NavRowProps {
  to: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  trailing?: ReactNode;
}

function NavRow({ to, icon, title, subtitle, trailing }: NavRowProps) {
  return (
    <Link to={to} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#EBF0FA]/40">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EBF0FA] text-[#2A468E]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block truncate text-xs text-ink-muted tabular-nums">{subtitle}</span>
      </span>
      {trailing ?? <ChevronIcon />}
    </Link>
  );
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

function planLabel(planName: PropertyPlanName, t: (bn: string, en: string) => string): string {
  switch (planName) {
    case 'free':
      return t('ফ্রি প্ল্যান', 'Free Plan');
    case 'building':
      return t('বিল্ডিং প্ল্যান', 'Building Plan');
    case 'starter':
      return t('স্টার্টার প্ল্যান', 'Starter Plan');
    case 'pro':
      return t('প্রো প্ল্যান', 'Pro Plan');
    case 'enterprise':
      return t('এন্টারপ্রাইজ প্ল্যান', 'Enterprise Plan');
  }
}

function subLabel(status: SubscriptionStatus, t: (bn: string, en: string) => string): string {
  switch (status) {
    case 'active':
      return t('সক্রিয়', 'Active');
    case 'trial':
      return t('ট্রায়াল', 'Trial');
    case 'expired':
      return t('মেয়াদ শেষ', 'Expired');
    case 'suspended':
      return t('স্থগিত', 'Suspended');
  }
}

export default function SettingsHub() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, t, fmt } = useI18n();

  const [roomsSummary, setRoomsSummary] = useState<{
    count: number;
    first: string;
    last: string;
  } | null>(null);
  const [rates, setRates] = useState<{
    electricityRate: number;
    wasteFee: number;
  } | null>(null);
  const [planInfo, setPlanInfo] = useState<{
    propertyName: string;
    planName: PropertyPlanName;
    subscriptionStatus: SubscriptionStatus;
    roomLimit: number;
  } | null>(null);
  const [role, setRole] = useState<PropertyRole | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const property = await repo.getProperty();
        if (!alive) return;
        setRates({
          electricityRate: property.electricityRate,
          wasteFee: property.wasteFee,
        });
        setPlanInfo({
          propertyName: property.name,
          planName: property.planName,
          subscriptionStatus: property.subscriptionStatus,
          roomLimit: property.roomLimit,
        });
      } catch {
        if (alive) {
          setRates(null);
          setPlanInfo(null);
        }
      }
    })();
    (async () => {
      try {
        const rooms = (await repo.listRooms()).slice().sort((a, b) =>
          asciiDigits(a.number).localeCompare(asciiDigits(b.number), undefined, {
            numeric: true,
            sensitivity: 'base',
          }),
        );
        if (!alive) return;
        if (rooms.length === 0) {
          setRoomsSummary({ count: 0, first: '', last: '' });
        } else {
          const first = rooms[0].number;
          const last = rooms[rooms.length - 1].number;
          setRoomsSummary({ count: rooms.length, first, last });
        }
      } catch {
        if (alive) setRoomsSummary(null);
      }
    })();
    (async () => {
      try {
        const [myRole, admin] = await Promise.all([
          repo.getMyRole().catch(() => null),
          repo.isPlatformAdmin().catch(() => false),
        ]);
        if (!alive) return;
        setRole(myRole);
        setIsAdmin(admin);
      } catch {
        // ignore
      }
    })();
    return () => {
      alive = false;
    };
  }, [repo]);

  /** Owner-entered rate — digits only, so a fractional rate keeps its decimals. */
  const rateText = (value: number): string => `${t('৳', '৳')}${fmt.digits(String(value))}`;

  /** '৩টি রুম' — the Bangla word hugs the digits, English gets a space. */
  const roomCountText = (count: number): string => {
    const digits = fmt.digits(String(count));
    return lang === 'en'
      ? `${digits} ${t('রুম', 'rooms')}`
      : `${digits}${t('টি রুম', 'rooms')}`;
  };

  const ratesCaption =
    rates === null
      ? '—'
      : `${t('বিদ্যুৎ', 'Electricity')} ${rateText(rates.electricityRate)}/${t('ইউনিট', 'Unit')} · ${t('ওয়েস্ট', 'Waste')} ${rateText(rates.wasteFee)}/${t('রুম', 'Room')}`;

  const roomsCaption =
    roomsSummary === null
      ? '—'
      : roomsSummary.count === 0
        ? t('কোনো রুম যোগ করা হয়নি', 'No rooms added yet')
        : `${roomCountText(roomsSummary.count)} · ${fmt.digits(roomsSummary.first)}–${fmt.digits(roomsSummary.last)}`;

  const confirmLogout = async () => {
    setSigningOut(true);
    try {
      await signOut(navigate);
    } finally {
      setSigningOut(false);
      setLogoutOpen(false);
    }
  };

  const isCaretaker = role === 'caretaker';

  const planBadgeClass =
    planInfo?.subscriptionStatus === 'active'
      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
      : planInfo?.subscriptionStatus === 'trial'
        ? 'border-[#8CC3DD] bg-[#EDF7FC] text-[#0B6992]'
        : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]';

  return (
    <>
      <PageHeader
        title={t('সেটিংস', 'Settings')}
        subtitle={
          planInfo
            ? `${planInfo.propertyName} · ${planLabel(planInfo.planName, t)} (${subLabel(planInfo.subscriptionStatus, t)})`
            : t('বাড়ি, রুম, টিম ও অ্যাকাউন্ট', 'Property, rooms, team & account')
        }
        action={
          planInfo ? (
            <span className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${planBadgeClass}`}>
              {planLabel(planInfo.planName, t)} · {subLabel(planInfo.subscriptionStatus, t)}
            </span>
          ) : undefined
        }
      />

      <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-2 md:items-start">
        {/* বাড়ি ও রুম */}
        <section
          className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
          aria-label={t('বাড়ি ও রুম', 'Property and rooms')}
        >
          <h2 className={GROUP_HEADING}>{t('বাড়ি ও রুম', 'Property and rooms')}</h2>
          <div className="mt-1 divide-y divide-border">
            <NavRow
              to="/settings/property"
              title={t('বাড়ির তথ্য ও রেট', 'Property & rates')}
              subtitle={ratesCaption}
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                  <path d="M3 21h18" />
                  <path d="M5 21V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v16" />
                  <path d="M9 21v-4h6v4" />
                  <path d="M9 8h.01M12 8h.01M15 8h.01M9 12h.01M12 12h.01M15 12h.01" />
                </svg>
              }
            />
            <NavRow
              to="/settings/rooms"
              title={t('রুম ব্যবস্থাপনা', 'Room management')}
              subtitle={roomsCaption}
              trailing={
                planInfo && roomsSummary ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D7DD7E] bg-[#F6F8D4] px-2.5 py-0.5 text-xs font-semibold text-[#18264E] tabular-nums">
                    {`${fmt.digits(roomsSummary.count)} / ${fmt.digits(planInfo.roomLimit)}`}
                  </span>
                ) : undefined
              }
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                  <path d="M4 21h16" />
                  <path d="M6 21V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16" />
                  <circle cx="14" cy="13" r="1.3" />
                </svg>
              }
            />
            <NavRow
              to="/properties/new"
              title={t('নতুন প্রপার্টি যোগ করুন', 'Add property')}
              subtitle={t(
                'আরেকটি বাড়ি বা ভবন যুক্ত করুন',
                'Create another property or building',
              )}
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                  <path d="M12 5v14M5 12h14" />
                </svg>
              }
            />
          </div>
        </section>

        {/* টিম ও অডিট */}
        {!isCaretaker ? (
          <section
            className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
            aria-label={t('টিম ও নিরাপত্তা', 'Team and audit')}
          >
            <h2 className={GROUP_HEADING}>{t('টিম ও লগ', 'Team & logs')}</h2>
            <div className="mt-1 divide-y divide-border">
              <NavRow
                to="/settings/team"
                title={t('টিম ও পারমিশন', 'Team & permissions')}
                subtitle={t(
                  'ম্যানেজার ও কেয়ারটেকার ইনভাইট ও রোল',
                  'Invite managers and caretakers, manage roles',
                )}
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                }
              />
              <NavRow
                to="/settings/audit"
                title={t('কার্যকলাপ লগ', 'Activity log')}
                subtitle={t(
                  'বিল, পেমেন্ট ও পরিবর্তনের ইতিহাস',
                  'History of bills, payments, and changes',
                )}
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M12 8v4l3 3" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                }
              />
            </div>
          </section>
        ) : null}

        {/* টাকা */}
        {!isCaretaker ? (
          <section
            className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
            aria-label={t('টাকা', 'Money')}
          >
            <h2 className={GROUP_HEADING}>{t('টাকা', 'Money')}</h2>
            <div className="mt-1 divide-y divide-border">
              <NavRow
                to="/summary"
                title={t('খাতা', 'Ledger')}
                subtitle={t('মাসিক সারাংশ ও প্রিন্ট', 'Monthly summary and print')}
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M3 3v18h18" />
                    <path d="M8 17v-5" />
                    <path d="M13 17V7" />
                    <path d="M18 17v-8" />
                  </svg>
                }
              />
              <NavRow
                to="/finance"
                title={t('আয়-ব্যয়', 'Income and expense')}
                subtitle={t('খরচ, আয় ও রেকর্ড', 'Expenses, income and entries')}
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M20 7H5a2 2 0 0 1-2-2 2 2 0 0 1 2-2h13v4" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15v-4" />
                    <path d="M21 12h-4a2 2 0 0 0 0 4h4z" />
                  </svg>
                }
              />
              <NavRow
                to="/finance/cashflow"
                title={t('ক্যাশফ্লো', 'Cash flow')}
                subtitle={t('মাসিক আয় ও ব্যয়ের সারাংশ', 'Monthly income and expense summary')}
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M3 17l6-6 4 4 8-8" />
                    <path d="M17 7h4v4" />
                  </svg>
                }
              />
            </div>
          </section>
        ) : null}

        {/* অ্যাকাউন্ট ও অ্যাপ */}
        <section
          className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
          aria-label={t('অ্যাকাউন্ট ও অ্যাপ', 'Account and app')}
        >
          <h2 className={GROUP_HEADING}>{t('অ্যাকাউন্ট ও অ্যাপ', 'Account and app')}</h2>
          <div className="mt-1 divide-y divide-border">
            <NavRow
              to="/profile"
              title={t('প্রোফাইল ও ভাষা', 'Profile & language')}
              subtitle={t('নাম, মোবাইল ও পাসওয়ার্ড', 'Name, mobile and password')}
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              }
              trailing={
                <span className="shrink-0 rounded-full border border-[#8CC3DD] bg-[#EDF7FC] px-2.5 py-1 text-xs font-semibold text-[#0B6992]">
                  {lang === 'bn' ? t('বাংলা', 'বাংলা') : 'English'}
                </span>
              }
            />
            {isAdmin ? (
              <NavRow
                to="/admin"
                title={t('সুপার অ্যাডমিন', 'Super Admin')}
                subtitle={t(
                  'সব প্রপার্টি অনুমোদন ও প্ল্যাটফর্ম নিয়ন্ত্রণ',
                  'Approve properties & manage platform governance',
                )}
                trailing={
                  <span className="shrink-0 rounded-full bg-[#C7CE5B] px-2.5 py-0.5 text-xs font-semibold text-[#18264E]">
                    /admin
                  </span>
                }
                icon={
                  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                    <path d="M12 2 3 7v6c0 5.5 3.8 9.7 9 11 5.2-1.3 9-5.5 9-11V7l-9-5z" />
                  </svg>
                }
              />
            ) : null}
          </div>
        </section>
      </div>

      {/* logout */}
      <section className="mt-4">
        <div className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-4 py-3.5 text-left transition-colors hover:bg-[#FEF2F2]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
              <svg width="20" height="20" viewBox="0 0 24 24" {...stroke}>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#C92A2A]">{t('লগআউট', 'Log out')}</span>
              <span className="block truncate text-xs text-ink-muted">
                {t('এই অ্যাকাউন্ট থেকে বের হন', 'Sign out of this account')}
              </span>
            </span>
            <ChevronIcon />
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-ink-faint">
          RentFlow · {t('সংস্করণ ১.০', 'Version 1.0')}
        </p>
      </section>

      <Sheet
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        ariaLabel={t('লগআউট নিশ্চিত করুন', 'Confirm log out')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <svg width="22" height="22" viewBox="0 0 24 24" {...stroke}>
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('সত্যিই লগআউট করবেন?', 'Do you really want to log out?')}
            </h2>
            <p className="text-sm text-ink-muted">
              {t(
                'সব তথ্য থেকে যাবে — আবার লগ ইন করলেই সব ফিরে পাবেন।',
                'All your data stays — log in again and everything will be back.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setLogoutOpen(false)}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={confirmLogout}
            disabled={signingOut}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" {...stroke}>
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            {t('লগআউট', 'Log out')}
          </button>
        </div>
      </Sheet>
    </>
  );
}
