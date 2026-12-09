import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button, { buttonClass } from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { signOut } from '../lib/auth';
import { cn } from '../lib/cn';
import { SUPPORT_EMAIL_HREF, SUPPORT_WHATSAPP_HREF } from '../lib/contact';
import { useI18n } from '../lib/i18n';
import type { Property, PropertyRole } from '../lib/types';

type PropertyWithRole = Property & { role: PropertyRole };

function isPropertyOperational(prop: Property): boolean {
  return (
    prop.approvalStatus === 'approved' &&
    prop.subscriptionStatus !== 'expired' &&
    prop.subscriptionStatus !== 'suspended'
  );
}

function AuthTopBar() {
  const { lang, setLang, t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        to="/welcome"
        className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[-0.025em] text-[#162347]"
      >
        <span
          className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.08)]"
          aria-hidden="true"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 20V7l8-4 8 4v13" />
            <path d="M9 20v-7h6v7" />
            <path d="M9 9h6" />
          </svg>
        </span>
        <span>RentFlow</span>
      </Link>

      <div
        className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] p-0.5"
        role="group"
        aria-label={t('ভাষা পরিবর্তন', 'Language toggle')}
      >
        <button
          type="button"
          aria-pressed={lang === 'en'}
          onClick={() => setLang('en')}
          className={
            lang === 'en'
              ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
              : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
          }
        >
          EN
        </button>
        <button
          type="button"
          aria-pressed={lang === 'bn'}
          onClick={() => setLang('bn')}
          className={
            lang === 'bn'
              ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
              : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
          }
        >
          {t('বাংলা', 'বাংলা')}
        </button>
      </div>
    </div>
  );
}

