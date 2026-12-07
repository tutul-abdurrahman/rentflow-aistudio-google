import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import Input from '../components/Input';
import KpiCard from '../components/KpiCard';
import Sheet from '../components/Sheet';
import { signOut } from '../lib/auth';
import { cn } from '../lib/cn';
import { useI18n, type I18n } from '../lib/i18n';
import type {
  AdminUserSummary,
  AuditLogEntry,
  Property,
  PropertyApprovalStatus,
  PropertyPlanName,
  SubscriptionStatus,
} from '../lib/types';

type AdminTab = 'overview' | 'properties' | 'users' | 'audit';
type PropertyFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'suspended';

type AdminProperty = Property & { ownerEmail?: string; roomCount?: number };

const SELECT_CLASS =
  'w-full rounded-input border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-ink transition-colors focus:border-border-focus';

function approvalBadge(
  status: PropertyApprovalStatus,
  t: I18n['t'],
): {
  cls: string;
  label: string;
} {
  switch (status) {
    case 'approved':
      return {
        cls: 'bg-success-tint text-success',
        label: t('অনুমোদিত', 'Approved'),
      };
    case 'rejected':
      return {
        cls: 'bg-danger-tint text-danger',
        label: t('বাতিল', 'Rejected'),
      };
    case 'suspended':
      return {
        cls: 'bg-danger-tint text-danger',
        label: t('স্থগিত', 'Suspended'),
      };
    default:
      return {
        cls: 'bg-warning-tint text-warning',
        label: t('অপেক্ষমাণ', 'Pending'),
      };
  }
}

function subscriptionBadge(
  status: SubscriptionStatus,
  t: I18n['t'],
): {
  cls: string;
  label: string;
} {
  switch (status) {
    case 'active':
      return {
        cls: 'bg-success-tint text-success',
        label: t('সক্রিয়', 'Active'),
      };
    case 'expired':
      return {
        cls: 'bg-danger-tint text-danger',
        label: t('মেয়াদ শেষ', 'Expired'),
      };
    case 'suspended':
      return {
        cls: 'bg-danger-tint text-danger',
        label: t('স্থগিত', 'Suspended'),
      };
    default:
      return {
        cls: 'bg-info-tint text-info',
        label: t('ট্রায়াল', 'Trial'),
      };
  }
}

function formatDateIso(iso: string, fmtDate: (d: string) => string): string {
  if (!iso) return '—';
  const day = iso.slice(0, 10);
  return fmtDate(day);
}

