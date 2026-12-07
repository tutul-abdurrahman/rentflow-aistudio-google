import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { signOut } from '../lib/auth';
import { cn } from '../lib/cn';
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

export default function PendingApproval() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [properties, setProperties] = useState<PropertyWithRole[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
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
        className="flex min-h-dvh items-center justify-center"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (error || !activeProperty) {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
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
    'আপনার প্রপার্টি অনুমোদনের অপেক্ষায় আছে',
    'Your property is awaiting approval',
  );
  let description = t(
    'নতুন প্রপার্টি সক্রিয় করার আগে অ্যাডমিন রিভিউ সম্পন্ন হবে। অনুমোদন পেলেই আপনি ড্যাশবোর্ডে প্রবেশ করতে পারবেন।',
    'An administrator will review and activate your property shortly. Once approved, you can access your dashboard.',
  );
  let badgeTone = 'bg-warning-tint text-warning';
  let badgeLabel = t('অপেক্ষমাণ', 'Pending');

  if (isRejected) {
    title = t('প্রপার্টির আবেদন অনুমোদিত হয়নি', 'Property approval was rejected');
    description = t(
      'অ্যাডমিন এই প্রপার্টিটি অনুমোদন করেননি। নিচের কারণ দেখে নতুন করে আবেদন করতে পারেন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।',
      'This property was not approved. Review the reason below or contact support.',
    );
    badgeTone = 'bg-danger-tint text-danger';
    badgeLabel = t('বাতিল', 'Rejected');
  } else if (isExpired) {
    title = t('সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে', 'Subscription expired');
    description = t(
      'এই প্রপার্টির সাবস্ক্রিপশনের মেয়াদ শেষ হয়ে গেছে। আবার চালু করতে প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।',
      'The subscription for this property has expired. Contact the platform administrator to renew access.',
    );
    badgeTone = 'bg-danger-tint text-danger';
    badgeLabel = t('মেয়াদ শেষ', 'Expired');
  } else if (isSuspended) {
    title = t('প্রপার্টির অ্যাক্সেস সাময়িকভাবে স্থগিত', 'Property access paused');
    description = t(
      'এই প্রপার্টি সাময়িকভাবে স্থগিত করা হয়েছে। বিস্তারিত জানতে প্ল্যাটফর্ম অ্যাডমিনের সাথে যোগাযোগ করুন।',
      'Access to this property has been suspended. Please contact the platform administrator.',
    );
    badgeTone = 'bg-danger-tint text-danger';
    badgeLabel = t('স্থগিত', 'Suspended');
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-lg">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary">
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
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
            </svg>
          </span>
          <p className="mt-2 text-lg font-bold tracking-tight text-ink">RentFlow</p>
        </div>

        <section className="mt-6 rounded-card border border-border bg-surface-raised p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-faint">
                {t('সক্রিয় প্রপার্টি', 'Active property')}
              </p>
              <h1 className="mt-0.5 truncate text-lg font-bold text-ink">
                {activeProperty.name}
              </h1>
              {activeProperty.address ? (
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {activeProperty.address}
                </p>
              ) : null}
            </div>
            <span
              className={cn(
                'shrink-0 rounded-pill px-2.5 py-1 text-xs font-semibold',
                badgeTone,
              )}
            >
              {badgeLabel}
            </span>
          </div>

          <div className="mt-5 rounded-md border border-border bg-surface-soft p-4">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {description}
            </p>
            {isRejected && activeProperty.rejectionReason ? (
              <div className="mt-3 rounded-md border border-danger/30 bg-danger-tint px-3 py-2.5 text-sm text-danger">
                <span className="font-semibold">
                  {t('কারণ:', 'Reason:')}{' '}
                </span>
                {activeProperty.rejectionReason}
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <Button
              fullWidth
              onClick={() => void load(true)}
              disabled={refreshing}
            >
              {refreshing
                ? t('রিফ্রেশ হচ্ছে…', 'Refreshing…')
                : t('স্ট্যাটাস রিফ্রেশ করুন', 'Refresh status')}
            </Button>
            <Link
              to="/properties/new"
              className="inline-flex w-full items-center justify-center gap-2 rounded-button border border-secondary bg-transparent px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
            >
              {t('+ নতুন প্রপার্টি যোগ করুন', '+ Add property')}
            </Link>
          </div>

          {isAdmin ? (
            <Link
              to="/admin"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-button border border-border bg-surface-soft px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-border/40"
            >
              {t('সুপার অ্যাডমিন প্যানেল খুলুন', 'Open Super Admin')}
            </Link>
          ) : null}
        </section>

        {properties.length > 1 ? (
          <section
            className="mt-4 rounded-card border border-border bg-surface-raised p-4"
            aria-label={t('আপনার প্রপার্টিসমূহ', 'Your properties')}
          >
            <h2 className="text-sm font-semibold text-ink">
              {t('অন্যান্য প্রপার্টিতে যান', 'Switch property')}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {t(
                'অনুমোদিত প্রপার্টি নির্বাচন করলে সরাসরি ড্যাশবোর্ডে যেতে পারবেন।',
                'Select an approved property to open its dashboard.',
              )}
            </p>
            <div className="mt-3 divide-y divide-border rounded-md border border-border">
              {properties.map((prop) => {
                const ok = isPropertyOperational(prop);
                const selected = prop.id === activeProperty.id;
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => handleSelectProperty(prop)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-soft',
                      selected && 'bg-primary-tint/50',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {prop.name}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {prop.role === 'owner'
                          ? t('মালিক', 'Owner')
                          : prop.role === 'manager'
                            ? t('ম্যানেজার', 'Manager')
                            : t('কেয়ারটেকার', 'Caretaker')}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-medium',
                        ok
                          ? 'bg-success-tint text-success'
                          : prop.approvalStatus === 'pending'
                            ? 'bg-warning-tint text-warning'
                            : 'bg-danger-tint text-danger',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          ok
                            ? 'bg-success'
                            : prop.approvalStatus === 'pending'
                              ? 'bg-warning'
                              : 'bg-danger',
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

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="text-sm font-medium text-danger transition-opacity hover:opacity-80 disabled:opacity-50"
          >
            {signingOut
              ? t('লগআউট হচ্ছে…', 'Logging out…')
              : t('লগ আউট', 'Log out')}
          </button>
        </div>
      </div>
    </main>
  );
}