export default function PendingApproval() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState(false);
  const [error, setError] = useState(false);
  const [properties, setProperties] = useState<PropertyWithRole[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
        setRefreshNotice(false);
      } else {
        setLoading(true);
      }
      setError(false);

      try {
        const [props, admin] = await Promise.all([
          repo.listMyProperties(),
          repo.isPlatformAdmin().catch(() => false),
        ]);
        setProperties(props);
        setIsAdmin(admin);

        const storedId = repo.getActivePropertyId();
        const active =
          props.find((p) => p.id === storedId) ?? props[0] ?? null;

        if (active) {
          if (storedId !== active.id) {
            repo.setActivePropertyId(active.id);
          }
          setActiveId(active.id);
          if (isPropertyOperational(active)) {
            navigate('/', { replace: true });
            return;
          }
          if (isRefresh) setRefreshNotice(true);
        } else if (admin) {
          navigate('/admin', { replace: true });
          return;
        } else {
          navigate('/onboarding', { replace: true });
          return;
        }
      } catch {
        setError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [navigate, repo],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const activeProperty =
    properties.find((p) => p.id === activeId) ?? properties[0] ?? null;

  function handleSelectProperty(prop: PropertyWithRole) {
    repo.setActivePropertyId(prop.id);
    setActiveId(prop.id);
    if (isPropertyOperational(prop)) {
      window.location.assign('/');
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut(navigate);
    } finally {
      setSigningOut(false);
    }
  }

  if (loading) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-[#F8FBE2]"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-[#C8CFE0] border-t-[#2A468E]"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (error || !activeProperty) {
    return (
      <main className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <ErrorState {...loadErrorCopy(t)} onRetry={() => void load(false)} />
        </div>
      </main>
    );
  }

  const isRejected = activeProperty.approvalStatus === 'rejected';
  const isSuspended =
    activeProperty.approvalStatus === 'suspended' ||
    activeProperty.subscriptionStatus === 'suspended';
  const isExpired = activeProperty.subscriptionStatus === 'expired';

  let title = t(
    'আপনার বাড়িটি সুপার অ্যাডমিন অনুমোদনের অপেক্ষায় আছে',
    'Your building is awaiting Super Admin approval',
  );
  let description = t(
    'অ্যাডমিন দ্রুত আপনার তথ্য যাচাই করে রুম লিমিট সক্রিয় করবেন। অনুমোদন হলে নিচে রিফ্রেশ করুন।',
    'A RentFlow administrator verifies new buildings and sets your room limit shortly. Refresh below once approved.',
  );
  let badgeTone = 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]';
  let badgeLabel = t('অপেক্ষমাণ', 'Pending');

  if (isRejected) {
    title = t('বাড়ির আবেদনটি অনুমোদিত হয়নি', 'Building application was not approved');
    description = t(
      'নিচের কারণ দেখে ঢাকা সাপোর্টে যোগাযোগ করুন অথবা সঠিক তথ্য দিয়ে নতুন প্রপার্টি যোগ করুন।',
      'Review the note from our governance desk below, then contact Dhaka support or submit corrected building details.',
    );
    badgeTone = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]';
    badgeLabel = t('বাতিল', 'Rejected');
  } else if (isExpired) {
    title = t('সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে', 'Subscription period ended');
    description = t(
      'আপনার সব ভাড়াটে ও মিটারের তথ্য সুরক্ষিত আছে। চালু করতে আপনার প্রপার্টি রেফারেন্স দিয়ে বিকাশ বা নগদ করুন।',
      'Your tenant records and meter history are safe. Send your plan fee via bKash or Nagad with your property reference to reactivate.',
    );
    badgeTone = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]';
    badgeLabel = t('মেয়াদ শেষ', 'Expired');
  } else if (isSuspended) {
    title = t('প্রপার্টির অ্যাক্সেস সাময়িকভাবে স্থগিত', 'Property access paused');
    description = t(
      'এই প্রপার্টি সাময়িকভাবে স্থগিত করা হয়েছে। বিস্তারিত জানতে প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।',
      'Access to this property has been suspended. Please contact the platform administrator.',
    );
    badgeTone = 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]';
    badgeLabel = t('স্থগিত', 'Suspended');
  }

  const refCode = activeProperty.id.slice(0, 8).toUpperCase();

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-10"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[540px] flex-col gap-5">
        <div className="flex flex-col gap-5 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
          <AuthTopBar />

          <section className="flex flex-col gap-3 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <strong className="block truncate text-base font-bold text-[#162347]">
                  {activeProperty.name}
                </strong>
                <p className="mt-0.5 truncate text-xs text-[#4A5878]">
                  {activeProperty.address ? `${activeProperty.address} · ` : ''}
                  {t(
                    `${fmt.digits(activeProperty.roomLimit)} রুম লিমিট`,
                    `${activeProperty.roomLimit} room limit`,
                  )}
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-[4px] border px-2 py-0.5 text-xs font-semibold',
                  badgeTone,
                )}
              >
                {badgeLabel}
              </span>
            </div>

            <h1 className="font-display text-xl font-bold leading-snug tracking-[-0.02em] text-[#162347]">
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-[#4A5878]">{description}</p>

            {isRejected && activeProperty.rejectionReason ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#C92A2A]"
              >
                <strong className="block text-xs font-bold">
                  {t('বাতিলের কারণ', 'Rejection reason')}
                </strong>
                <span className="text-xs leading-relaxed">
                  {activeProperty.rejectionReason}
                </span>
              </div>
            ) : null}
          </section>

          <section className="flex flex-col gap-2.5 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm font-semibold text-[#162347]">
                {t(
                  'বিকাশ / নগদ ও ঢাকা সাপোর্ট (সকাল ১০টা–রাত ১০টা)',
                  'bKash / Nagad & Dhaka Support (10am–10pm BST)',
                )}
              </strong>
              <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 font-mono text-xs font-semibold text-[#1A6588]">
                Ref: {refCode}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-baseline gap-2.5 text-sm">
                <span className="text-[#4A5878]">
                  {t('বিকাশ / নগদ পেমেন্ট', 'bKash / Nagad Activation')}
                </span>
                <span
                  className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]"
                  aria-hidden="true"
                />
                <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-[#162347]">
                  Ref: {refCode}
                </span>
              </div>
              <div className="flex items-baseline gap-2.5 text-sm">
                <span className="text-[#4A5878]">
                  {t('ঢাকা সাপোর্ট (সকাল ১০টা–রাত ১০টা)', 'Dhaka Support (10am–10pm BST)')}
                </span>
                <span
                  className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]"
                  aria-hidden="true"
                />
                <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs font-semibold">
                  <a
                    href={SUPPORT_WHATSAPP_HREF}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2A468E] underline-offset-4 hover:underline"
                  >
                    {t('হোয়াটসঅ্যাপ', 'WhatsApp')}
                  </a>
                  <span className="text-[#4A5878]" aria-hidden="true">·</span>
                  <a
                    href={SUPPORT_EMAIL_HREF}
                    className="text-[#2A468E] underline-offset-4 hover:underline"
                  >
                    {t('ইমেইল', 'Email')}
                  </a>
                </span>
              </div>
            </div>
          </section>

          {refreshNotice ? (
            <div
              role="status"
              className="rounded-[8px] border border-[#8CC3DD] bg-[#E9F5FA] px-3.5 py-2.5 text-xs font-medium text-[#1A6588]"
            >
              {t(
                `যাচাই করা হয়েছে: ${activeProperty.name} এখনো অনুমোদিত হয়নি।`,
                `Checked: ${activeProperty.name} is not active yet.`,
              )}
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5">
            <Button
              fullWidth
              onClick={() => void load(true)}
              disabled={refreshing}
            >
              {refreshing
                ? t('রিফ্রেশ হচ্ছে…', 'Refreshing…')
                : t('অনুমোদনের অবস্থা রিফ্রেশ করুন', 'Check Approval Status Now')}
            </Button>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Link
                to="/properties/new"
                className={buttonClass({ variant: 'secondary', fullWidth: true })}
              >
                {t('+ আরেকটি বাড়ি যোগ করুন', '+ Add Another Building')}
              </Link>
              <Button
                variant="ghost"
                fullWidth
                onClick={() => void handleSignOut()}
                disabled={signingOut}
              >
                {signingOut
                  ? t('সাইন আউট হচ্ছে…', 'Signing out…')
                  : t('সাইন আউট', 'Sign out')}
              </Button>
            </div>

            {isAdmin ? (
              <Link
                to="/admin"
                className={buttonClass({ variant: 'secondary', fullWidth: true })}
              >
                {t('সুপার অ্যাডমিন প্যানেল খুলুন', 'Open Super Admin')}
              </Link>
            ) : null}
          </div>
        </div>

        {properties.length > 1 ? (
          <section
            className="rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-5 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]"
            aria-label={t('আপনার প্রপার্টিসমূহ', 'Your properties')}
          >
            <h2 className="text-sm font-bold text-[#162347]">
              {t('অন্যান্য প্রপার্টিতে যান', 'Switch property')}
            </h2>
            <p className="mt-0.5 text-xs text-[#4A5878]">
              {t(
                'অনুমোদিত প্রপার্টি নির্বাচন করলে সরাসরি ড্যাশবোর্ডে যেতে পারবেন।',
                'Select an approved property to open its dashboard.',
              )}
            </p>
            <div className="mt-3 divide-y divide-[rgba(22,35,71,0.11)] rounded-[8px] border border-[rgba(22,35,71,0.11)]">
              {properties.map((prop) => {
                const ok = isPropertyOperational(prop);
                const selected = prop.id === activeProperty.id;
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => handleSelectProperty(prop)}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#F6F8EC]',
                      selected && 'bg-[#EBF0FA]',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#162347]">
                        {prop.name}
                      </p>
                      <p className="truncate text-xs text-[#4A5878]">
                        {prop.role === 'owner'
                          ? t('মালিক', 'Owner')
                          : prop.role === 'manager'
                            ? t('ম্যানেজার', 'Manager')
                            : t('কেয়ারটেকার', 'Caretaker')}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                        ok
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : prop.approvalStatus === 'pending'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#FEF2F2] text-[#C92A2A]',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          ok
                            ? 'bg-[#047857]'
                            : prop.approvalStatus === 'pending'
                              ? 'bg-[#B45309]'
                              : 'bg-[#C92A2A]',
                        )}
                        aria-hidden="true"
                      />
                      {ok
                        ? t('অনুমোদিত', 'Approved')
                        : prop.approvalStatus === 'pending'
                          ? t('অপেক্ষমাণ', 'Pending')
                          : t('বন্ধ', 'Paused')}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