export default function AdminDashboard() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, setLang, t, fmt } = useI18n();

  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [hasProperties, setHasProperties] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [properties, setProperties] = useState<AdminProperty[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PropertyFilter>('all');

  const [editing, setEditing] = useState<AdminProperty | null>(null);
  const [formApproval, setFormApproval] =
    useState<PropertyApprovalStatus>('approved');
  const [formPlan, setFormPlan] = useState<PropertyPlanName>('starter');
  const [formRoomLimit, setFormRoomLimit] = useState('25');
  const [formSubStatus, setFormSubStatus] =
    useState<SubscriptionStatus>('active');
  const [formSubEnds, setFormSubEnds] = useState('');
  const [formRejection, setFormRejection] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [rejecting, setRejecting] = useState<AdminProperty | null>(null);
  const [quickRejectReason, setQuickRejectReason] = useState('');

  const [approving, setApproving] = useState<AdminProperty | null>(null);
  const [quickPlan, setQuickPlan] = useState<PropertyPlanName>('starter');
  const [quickRoomLimit, setQuickRoomLimit] = useState('25');
  const [quickSubStatus, setQuickSubStatus] =
    useState<SubscriptionStatus>('active');
  const [quickSubEnds, setQuickSubEnds] = useState('');

  const [signingOut, setSigningOut] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const isAdmin = await repo.isPlatformAdmin();
      setAuthorized(isAdmin);
      setChecking(false);
      if (!isAdmin) {
        setLoading(false);
        return;
      }

      const [myProps, allProps, allUsers, allLogs] = await Promise.all([
        repo.listMyProperties().catch(() => []),
        repo.adminListAllProperties(),
        repo.adminListUsers(),
        repo.adminListAuditLogs(100),
      ]);
      setHasProperties(myProps.length > 0);
      setProperties(allProps);
      setUsers(allUsers);
      setLogs(allLogs);
    } catch {
      setChecking(false);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingProperties = useMemo(
    () => properties.filter((p) => p.approvalStatus === 'pending'),
    [properties],
  );
  const approvedActiveCount = useMemo(
    () =>
      properties.filter(
        (p) =>
          p.approvalStatus === 'approved' &&
          p.subscriptionStatus !== 'expired' &&
          p.subscriptionStatus !== 'suspended',
      ).length,
    [properties],
  );

  const filteredProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (filter !== 'all' && p.approvalStatus !== filter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        (p.ownerEmail ?? '').toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
  }, [properties, filter, search]);

  function openGovernanceSheet(prop: AdminProperty) {
    setActionError(null);
    setEditing(prop);
    setFormApproval(prop.approvalStatus);
    setFormPlan(prop.planName);
    setFormRoomLimit(String(prop.roomLimit));
    setFormSubStatus(prop.subscriptionStatus);
    setFormSubEnds(prop.subscriptionEndsAt ? prop.subscriptionEndsAt.slice(0, 10) : '');
    setFormRejection(prop.rejectionReason ?? '');
  }

  function openQuickApprove(prop: AdminProperty) {
    setActionError(null);
    setApproving(prop);
    setQuickPlan(prop.planName === 'free' ? 'starter' : prop.planName);
    setQuickRoomLimit(String(Math.max(prop.roomLimit, 20)));
    setQuickSubStatus('active');
    setQuickSubEnds(prop.subscriptionEndsAt ? prop.subscriptionEndsAt.slice(0, 10) : '');
  }

  function openQuickReject(prop: AdminProperty) {
    setActionError(null);
    setRejecting(prop);
    setQuickRejectReason(prop.rejectionReason ?? '');
  }

  async function submitGovernance() {
    if (!editing || saving) return;
    const limit = Number.parseInt(formRoomLimit, 10);
    if (!Number.isFinite(limit) || limit < 1) {
      setActionError(
        t('রুম লিমিট অন্তত ১ হতে হবে।', 'Room limit must be at least 1.'),
      );
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await repo.adminReviewProperty({
        propertyId: editing.id,
        approvalStatus: formApproval,
        planName: formPlan,
        roomLimit: limit,
        subscriptionStatus: formSubStatus,
        subscriptionEndsAt: formSubEnds ? `${formSubEnds}T23:59:59.000Z` : null,
        rejectionReason: formApproval === 'rejected' ? formRejection.trim() || null : null,
      });
      setEditing(null);
      setActionSuccess(
        t('প্রপার্টি সেটিংস আপডেট হয়েছে।', 'Property governance updated.'),
      );
      await loadData();
    } catch {
      setActionError(
        t('আপডেট করা যায়নি। আবার চেষ্টা করুন।', 'Could not update. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitQuickApprove() {
    if (!approving || saving) return;
    const limit = Number.parseInt(quickRoomLimit, 10);
    if (!Number.isFinite(limit) || limit < 1) {
      setActionError(
        t('রুম লিমিট অন্তত ১ হতে হবে।', 'Room limit must be at least 1.'),
      );
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await repo.adminReviewProperty({
        propertyId: approving.id,
        approvalStatus: 'approved',
        planName: quickPlan,
        roomLimit: limit,
        subscriptionStatus: quickSubStatus,
        subscriptionEndsAt: quickSubEnds
          ? `${quickSubEnds}T23:59:59.000Z`
          : null,
        rejectionReason: null,
      });
      setApproving(null);
      setActionSuccess(
        t('প্রপার্টি অনুমোদিত হয়েছে।', 'Property approved.'),
      );
      await loadData();
    } catch {
      setActionError(
        t('অনুমোদন করা যায়নি। আবার চেষ্টা করুন।', 'Could not approve. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitQuickReject() {
    if (!rejecting || saving) return;
    setSaving(true);
    setActionError(null);
    try {
      await repo.adminReviewProperty({
        propertyId: rejecting.id,
        approvalStatus: 'rejected',
        planName: rejecting.planName,
        roomLimit: rejecting.roomLimit,
        subscriptionStatus: rejecting.subscriptionStatus,
        subscriptionEndsAt: rejecting.subscriptionEndsAt ?? null,
        rejectionReason: quickRejectReason.trim() || null,
      });
      setRejecting(null);
      setActionSuccess(
        t('প্রপার্টি বাতিল করা হয়েছে।', 'Property rejected.'),
      );
      await loadData();
    } catch {
      setActionError(
        t('বাতিল করা যায়নি। আবার চেষ্টা করুন।', 'Could not reject. Please try again.'),
      );
    } finally {
      setSaving(false);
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

  if (checking || loading) {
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

  if (!authorized) {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
        <div className="mx-auto w-full max-w-md rounded-card border border-border bg-surface-raised p-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger-tint text-danger">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m15 9-6 6M9 9l6 6" />
            </svg>
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">
            {t('প্রবেশাধিকার নেই', 'Access denied')}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {t(
              'এই প্যানেলটি শুধুমাত্র প্ল্যাটফর্ম সুপার অ্যাডমিনের জন্য।',
              'This console is restricted to platform super administrators.',
            )}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex w-full items-center justify-center rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover"
          >
            {t('অ্যাপে ফিরে যান', 'Back to app')}
          </Link>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
        <div className="mx-auto w-full max-w-md">
          <ErrorState {...loadErrorCopy(t)} onRetry={() => void loadData()} />
        </div>
      </main>
    );
  }

  const tabs: { key: AdminTab; label: string; badge?: number }[] = [
    {
      key: 'overview',
      label: t('সারসংক্ষেপ ও অপেক্ষমাণ', 'Overview & Pending'),
      badge: pendingProperties.length > 0 ? pendingProperties.length : undefined,
    },
    {
      key: 'properties',
      label: t('সব প্রপার্টি', 'All Properties'),
    },
    {
      key: 'users',
      label: t('ব্যবহারকারী', 'Users'),
    },
    {
      key: 'audit',
      label: t('অডিট লগ', 'Audit Logs'),
    },
  ];

  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-border bg-surface-raised">
        <div className="mx-auto flex max-w-[80rem] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2 3 7v6c0 5.5 3.8 9.7 9 11 5.2-1.3 9-5.5 9-11V7l-9-5z" />
              </svg>
            </span>
            <div>
              <h1 className="text-lg font-bold text-ink">
                {t('RentFlow সুপার অ্যাডমিন', 'RentFlow Admin')}
              </h1>
              <p className="text-xs text-ink-muted">
                {t(
                  'প্রপার্টি অনুমোদন, প্ল্যান ও প্ল্যাটফর্ম অডিট',
                  'Property approvals, governance & platform audit',
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasProperties ? (
              <Link
                to="/"
                className="inline-flex items-center rounded-button border border-secondary px-3.5 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-secondary-hover"
              >
                {t('অ্যাপে ফিরুন', 'Back to App')}
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="inline-flex items-center rounded-button border border-border bg-surface-soft px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-border/40"
            >
              {lang === 'bn' ? 'English' : t('বাংলা', 'বাংলা')}
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex items-center rounded-button border border-danger px-3 py-2 text-xs font-semibold text-danger transition-colors hover:bg-danger-tint disabled:opacity-50"
            >
              {t('লগ আউট', 'Log out')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[80rem] px-4 py-6 sm:px-6 lg:px-8">
        {actionSuccess ? (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-card border border-success/30 bg-success-tint px-4 py-3 text-sm font-medium text-success">
            <span>{actionSuccess}</span>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="text-xs font-semibold underline"
            >
              {t('বন্ধ করুন', 'Dismiss')}
            </button>
          </div>
        ) : null}

        <div
          className="flex flex-wrap gap-2 border-b border-border pb-3"
          role="tablist"
          aria-label={t('অ্যাডমিন বিভাগ', 'Admin sections')}
        >
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.key)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-pill px-4 py-2 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-primary text-on-primary'
                    : 'border border-border bg-surface-raised text-ink-muted hover:bg-surface-soft hover:text-ink',
                )}
              >
                <span>{item.label}</span>
                {item.badge !== undefined ? (
                  <span
                    className={cn(
                      'rounded-pill px-2 py-0.5 text-xs font-bold',
                      active
                        ? 'bg-surface-raised text-ink'
                        : 'bg-warning-tint text-warning',
                    )}
                  >
                    {fmt.digits(item.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {tab === 'overview' ? (
          <section className="mt-5 space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard
                label={t('মোট প্রপার্টি', 'Total properties')}
                value={fmt.number(properties.length)}
              />
              <KpiCard
                label={t('অনুমোদনের অপেক্ষায়', 'Pending approvals')}
                value={fmt.number(pendingProperties.length)}
                trend={
                  pendingProperties.length > 0
                    ? {
                        text: t('রিভিউ প্রয়োজন', 'Needs review'),
                        tone: 'warning',
                      }
                    : undefined
                }
              />
              <KpiCard
                label={t('অনুমোদিত সক্রিয়', 'Approved active')}
                value={fmt.number(approvedActiveCount)}
                trend={{
                  text: t('সচল', 'Operational'),
                  tone: 'success',
                }}
              />
              <KpiCard
                label={t('মোট ব্যবহারকারী', 'Total users')}
                value={fmt.number(users.length)}
              />
            </div>

            <div className="rounded-card border border-border bg-surface-raised">
              <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    {t('অপেক্ষমাণ অনুমোদন তালিকা', 'Pending approval queue')}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {t(
                      'নতুন প্রপার্টিগুলো এক ক্লিকে অনুমোদন বা বাতিল করুন।',
                      'Approve or reject newly submitted properties.',
                    )}
                  </p>
                </div>
                <Button variant="ghost" onClick={() => void loadData()}>
                  {t('রিফ্রেশ', 'Refresh')}
                </Button>
              </div>

              {pendingProperties.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={t('কোনো অপেক্ষমাণ প্রপার্টি নেই', 'No pending approvals')}
                    caption={t(
                      'সব নতুন প্রপার্টির রিভিউ সম্পন্ন হয়েছে।',
                      'All submitted properties have been reviewed.',
                    )}
                  />
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {pendingProperties.map((prop) => (
                    <div
                      key={prop.id}
                      className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-ink">
                            {prop.name}
                          </h3>
                          <span className="rounded-pill bg-warning-tint px-2 py-0.5 text-xs font-medium text-warning">
                            {t('অপেক্ষমাণ', 'Pending')}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-ink-muted">
                          {prop.ownerName || '—'}
                          {prop.ownerEmail ? ` · ${prop.ownerEmail}` : ''}
                          {prop.ownerPhone ? ` · ${fmt.phone(prop.ownerPhone)}` : ''}
                        </p>
                        {prop.address ? (
                          <p className="mt-0.5 text-xs text-ink-faint">
                            {prop.address}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button onClick={() => openQuickApprove(prop)}>
                          {t('অনুমোদন করুন', 'Approve')}
                        </Button>
                        <Button
                          variant="danger"
                          onClick={() => openQuickReject(prop)}
                        >
                          {t('বাতিল করুন', 'Reject')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {tab === 'properties' ? (
          <section className="mt-5 space-y-4">
            <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4 md:flex-row md:items-end">
              <div className="flex-1">
                <Input
                  label={t('প্রপার্টি খুঁজুন', 'Search properties')}
                  placeholder={t(
                    'বাড়ির নাম, মালিক বা ইমেইল…',
                    'Property name, owner or email…',
                  )}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-full md:w-52">
                <label
                  htmlFor="admin-prop-filter"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  {t('স্ট্যাটাস ফিল্টার', 'Filter status')}
                </label>
                <select
                  id="admin-prop-filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as PropertyFilter)}
                  className={SELECT_CLASS}
                >
                  <option value="all">{t('সবগুলো', 'All')}</option>
                  <option value="pending">{t('অপেক্ষমাণ', 'Pending')}</option>
                  <option value="approved">{t('অনুমোদিত', 'Approved')}</option>
                  <option value="rejected">{t('বাতিল', 'Rejected')}</option>
                  <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
                </select>
              </div>
            </div>

            {filteredProperties.length === 0 ? (
              <EmptyState
                title={t('কোনো প্রপার্টি পাওয়া যায়নি', 'No properties found')}
                caption={t(
                  'সার্চ বা ফিল্টার পরিবর্তন করে আবার দেখুন।',
                  'Try adjusting your search or filter.',
                )}
              />
            ) : (
              <div className="divide-y divide-border rounded-card border border-border bg-surface-raised">
                {filteredProperties.map((prop) => {
                  const appr = approvalBadge(prop.approvalStatus, t);
                  const sub = subscriptionBadge(prop.subscriptionStatus, t);
                  const roomCount = prop.roomCount ?? 0;

                  return (
                    <div
                      key={prop.id}
                      className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-ink">
                            {prop.name}
                          </h3>
                          <span
                            className={cn(
                              'rounded-pill px-2.5 py-0.5 text-xs font-medium',
                              appr.cls,
                            )}
                          >
                            {appr.label}
                          </span>
                          <span className="rounded-pill bg-primary-tint px-2.5 py-0.5 text-xs font-semibold uppercase text-primary">
                            {prop.planName}
                          </span>
                          <span
                            className={cn(
                              'rounded-pill px-2.5 py-0.5 text-xs font-medium',
                              sub.cls,
                            )}
                          >
                            {sub.label}
                          </span>
                        </div>
                        <p className="text-sm text-ink-muted">
                          {prop.ownerName || '—'}
                          {prop.ownerEmail ? ` · ${prop.ownerEmail}` : ''}
                        </p>
                        <p className="text-xs text-ink-faint">
                          {t('রুম সীমা:', 'Room usage:')}{' '}
                          {fmt.number(roomCount)} / {fmt.number(prop.roomLimit)}
                          {prop.subscriptionEndsAt
                            ? ` · ${t('মেয়াদ:', 'Ends:')} ${formatDateIso(prop.subscriptionEndsAt, fmt.date)}`
                            : ''}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <Button
                          variant="secondary"
                          onClick={() => openGovernanceSheet(prop)}
                        >
                          {t('গভর্ন্যান্স সম্পাদনা', 'Edit governance')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {tab === 'users' ? (
          <section className="mt-5">
            {users.length === 0 ? (
              <EmptyState
                title={t('কোনো ব্যবহারকারী নেই', 'No users found')}
              />
            ) : (
              <div className="divide-y divide-border rounded-card border border-border bg-surface-raised">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {u.ownerName || t('নাম নেই', 'Unnamed')}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {u.email || '—'}
                        {u.phone ? ` · ${fmt.phone(u.phone)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="rounded-pill bg-surface-soft px-2.5 py-1 font-medium text-ink">
                        {fmt.number(u.propertyCount)}{' '}
                        {t('প্রপার্টি', 'properties')}
                      </span>
                      <span>
                        {t('যোগদান:', 'Joined:')}{' '}
                        {formatDateIso(u.createdAt, fmt.date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === 'audit' ? (
          <section className="mt-5">
            {logs.length === 0 ? (
              <EmptyState
                title={t('কোনো অডিট লগ নেই', 'No audit logs')}
                caption={t(
                  'প্ল্যাটফর্মের গুরুত্বপূর্ণ কার্যক্রম এখানে দেখা যাবে।',
                  'Platform-wide actions will appear here.',
                )}
              />
            ) : (
              <div className="divide-y divide-border rounded-card border border-border bg-surface-raised">
                {logs.map((entry) => (
                  <div key={entry.id} className="space-y-1 px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-pill bg-primary-tint px-2.5 py-0.5 text-xs font-semibold text-primary">
                          {entry.action}
                        </span>
                        <span className="text-xs font-medium text-ink">
                          {entry.entityType}
                          {entry.entityId ? ` · ${entry.entityId}` : ''}
                        </span>
                      </div>
                      <span className="text-xs text-ink-faint">
                        {formatDateIso(entry.createdAt, fmt.date)}{' '}
                        {entry.createdAt.slice(11, 16)}
                      </span>
                    </div>
                    {Object.keys(entry.detail).length > 0 ? (
                      <p className="break-all text-xs text-ink-muted">
                        {JSON.stringify(entry.detail)}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </main>

      {/* Quick Approve Sheet */}
      <Sheet
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        ariaLabel={t('প্রপার্টি অনুমোদন', 'Approve property')}
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-ink">
              {t('প্রপার্টি অনুমোদন করুন', 'Approve property')}
            </h2>
            <p className="text-sm text-ink-muted">{approving?.name}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-plan"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('প্ল্যান', 'Plan')}
              </label>
              <select
                id="quick-plan"
                value={quickPlan}
                onChange={(e) => setQuickPlan(e.target.value as PropertyPlanName)}
                className={SELECT_CLASS}
              >
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <Input
              label={t('রুম লিমিট', 'Room limit')}
              type="number"
              inputMode="numeric"
              min={1}
              value={quickRoomLimit}
              onChange={(e) => setQuickRoomLimit(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-sub-status"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('সাবস্ক্রিপশন', 'Subscription')}
              </label>
              <select
                id="quick-sub-status"
                value={quickSubStatus}
                onChange={(e) =>
                  setQuickSubStatus(e.target.value as SubscriptionStatus)
                }
                className={SELECT_CLASS}
              >
                <option value="trial">{t('ট্রায়াল', 'Trial')}</option>
                <option value="active">{t('সক্রিয়', 'Active')}</option>
              </select>
            </div>
            <Input
              label={t('মেয়াদ শেষ (ঐচ্ছিক)', 'Expires at (optional)')}
              type="date"
              value={quickSubEnds}
              onChange={(e) => setQuickSubEnds(e.target.value)}
            />
          </div>

          {actionError ? (
            <p className="text-xs font-medium text-danger">{actionError}</p>
          ) : null}

          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setApproving(null)}
            >
              {t('বাতিল', 'Cancel')}
            </Button>
            <Button
              className="flex-1"
              disabled={saving}
              onClick={() => void submitQuickApprove()}
            >
              {saving
                ? t('সেভ হচ্ছে…', 'Saving…')
                : t('অনুমোদন করুন', 'Approve')}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* Quick Reject Sheet */}
      <Sheet
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        ariaLabel={t('প্রপার্টি বাতিল', 'Reject property')}
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-ink">
              {t('প্রপার্টি বাতিল করুন', 'Reject property')}
            </h2>
            <p className="text-sm text-ink-muted">{rejecting?.name}</p>
          </div>

          <div>
            <label
              htmlFor="quick-reject-reason"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              {t('বাতিলের কারণ', 'Rejection reason')}
            </label>
            <textarea
              id="quick-reject-reason"
              rows={3}
              value={quickRejectReason}
              onChange={(e) => setQuickRejectReason(e.target.value)}
              placeholder={t(
                'মালিক যে কারণটি দেখতে পাবেন…',
                'Reason shown to the property owner…',
              )}
              className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-sm text-ink placeholder:text-ink-faint focus:border-border-focus"
            />
          </div>

          {actionError ? (
            <p className="text-xs font-medium text-danger">{actionError}</p>
          ) : null}

          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setRejecting(null)}
            >
              {t('ফিরে যান', 'Cancel')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={saving}
              onClick={() => void submitQuickReject()}
            >
              {saving
                ? t('বাতিল হচ্ছে…', 'Rejecting…')
                : t('বাতিল নিশ্চিত করুন', 'Confirm reject')}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* Edit Governance Sheet */}
      <Sheet
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        ariaLabel={t('প্রপার্টি গভর্ন্যান্স', 'Edit property governance')}
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-ink">
              {t('গভর্ন্যান্স সম্পাদনা', 'Edit governance')}
            </h2>
            <p className="text-sm text-ink-muted">{editing?.name}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="gov-approval"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('অনুমোদন অবস্থা', 'Approval status')}
              </label>
              <select
                id="gov-approval"
                value={formApproval}
                onChange={(e) =>
                  setFormApproval(e.target.value as PropertyApprovalStatus)
                }
                className={SELECT_CLASS}
              >
                <option value="pending">{t('অপেক্ষমাণ', 'Pending')}</option>
                <option value="approved">{t('অনুমোদিত', 'Approved')}</option>
                <option value="rejected">{t('বাতিল', 'Rejected')}</option>
                <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="gov-plan"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('প্ল্যান', 'Plan')}
              </label>
              <select
                id="gov-plan"
                value={formPlan}
                onChange={(e) => setFormPlan(e.target.value as PropertyPlanName)}
                className={SELECT_CLASS}
              >
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('রুম লিমিট', 'Room limit')}
              type="number"
              inputMode="numeric"
              min={1}
              value={formRoomLimit}
              onChange={(e) => setFormRoomLimit(e.target.value)}
            />
            <div>
              <label
                htmlFor="gov-sub-status"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('সাবস্ক্রিপশন', 'Subscription')}
              </label>
              <select
                id="gov-sub-status"
                value={formSubStatus}
                onChange={(e) =>
                  setFormSubStatus(e.target.value as SubscriptionStatus)
                }
                className={SELECT_CLASS}
              >
                <option value="trial">{t('ট্রায়াল', 'Trial')}</option>
                <option value="active">{t('সক্রিয়', 'Active')}</option>
                <option value="expired">{t('মেয়াদ শেষ', 'Expired')}</option>
                <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
              </select>
            </div>
          </div>

          <Input
            label={t('মেয়াদ শেষ (ঐচ্ছিক)', 'Subscription ends (optional)')}
            type="date"
            value={formSubEnds}
            onChange={(e) => setFormSubEnds(e.target.value)}
          />

          {formApproval === 'rejected' ? (
            <div>
              <label
                htmlFor="gov-reject-reason"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                {t('বাতিলের কারণ', 'Rejection reason')}
              </label>
              <textarea
                id="gov-reject-reason"
                rows={2}
                value={formRejection}
                onChange={(e) => setFormRejection(e.target.value)}
                className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-sm text-ink focus:border-border-focus"
              />
            </div>
          ) : null}

          {actionError ? (
            <p className="text-xs font-medium text-danger">{actionError}</p>
          ) : null}

          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setEditing(null)}
            >
              {t('বাতিল', 'Cancel')}
            </Button>
            <Button
              className="flex-1"
              disabled={saving}
              onClick={() => void submitGovernance()}
            >
              {saving ? t('সেভ হচ্ছে…', 'Saving…') : t('সেভ করুন', 'Save')}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
