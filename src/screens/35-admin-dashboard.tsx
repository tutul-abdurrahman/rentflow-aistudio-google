import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button, { buttonClass } from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import {
  AlertIcon,
  CheckCircleIcon,
  LogOutIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from '../components/Icons';
import Input from '../components/Input';
import KpiCard from '../components/KpiCard';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
import { signOut } from '../lib/auth';
import { cn } from '../lib/cn';
import type { AdminCreateOrInviteUserInput } from '../lib/repository/types';
import { useI18n, type I18n, type Lang } from '../lib/i18n';
import {
  BUILDING_PLAN,
  CANONICAL_PLANS,
  STARTER_PLAN,
  calculatePlanPricing,
  getPlanDefinition,
  normalizePlanKey,
  planOptionLabel,
  planShortLabel,
  type CanonicalPlanKey,
} from '../lib/plans';
import type {
  AdminUserMembership,
  AdminUserSummary,
  AuditLogEntry,
  Property,
  PropertyApprovalStatus,
  PropertyRole,
  SubscriptionStatus,
} from '../lib/types';

type AdminTab = 'overview' | 'properties' | 'users' | 'audit';
type PropertyFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'suspended';
type UserStatusFilter = 'all' | 'admin' | 'active' | 'disabled';
type AuditFilter = 'all' | 'property' | 'user';
type AddUserMode = 'invite' | 'create';
type PropTargetMode = 'none' | 'existing' | 'new';

type AdminProperty = Property & { ownerEmail?: string; roomCount?: number };

function addMonthsIsoDate(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function validatePlanRoomLimit(
  plan: CanonicalPlanKey,
  rawLimit: string,
  t: I18n['t'],
): { ok: true; limit: number } | { ok: false; error: string } {
  const def = getPlanDefinition(plan);
  const limit = Number.parseInt(rawLimit, 10);
  if (!Number.isFinite(limit) || limit < def.minRooms || limit > def.maxRooms) {
    return {
      ok: false,
      error:
        plan === 'free'
          ? t(
              `স্টার্টার প্ল্যানের রুম লিমিট ${def.minRooms} থেকে ${def.maxRooms}-এর মধ্যে হতে হবে। ৪+ রুম হলে বিল্ডিং প্ল্যান নিন।`,
              `Starter room limit must be between ${def.minRooms} and ${def.maxRooms}. Switch to Building Per-Room for 4+ rooms.`,
            )
          : t(
              `বিল্ডিং প্ল্যানের রুম লিমিট ${def.minRooms} থেকে ${def.maxRooms}-এর মধ্যে হতে হবে।`,
              `Building Per-Room limit must be between ${def.minRooms} and ${def.maxRooms}.`,
            ),
    };
  }
  return { ok: true, limit };
}

function planFeeHint(
  plan: CanonicalPlanKey,
  rawLimit: string,
  t: I18n['t'],
  fmt: I18n['fmt'],
): string {
  if (plan === 'free') {
    return t(
      `অনুমোদিত সীমা: ${fmt.digits(STARTER_PLAN.minRooms)}–${fmt.digits(STARTER_PLAN.maxRooms)} রুম · ৬ মাস ৳০ ফ্রি`,
      `Allowed limit: ${STARTER_PLAN.minRooms}–${STARTER_PLAN.maxRooms} rooms · ৳0 for 6 months`,
    );
  }
  const parsed = Number.parseInt(rawLimit, 10);
  const rooms = Number.isFinite(parsed)
    ? Math.max(BUILDING_PLAN.minRooms, Math.min(BUILDING_PLAN.maxRooms, parsed))
    : BUILDING_PLAN.defaultRoomLimit;
  const pricing = calculatePlanPricing(rooms, 'building');
  return t(
    `সীমা: ${fmt.digits(BUILDING_PLAN.minRooms)}–${fmt.digits(BUILDING_PLAN.maxRooms)} রুম · ${fmt.digits(rooms)} রুম = ${fmt.taka(pricing.monthly)}/মাস বা ${fmt.taka(pricing.annual)}/বছর (২ মাস ফ্রি)`,
    `Range: ${BUILDING_PLAN.minRooms}–${BUILDING_PLAN.maxRooms} rooms · ${rooms} rooms = ${fmt.taka(pricing.monthly)}/mo or ${fmt.taka(pricing.annual)}/yr (2 mo free)`,
  );
}

function approvalBadge(
  status: PropertyApprovalStatus,
  t: I18n['t'],
): { cls: string; label: string } {
  switch (status) {
    case 'approved':
      return {
        cls: 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
        label: t('অনুমোদিত', 'Approved'),
      };
    case 'rejected':
      return {
        cls: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
        label: t('বাতিল', 'Rejected'),
      };
    case 'suspended':
      return {
        cls: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
        label: t('স্থগিত', 'Suspended'),
      };
    default:
      return {
        cls: 'border border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]',
        label: t('অপেক্ষমাণ', 'Pending'),
      };
  }
}

function subscriptionBadge(
  status: SubscriptionStatus,
  t: I18n['t'],
): { cls: string; label: string } {
  switch (status) {
    case 'active':
      return {
        cls: 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
        label: t('সক্রিয়', 'Active'),
      };
    case 'expired':
      return {
        cls: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
        label: t('মেয়াদ শেষ', 'Expired'),
      };
    case 'suspended':
      return {
        cls: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
        label: t('স্থগিত', 'Suspended'),
      };
    default:
      return {
        cls: 'border border-[#D7DD7E] bg-[#F6F8D4] text-[#565E0E]',
        label: t('ট্রায়াল', 'Trial'),
      };
  }
}

function roleLabel(role: PropertyRole, t: I18n['t']): string {
  if (role === 'owner') return t('মালিক', 'Owner');
  if (role === 'manager') return t('ম্যানেজার', 'Manager');
  return t('কেয়ারটেকার', 'Caretaker');
}

function roleBadgeClasses(role: PropertyRole): { wrap: string; role: string } {
  if (role === 'manager') {
    return {
      wrap: 'border-[#8CC3DD] bg-[#EDF7FC] text-[#18264E]',
      role: 'text-[#0B6992]',
    };
  }
  if (role === 'caretaker') {
    return {
      wrap: 'border-[#D7DD7E] bg-[#F6F8D4] text-[#18264E]',
      role: 'text-[#565E0E]',
    };
  }
  return {
    wrap: 'border-[#C2D1EE] bg-[#EBF0FA] text-[#18264E]',
    role: 'text-[#2A468E]',
  };
}

function isUserActive(user: AdminUserSummary): boolean {
  if (user.memberships.length === 0) return true;
  return user.memberships.some((m) => m.status === 'active');
}

function auditCategory(entry: AuditLogEntry): 'property' | 'user' {
  if (
    entry.entityType === 'profile' ||
    entry.entityType === 'property_member' ||
    entry.entityType === 'property_invite' ||
    entry.action.includes('user') ||
    entry.action.includes('membership') ||
    entry.action.includes('invite')
  ) {
    return 'user';
  }
  return 'property';
}

function formatDateIso(iso: string, fmtDate: (d: string) => string): string {
  if (!iso) return '—';
  return fmtDate(iso.slice(0, 10));
}

function mapAdminError(err: unknown, t: I18n['t']): string {
  const code = err instanceof Error ? err.message : '';
  if (code.includes('LAST_ADMIN_REQUIRED')) {
    return t(
      'অন্তত একজন প্ল্যাটফর্ম সুপার অ্যাডমিন থাকতে হবে। অন্য কাউকে অ্যাডমিন করে তারপর সরান।',
      'At least one platform super admin must remain. Promote another admin first.',
    );
  }
  if (code.includes('LAST_OWNER_REQUIRED')) {
    return t(
      'প্রতিটি প্রপার্টিতে অন্তত একজন সক্রিয় মালিক থাকতে হবে। অন্য কাউকে মালিক করে তারপর পরিবর্তন করুন।',
      'Each property must keep at least one active owner. Assign another owner first.',
    );
  }
  if (code.includes('USER_EXISTS')) {
    return t(
      'এই ইমেইল দিয়ে আগে থেকেই একটি অ্যাকাউন্ট আছে।',
      'An account with this email already exists.',
    );
  }
  if (code.includes('WEAK_PASSWORD')) {
    return t(
      'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।',
      'Temporary password must be at least 6 characters.',
    );
  }
  if (code.includes('EMAIL_REQUIRED')) {
    return t(
      'সঠিক ইমেইল ঠিকানা দিন।',
      'Please enter a valid email address.',
    );
  }
  if (code.includes('PROPERTY_NOT_FOUND')) {
    return t(
      'নির্বাচিত প্রপার্টি পাওয়া যায়নি।',
      'Selected property could not be found.',
    );
  }
  if (code.includes('USER_NOT_FOUND')) {
    return t(
      'ব্যবহারকারী খুঁজে পাওয়া যায়নি।',
      'User record could not be found.',
    );
  }
  if (code.includes('ADMIN_EDGE_FN_UNAVAILABLE')) {
    return t(
      'সরাসরি ইউজার তৈরির জন্য "admin-create-user" Edge Function এখনো ডিপ্লয় করা নেই। "ইমেইলে ইনভাইট" ব্যবহার করুন অথবা Edge Function ডিপ্লয় করুন।',
      'The "admin-create-user" Edge Function is not deployed yet. Switch to "Invite by Email" or deploy the Edge Function.',
    );
  }
  return t(
    'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।',
    'Action could not be completed. Please try again.',
  );
}

export default function AdminDashboard() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, setLang, t, fmt } = useI18n();

  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [properties, setProperties] = useState<AdminProperty[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  // Properties filters
  const [propSearch, setPropSearch] = useState('');
  const [propFilter, setPropFilter] = useState<PropertyFilter>('all');

  // Users filters
  const [userSearch, setUserSearch] = useState('');
  const [userPropFilter, setUserPropFilter] = useState('all');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | PropertyRole>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<UserStatusFilter>('all');

  // Audit filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');

  // Banners
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Sheet: Edit Governance
  const [editing, setEditing] = useState<AdminProperty | null>(null);
  const [formApproval, setFormApproval] =
    useState<PropertyApprovalStatus>('approved');
  const [formPlan, setFormPlan] = useState<CanonicalPlanKey>('building');
  const [formRoomLimit, setFormRoomLimit] = useState('20');
  const [formSubStatus, setFormSubStatus] =
    useState<SubscriptionStatus>('active');
  const [formSubEnds, setFormSubEnds] = useState('');
  const [formRejection, setFormRejection] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sheet: Quick Reject
  const [rejecting, setRejecting] = useState<AdminProperty | null>(null);
  const [quickRejectReason, setQuickRejectReason] = useState('');

  // Sheet: Quick Approve
  const [approving, setApproving] = useState<AdminProperty | null>(null);
  const [quickPlan, setQuickPlan] = useState<CanonicalPlanKey>('building');
  const [quickRoomLimit, setQuickRoomLimit] = useState('20');
  const [quickSubStatus, setQuickSubStatus] =
    useState<SubscriptionStatus>('active');
  const [quickSubEnds, setQuickSubEnds] = useState('');

  // Sheet: Edit User & Memberships
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [euName, setEuName] = useState('');
  const [euPhone, setEuPhone] = useState('');
  const [euLang, setEuLang] = useState<'bn' | 'en'>('bn');
  const [euIsAdmin, setEuIsAdmin] = useState(false);
  const [euAssignPropId, setEuAssignPropId] = useState('');
  const [euAssignRole, setEuAssignRole] = useState<PropertyRole>('manager');
  const [euSaving, setEuSaving] = useState(false);
  const [euMemBusyKey, setEuMemBusyKey] = useState<string | null>(null);
  const [euError, setEuError] = useState<string | null>(null);
  const [euNotice, setEuNotice] = useState<string | null>(null);

  // Sheet: Add / Invite User & Property
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [auMode, setAuMode] = useState<AddUserMode>('invite');
  const [auName, setAuName] = useState('');
  const [auPhone, setAuPhone] = useState('');
  const [auEmail, setAuEmail] = useState('');
  const [auPassword, setAuPassword] = useState('');
  const [auRole, setAuRole] = useState<PropertyRole>('owner');
  const [auLang, setAuLang] = useState<'bn' | 'en'>('bn');
  const [auIsAdmin, setAuIsAdmin] = useState(false);
  const [auPropTarget, setAuPropTarget] = useState<PropTargetMode>('existing');
  const [auExistingPropId, setAuExistingPropId] = useState('');
  const [auNewPropName, setAuNewPropName] = useState('');
  const [auNewPropAddr, setAuNewPropAddr] = useState('');
  const [auNewPropPlan, setAuNewPropPlan] = useState<CanonicalPlanKey>('building');
  const [auNewPropLimit, setAuNewPropLimit] = useState('20');
  const [auNewPropApproval, setAuNewPropApproval] =
    useState<PropertyApprovalStatus>('approved');
  const [auNewPropSubStatus, setAuNewPropSubStatus] =
    useState<SubscriptionStatus>('active');
  const [auSaving, setAuSaving] = useState(false);
  const [auError, setAuError] = useState<string | null>(null);
  const [auEdgeFnUnavailable, setAuEdgeFnUnavailable] = useState(false);

  const [signingOut, setSigningOut] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError(false);
      try {
        const isAdmin = await repo.isPlatformAdmin();
        setAuthorized(isAdmin);
        setChecking(false);
        if (!isAdmin) {
          setLoading(false);
          return;
        }

        const [allProps, allUsers, allLogs] = await Promise.all([
          repo.adminListAllProperties(),
          repo.adminListUsers(),
          repo.adminListAuditLogs(100),
        ]);
        setProperties(allProps);
        setUsers(allUsers);
        setLogs(allLogs);
      } catch {
        setChecking(false);
        if (!silent) {
          setError(true);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [repo],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  function handleLanguageSwitch(next: Lang) {
    setLang(next);
    void repo.updateProfileLanguage(next).catch(() => {});
  }

  const editingUser = useMemo(
    () => users.find((u) => u.id === editingUserId) ?? null,
    [users, editingUserId],
  );

  const propertyMap = useMemo(() => {
    const map = new Map<string, AdminProperty>();
    for (const p of properties) map.set(p.id, p);
    return map;
  }, [properties]);

  const userMap = useMemo(() => {
    const map = new Map<string, AdminUserSummary>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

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
    const q = propSearch.trim().toLowerCase();
    return properties.filter((p) => {
      if (propFilter !== 'all' && p.approvalStatus !== propFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        (p.ownerEmail ?? '').toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
  }, [properties, propFilter, propSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (q) {
        const matchText =
          u.ownerName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q);
        if (!matchText) return false;
      }

      if (userPropFilter === 'unassigned') {
        if (u.memberships.length > 0) return false;
      } else if (userPropFilter !== 'all') {
        if (!u.memberships.some((m) => m.propertyId === userPropFilter)) {
          return false;
        }
      }

      if (userRoleFilter !== 'all') {
        const matchingMembership = u.memberships.some(
          (m) =>
            m.role === userRoleFilter &&
            (userPropFilter === 'all' ||
              userPropFilter === 'unassigned' ||
              m.propertyId === userPropFilter),
        );
        if (!matchingMembership) return false;
      }

      const active = isUserActive(u);
      if (userStatusFilter === 'admin' && !u.isAdmin) return false;
      if (userStatusFilter === 'active' && !active) return false;
      if (userStatusFilter === 'disabled' && active) return false;

      return true;
    });
  }, [users, userSearch, userPropFilter, userRoleFilter, userStatusFilter]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (auditFilter !== 'all' && auditCategory(entry) !== auditFilter) {
        return false;
      }
      if (!q) return true;
      const actorName = entry.actorId
        ? (userMap.get(entry.actorId)?.ownerName ?? entry.actorId)
        : '';
      const propName = entry.propertyId
        ? (propertyMap.get(entry.propertyId)?.name ?? entry.propertyId)
        : '';
      const detailStr = JSON.stringify(entry.detail).toLowerCase();
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.entityType.toLowerCase().includes(q) ||
        (entry.entityId ?? '').toLowerCase().includes(q) ||
        actorName.toLowerCase().includes(q) ||
        propName.toLowerCase().includes(q) ||
        detailStr.includes(q)
      );
    });
  }, [logs, auditFilter, auditSearch, userMap, propertyMap]);

  const availableAssignProperties = useMemo(() => {
    if (!editingUser) return properties;
    const assigned = new Set(editingUser.memberships.map((m) => m.propertyId));
    return properties.filter((p) => !assigned.has(p.id));
  }, [editingUser, properties]);

  // Keep assign select defaulted to an available property
  useEffect(() => {
    if (!editingUser) return;
    if (
      availableAssignProperties.length > 0 &&
      !availableAssignProperties.some((p) => p.id === euAssignPropId)
    ) {
      setEuAssignPropId(availableAssignProperties[0].id);
    } else if (availableAssignProperties.length === 0) {
      setEuAssignPropId('');
    }
  }, [editingUser, availableAssignProperties, euAssignPropId]);

  function openGovernanceSheet(prop: AdminProperty) {
    const normalized = normalizePlanKey(prop.planName);
    setActionError(null);
    setEditing(prop);
    setFormApproval(prop.approvalStatus);
    setFormPlan(normalized);
    setFormRoomLimit(
      String(
        normalized === 'free'
          ? Math.min(STARTER_PLAN.maxRooms, Math.max(STARTER_PLAN.minRooms, prop.roomLimit))
          : Math.max(BUILDING_PLAN.minRooms, prop.roomLimit),
      ),
    );
    setFormSubStatus(prop.subscriptionStatus);
    setFormSubEnds(
      prop.subscriptionEndsAt ? prop.subscriptionEndsAt.slice(0, 10) : '',
    );
    setFormRejection(prop.rejectionReason ?? '');
  }

  function handleFormPlanChange(nextPlan: CanonicalPlanKey) {
    setFormPlan(nextPlan);
    const current = Number.parseInt(formRoomLimit, 10);
    if (nextPlan === 'free') {
      if (!Number.isFinite(current) || current < 1 || current > STARTER_PLAN.maxRooms) {
        setFormRoomLimit(String(STARTER_PLAN.defaultRoomLimit));
      }
      if (!formSubEnds) {
        setFormSubEnds(addMonthsIsoDate(STARTER_PLAN.freeMonths ?? 6));
      }
    } else if (!Number.isFinite(current) || current < BUILDING_PLAN.minRooms) {
      setFormRoomLimit(String(BUILDING_PLAN.defaultRoomLimit));
    }
  }

  function openQuickApprove(prop: AdminProperty) {
    const normalized = normalizePlanKey(prop.planName);
    setActionError(null);
    setApproving(prop);
    setQuickPlan(normalized);
    if (normalized === 'free') {
      setQuickRoomLimit(String(STARTER_PLAN.defaultRoomLimit));
      setQuickSubStatus('active');
      setQuickSubEnds(
        prop.subscriptionEndsAt
          ? prop.subscriptionEndsAt.slice(0, 10)
          : addMonthsIsoDate(STARTER_PLAN.freeMonths ?? 6),
      );
    } else {
      setQuickRoomLimit(String(Math.max(prop.roomLimit, BUILDING_PLAN.minRooms)));
      setQuickSubStatus('active');
      setQuickSubEnds(
        prop.subscriptionEndsAt
          ? prop.subscriptionEndsAt.slice(0, 10)
          : addDaysIsoDate(14),
      );
    }
  }

  function handleQuickPlanChange(nextPlan: CanonicalPlanKey) {
    setQuickPlan(nextPlan);
    const current = Number.parseInt(quickRoomLimit, 10);
    if (nextPlan === 'free') {
      if (!Number.isFinite(current) || current < 1 || current > STARTER_PLAN.maxRooms) {
        setQuickRoomLimit(String(STARTER_PLAN.defaultRoomLimit));
      }
      setQuickSubEnds(addMonthsIsoDate(STARTER_PLAN.freeMonths ?? 6));
    } else {
      if (!Number.isFinite(current) || current < BUILDING_PLAN.minRooms) {
        setQuickRoomLimit(String(BUILDING_PLAN.defaultRoomLimit));
      }
      setQuickSubEnds(addDaysIsoDate(14));
    }
  }

  function openQuickReject(prop: AdminProperty) {
    setActionError(null);
    setRejecting(prop);
    setQuickRejectReason(prop.rejectionReason ?? '');
  }

  function openEditUserSheet(user: AdminUserSummary) {
    setEditingUserId(user.id);
    setEuName(user.ownerName);
    setEuPhone(user.phone);
    setEuLang(user.language);
    setEuIsAdmin(user.isAdmin);
    setEuAssignRole('manager');
    setEuError(null);
    setEuNotice(null);
    const assigned = new Set(user.memberships.map((m) => m.propertyId));
    const firstAvail = properties.find((p) => !assigned.has(p.id));
    setEuAssignPropId(firstAvail?.id ?? '');
  }

  function openAddUserSheet() {
    setAuMode('invite');
    setAuName('');
    setAuPhone('');
    setAuEmail('');
    setAuPassword('');
    setAuRole('owner');
    setAuLang(lang);
    setAuIsAdmin(false);
    setAuPropTarget(properties.length > 0 ? 'existing' : 'new');
    setAuExistingPropId(properties[0]?.id ?? '');
    setAuNewPropName('');
    setAuNewPropAddr('');
    setAuNewPropPlan('building');
    setAuNewPropLimit('20');
    setAuNewPropApproval('approved');
    setAuNewPropSubStatus('active');
    setAuError(null);
    setAuEdgeFnUnavailable(false);
    setAddUserOpen(true);
  }

  async function submitGovernance() {
    if (!editing || saving) return;
    const check = validatePlanRoomLimit(formPlan, formRoomLimit, t);
    if (!check.ok) {
      setActionError(check.error);
      return;
    }
    const limit = check.limit;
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
        rejectionReason:
          formApproval === 'rejected' ? formRejection.trim() || null : null,
      });
      setEditing(null);
      setActionSuccess(
        t('প্রপার্টি গভর্ন্যান্স আপডেট হয়েছে।', 'Property governance updated.'),
      );
      await loadData(true);
    } catch (err) {
      setActionError(mapAdminError(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function submitQuickApprove() {
    if (!approving || saving) return;
    const check = validatePlanRoomLimit(quickPlan, quickRoomLimit, t);
    if (!check.ok) {
      setActionError(check.error);
      return;
    }
    const limit = check.limit;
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
      const approvedName = approving.name;
      setApproving(null);
      setActionSuccess(
        `${approvedName} — ${t('প্রপার্টি অনুমোদিত ও সক্রিয় হয়েছে।', 'Property approved and activated.')}`,
      );
      await loadData(true);
    } catch (err) {
      setActionError(mapAdminError(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function submitQuickReject() {
    if (!rejecting || saving) return;
    const reason = quickRejectReason.trim();
    if (!reason) {
      setActionError(
        t(
          'মালিক যেন বুঝতে পারেন সেজন্য পরিষ্কার কারণ লিখুন।',
          'Enter a clear rejection reason so the owner knows what to fix.',
        ),
      );
      return;
    }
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
        rejectionReason: reason,
      });
      const rejectedName = rejecting.name;
      setRejecting(null);
      setActionSuccess(
        `${rejectedName} — ${t('প্রপার্টি বাতিল করা হয়েছে।', 'Property rejected.')}`,
      );
      await loadData(true);
    } catch (err) {
      setActionError(mapAdminError(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function submitEditUserProfile() {
    if (!editingUser || euSaving) return;
    setEuSaving(true);
    setEuError(null);
    setEuNotice(null);
    try {
      await repo.adminUpdateUser({
        userId: editingUser.id,
        ownerName: euName.trim(),
        phone: euPhone.trim(),
        language: euLang,
        isAdmin: euIsAdmin,
      });
      const displayName = euName.trim() || editingUser.email;
      setEditingUserId(null);
      setActionSuccess(
        `${displayName} — ${t('ব্যবহারকারীর তথ্য আপডেট হয়েছে।', 'User profile and permissions saved.')}`,
      );
      await loadData(true);
    } catch (err) {
      setEuError(mapAdminError(err, t));
    } finally {
      setEuSaving(false);
    }
  }

  async function handleUpdateMembership(
    propertyId: string,
    role: PropertyRole,
    status: 'active' | 'disabled',
  ) {
    if (!editingUser || euMemBusyKey) return;
    setEuMemBusyKey(propertyId);
    setEuError(null);
    setEuNotice(null);
    try {
      await repo.adminManageMembership({
        userId: editingUser.id,
        propertyId,
        role,
        status,
      });
      await loadData(true);
      setEuNotice(
        t('প্রপার্টি রোল ও স্ট্যাটাস আপডেট হয়েছে।', 'Membership updated.'),
      );
    } catch (err) {
      setEuError(mapAdminError(err, t));
    } finally {
      setEuMemBusyKey(null);
    }
  }

  async function handleRemoveMembership(m: AdminUserMembership) {
    if (!editingUser || euMemBusyKey) return;
    setEuMemBusyKey(m.propertyId);
    setEuError(null);
    setEuNotice(null);
    try {
      await repo.adminManageMembership({
        userId: editingUser.id,
        propertyId: m.propertyId,
        role: m.role,
        status: m.status,
        remove: true,
      });
      await loadData(true);
      setEuNotice(
        t('প্রপার্টি থেকে সদস্যপদ সরানো হয়েছে।', 'Membership removed.'),
      );
    } catch (err) {
      setEuError(mapAdminError(err, t));
    } finally {
      setEuMemBusyKey(null);
    }
  }

  async function handleAssignMembership() {
    if (!editingUser || !euAssignPropId || euMemBusyKey) return;
    setEuMemBusyKey('assign');
    setEuError(null);
    setEuNotice(null);
    try {
      await repo.adminManageMembership({
        userId: editingUser.id,
        propertyId: euAssignPropId,
        role: euAssignRole,
        status: 'active',
      });
      await loadData(true);
      setEuNotice(
        t('নতুন প্রপার্টিতে যুক্ত করা হয়েছে।', 'Assigned to property.'),
      );
    } catch (err) {
      setEuError(mapAdminError(err, t));
    } finally {
      setEuMemBusyKey(null);
    }
  }

  async function submitAddOrInviteUser() {
    if (auSaving) return;
    setAuError(null);
    setAuEdgeFnUnavailable(false);

    const trimmedEmail = auEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAuError(
        t('সঠিক ইমেইল ঠিকানা লিখুন।', 'Enter a valid email address.'),
      );
      return;
    }

    if (auMode === 'create' && auPassword.length < 6) {
      setAuError(
        t(
          'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।',
          'Temporary password must be at least 6 characters.',
        ),
      );
      return;
    }

    if (auPropTarget === 'existing' && !auExistingPropId) {
      setAuError(
        t(
          'একটি প্রপার্টি নির্বাচন করুন অথবা নতুন প্রপার্টি তৈরি করুন।',
          'Select an existing property or choose Create New Property Inline.',
        ),
      );
      return;
    }

    let parsedNewLimit = 20;
    if (auPropTarget === 'new') {
      if (!auNewPropName.trim()) {
        setAuError(
          t('নতুন প্রপার্টির নাম লিখুন।', 'Enter the new property name.'),
        );
        return;
      }
      const check = validatePlanRoomLimit(auNewPropPlan, auNewPropLimit, t);
      if (!check.ok) {
        setAuError(check.error);
        return;
      }
      parsedNewLimit = check.limit;
    }

    const payload: AdminCreateOrInviteUserInput = {
      mode: auMode,
      email: trimmedEmail,
      ownerName: auName.trim() || undefined,
      phone: auPhone.trim() || undefined,
      language: auLang,
      ...(auMode === 'create'
        ? { password: auPassword, isAdmin: auIsAdmin }
        : {}),
      ...(auPropTarget !== 'none' ? { role: auRole } : {}),
      ...(auPropTarget === 'existing'
        ? { existingPropertyId: auExistingPropId }
        : {}),
      ...(auPropTarget === 'new'
        ? {
            newProperty: {
              name: auNewPropName.trim(),
              address: auNewPropAddr.trim() || undefined,
              planName: auNewPropPlan,
              roomLimit: parsedNewLimit,
              approvalStatus: auNewPropApproval,
              subscriptionStatus: auNewPropSubStatus,
            },
          }
        : {}),
    };

    setAuSaving(true);
    try {
      const result = await repo.adminCreateOrInviteUser(payload);
      setAddUserOpen(false);
      await loadData(true);

      if (result.invite?.token) {
        const origin =
          typeof window !== 'undefined' ? window.location.origin : '';
        setCreatedInviteUrl(`${origin}/invite/${result.invite.token}`);
        setCopiedInvite(false);
        setActionSuccess(
          t(
            'ইনভাইট লিংক তৈরি হয়েছে। নিচের লিংকটি কপি করে ব্যবহারকারীকে পাঠান।',
            'Invite link created. Copy and share the link below.',
          ),
        );
      } else if (result.emailSent) {
        setCreatedInviteUrl(null);
        setActionSuccess(
          t(
            'ইমেইলে ইনভাইট পাঠানো হয়েছে।',
            'Email invitation sent successfully.',
          ),
        );
      } else {
        setCreatedInviteUrl(null);
        setActionSuccess(
          t(
            'নতুন ব্যবহারকারী তৈরি ও যুক্ত করা হয়েছে।',
            'User account created and linked.',
          ),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('ADMIN_EDGE_FN_UNAVAILABLE')) {
        setAuEdgeFnUnavailable(true);
      }
      setAuError(mapAdminError(err, t));
    } finally {
      setAuSaving(false);
    }
  }

  async function copyInviteUrl() {
    if (!createdInviteUrl) return;
    try {
      await navigator.clipboard.writeText(createdInviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      window.prompt(
        t('ইনভাইট লিংকটি কপি করুন:', 'Copy this invite link:'),
        createdInviteUrl,
      );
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
      <div className="min-h-dvh">
        <header className="border-b border-[#F8FBE2]/[0.13] bg-[#18264E] text-[#F8FBE2]">
          <div className="mx-auto flex min-h-[64px] max-w-[80rem] items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 rounded-[10px] bg-[#213364]" />
              <span className="font-display text-lg font-bold text-[#F8FBE2]">
                RentFlow
              </span>
              <span className="rounded-[4px] bg-[#C7CE5B] px-2 py-0.5 font-mono text-xs font-bold text-[#18264E]">
                /admin
              </span>
            </div>
          </div>
        </header>
        <main
          className="mx-auto max-w-[80rem] space-y-5 px-4 py-6 sm:px-6 lg:px-8"
          aria-label={t('লোড হচ্ছে', 'Loading admin console')}
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="skeleton h-24 rounded-card" />
            <div className="skeleton h-24 rounded-card" />
            <div className="skeleton h-24 rounded-card" />
            <div className="skeleton h-24 rounded-card" />
          </div>
          <div className="skeleton h-52 rounded-card" />
        </main>
      </div>
    );
  }

  if (!authorized) {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
        <div className="mx-auto w-full max-w-md rounded-card border border-[#FCA5A5] bg-[#FEF2F2] p-6 text-center shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09)]">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#FCA5A5] bg-surface-raised text-[#C92A2A]">
            <AlertIcon size={24} />
          </span>
          <h1 className="font-display mt-4 text-lg font-bold text-ink">
            {t('সুপার অ্যাডমিন অ্যাক্সেস প্রয়োজন', 'Super Admin access required')}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {t(
              'এই প্ল্যাটফর্ম কনসোলটি শুধুমাত্র রেন্টফ্লো সুপার অ্যাডমিনদের (is_admin = true) জন্য নির্ধারিত।',
              'This platform console is restricted to RentFlow Super Administrators (is_admin = true).',
            )}
          </p>
          <Link
            to="/"
            className={buttonClass({
              variant: 'primary',
              fullWidth: true,
              className: 'mt-5',
            })}
          >
            {t('অ্যাপে ফিরুন', 'Back to App')}
          </Link>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
        <div className="mx-auto w-full max-w-md">
          <ErrorState {...loadErrorCopy(t)} onRetry={() => void loadData(false)} />
        </div>
      </main>
    );
  }

  const tabs: {
    key: AdminTab;
    label: string;
    badge?: number;
    badgeTone?: 'citron' | 'info';
  }[] = [
    {
      key: 'overview',
      label: t('সংক্ষেপ ও অপেক্ষমাণ', 'Overview & Pending'),
      badge: pendingProperties.length > 0 ? pendingProperties.length : undefined,
      badgeTone: 'citron',
    },
    {
      key: 'properties',
      label: t('সব প্রপার্টি', 'All Properties'),
    },
    {
      key: 'users',
      label: t('ব্যবহারকারী', 'Users'),
      badge: users.length,
      badgeTone: 'info',
    },
    {
      key: 'audit',
      label: t('অডিট লগ', 'Audit Logs'),
    },
  ];

  return (
    <div className="min-h-dvh">
      {/* Cobalt-Ivory Institutional Topbar + 4-Tab Subnav */}
      <header className="border-b border-[#F8FBE2]/[0.13] bg-[#18264E] text-[#F8FBE2]">
        <div className="mx-auto max-w-[80rem] px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[64px] flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#4B9CC2]/40 bg-[#213364] text-[#C7CE5B] shadow-[0_4px_12px_rgba(22,35,71,0.35)]">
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
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold tracking-tight text-[#F8FBE2]">
                  RentFlow
                </span>
                <span className="rounded-[4px] border border-[#D7DD7E] bg-[#C7CE5B] px-2 py-0.5 font-mono text-xs font-bold text-[#18264E]">
                  /admin
                </span>
                <span className="hidden text-xs text-[#B8D4E6] md:inline">
                  {t('প্ল্যাটফর্ম গভর্ন্যান্স কনসোল', 'Platform Governance Console')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/"
                className="inline-flex min-h-[36px] items-center rounded-[8px] border border-[#F8FBE2]/25 bg-[#213364] px-3 py-1.5 text-xs font-semibold text-[#F8FBE2] transition-colors hover:border-[#4B9CC2] hover:bg-[#2A468E]"
              >
                {t('অ্যাপে ফিরুন', 'Back to App')}
              </Link>

              <div
                className="inline-flex h-[36px] items-center rounded-full border border-[#F8FBE2]/20 bg-[#213364] p-0.5"
                role="group"
                aria-label={t('ভাষা পরিবর্তন', 'Language toggle')}
              >
                <button
                  type="button"
                  aria-pressed={lang === 'en'}
                  onClick={() => handleLanguageSwitch('en')}
                  className={cn(
                    'min-h-[28px] cursor-pointer rounded-full px-2.5 text-xs font-semibold transition-colors',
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
                  onClick={() => handleLanguageSwitch('bn')}
                  className={cn(
                    'min-h-[28px] cursor-pointer rounded-full px-2.5 text-xs font-semibold transition-colors',
                    lang === 'bn'
                      ? 'bg-[#C7CE5B] text-[#18264E]'
                      : 'text-[#B8D4E6] hover:text-[#F8FBE2]',
                  )}
                >
                  {t('বাংলা', 'বাংলা')}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#FCA5A5]/45 bg-[#FEF2F2]/12 px-3 py-1.5 text-xs font-semibold text-[#FECACA] transition-colors hover:border-[#C92A2A] hover:bg-[#C92A2A] hover:text-white disabled:opacity-50"
              >
                <LogOutIcon size={14} />
                {t('লগ আউট', 'Log out')}
              </button>
            </div>
          </div>

          <nav
            className="-mb-px flex items-center gap-1 overflow-x-auto"
            role="tablist"
            aria-label={t('অ্যাডমিন বিভাগ', 'Super Admin sections')}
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
                    'inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3.5 py-2 text-sm whitespace-nowrap transition-colors',
                    active
                      ? 'border-[#C7CE5B] font-semibold text-[#F8FBE2]'
                      : 'border-transparent font-medium text-[#B8D4E6] hover:text-[#F8FBE2]',
                  )}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined ? (
                    <span
                      className={cn(
                        'rounded-[4px] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none',
                        item.badgeTone === 'citron'
                          ? 'bg-[#C7CE5B] text-[#18264E]'
                          : 'border border-[#4B9CC2]/40 bg-[#213364] text-[#B8D4E6]',
                      )}
                    >
                      {fmt.digits(item.badge)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[80rem] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {actionSuccess ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#047857]"
          >
            <div className="flex items-center gap-2">
              <CheckCircleIcon size={18} />
              <span>{actionSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="cursor-pointer text-xs font-semibold underline"
            >
              {t('বন্ধ করুন', 'Dismiss')}
            </button>
          </div>
        ) : null}

        {createdInviteUrl ? (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-card border border-[#8CC3DD] bg-[#EDF7FC] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#0B6992]">
                {t('শেয়ারযোগ্য ইনভাইট লিংক', 'Shareable invite link')}
              </p>
              <p className="truncate font-mono text-xs text-ink sm:text-sm">
                {createdInviteUrl}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void copyInviteUrl()}
              >
                {copiedInvite
                  ? t('কপি হয়েছে!', 'Copied!')
                  : t('লিংক কপি করুন', 'Copy link')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreatedInviteUrl(null)}
              >
                {t('বন্ধ করুন', 'Dismiss')}
              </Button>
            </div>
          </div>
        ) : null}

        {/* TAB 1: Overview & Pending */}
        {tab === 'overview' ? (
          <section className="space-y-6" role="tabpanel">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard
                label={t('মোট প্রপার্টি', 'Total properties')}
                value={fmt.number(properties.length)}
                context={t('সকল নিবন্ধিত ভবন', 'Registered buildings')}
              />
              <KpiCard
                label={t('অনুমোদনের অপেক্ষায়', 'Pending approvals')}
                value={fmt.number(pendingProperties.length)}
                tone={pendingProperties.length > 0 ? 'accent' : 'default'}
                context={t('রিভিউ ও রুম লিমিট বাকি', 'Awaiting review & limit')}
              />
              <KpiCard
                label={t('অনুমোদিত সক্রিয়', 'Approved active')}
                value={fmt.number(approvedActiveCount)}
                tone="paid"
                context={t('সচল ও বিলিং চালু', 'Operational & collecting')}
              />
              <KpiCard
                label={t('মোট ব্যবহারকারী', 'Total users')}
                value={fmt.number(users.length)}
                tone="info"
                context={t('মালিক, ম্যানেজার ও কেয়ারটেকার', 'Owners, managers & caretakers')}
              />
            </div>

            <div className="rounded-card border border-border bg-surface-raised">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
                <div>
                  <h1 className="font-display text-base font-bold text-ink">
                    {t('অপেক্ষমাণ অনুমোদন তালিকা', 'Pending Approval Queue')}
                  </h1>
                  <p className="text-xs text-ink-muted">
                    {t(
                      'ভবনের তথ্য যাচাই করে প্ল্যান ও রুম লিমিট নির্ধারণ করুন অথবা কারণ উল্লেখ করে বাতিল করুন।',
                      'Verify building details, assign plan and room limit, or reject with a clear reason.',
                    )}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadData(false)}
                >
                  {t('রিফ্রেশ', 'Refresh')}
                </Button>
              </div>

              {pendingProperties.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title={t(
                      'অপেক্ষমাণ কোনো প্রপার্টি নেই',
                      'No pending properties in queue',
                    )}
                    caption={t(
                      'সব নতুন প্রপার্টির রিভিউ সম্পন্ন হয়েছে। নতুন আবেদন এলেই এখানে দেখা যাবে।',
                      'All submitted buildings have been reviewed. New registrations will appear here.',
                    )}
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        className="mt-4"
                        onClick={() => setTab('properties')}
                      >
                        {t('সব প্রপার্টি দেখুন', 'View All Properties')}
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {pendingProperties.map((prop) => (
                    <div
                      key={prop.id}
                      className="flex flex-col gap-3 px-4 py-4 sm:px-5 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-ink">
                            {prop.name}
                          </h2>
                          <span className="rounded-[4px] border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#B45309]">
                            {t('অপেক্ষমাণ', 'Pending')}
                          </span>
                          <span className="rounded-[4px] border border-[#8CC3DD] bg-[#EDF7FC] px-2 py-0.5 font-mono text-xs font-semibold text-[#0B6992]">
                            {fmt.number(prop.roomLimit)}{' '}
                            {t('রুম', 'rooms')}
                          </span>
                        </div>
                        <p className="text-sm text-ink-muted">
                          {prop.ownerName || '—'}
                          {prop.ownerEmail ? ` · ${prop.ownerEmail}` : ''}
                          {prop.ownerPhone ? ` · ${fmt.phone(prop.ownerPhone)}` : ''}
                        </p>
                        {prop.address ? (
                          <p className="text-xs text-ink-faint">{prop.address}</p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={() => openQuickApprove(prop)}
                        >
                          {t('অনুমোদন করুন', 'Approve')}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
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

        {/* TAB 2: All Properties */}
        {tab === 'properties' ? (
          <section className="space-y-4" role="tabpanel">
            <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 min-w-0">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint">
                  <SearchIcon size={16} />
                </span>
                <input
                  type="search"
                  aria-label={t('প্রপার্টি খুঁজুন', 'Search properties')}
                  placeholder={t(
                    'বাড়ি, মালিক, ইমেইল বা এলাকা খুঁজুন…',
                    'Search building, owner, email, or area…',
                  )}
                  value={propSearch}
                  onChange={(e) => setPropSearch(e.target.value)}
                  className="min-h-[42px] w-full rounded-[8px] border border-border-strong bg-surface-raised py-2 pl-9 pr-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('অনুমোদন স্ট্যাটাস ফিল্টার', 'Filter properties by approval status')}
              >
                {(
                  [
                    ['all', t('সবগুলো', 'All')],
                    ['pending', t('অপেক্ষমাণ', 'Pending')],
                    ['approved', t('অনুমোদিত', 'Approved')],
                    ['rejected', t('বাতিল', 'Rejected')],
                    ['suspended', t('স্থগিত', 'Suspended')],
                  ] as const
                ).map(([key, label]) => {
                  const active = propFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPropFilter(key)}
                      className={cn(
                        'min-h-[36px] cursor-pointer rounded-full border px-3 text-xs font-semibold transition-colors',
                        active
                          ? 'border-[#2A468E] bg-[#2A468E] text-white'
                          : 'border-[#8CC3DD] bg-surface-raised text-[#2A468E] hover:border-[#4B9CC2] hover:bg-[#ECF6FB]',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredProperties.length === 0 ? (
              <EmptyState
                title={t('কোনো প্রপার্টি পাওয়া যায়নি', 'No matching properties')}
                caption={t(
                  'সার্চ বা স্ট্যাটাস ফিল্টার পরিবর্তন করে আবার দেখুন।',
                  'Clear the search text or switch the approval filter back to All.',
                )}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setPropSearch('');
                      setPropFilter('all');
                    }}
                  >
                    {t('ফিল্টার মুছুন', 'Clear filters')}
                  </Button>
                }
              />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto rounded-card border border-border bg-surface-raised md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-soft text-xs font-semibold text-ink-muted">
                        <th className="px-4 py-3">{t('প্রপার্টি ও ঠিকানা', 'Property & Address')}</th>
                        <th className="px-4 py-3">{t('মালিক', 'Owner')}</th>
                        <th className="px-4 py-3">{t('প্ল্যান ও রুম', 'Plan & Rooms')}</th>
                        <th className="px-4 py-3">{t('অনুমোদন', 'Approval')}</th>
                        <th className="px-4 py-3">{t('সাবস্ক্রিপশন', 'Subscription')}</th>
                        <th className="px-4 py-3 text-right">{t('অ্যাকশন', 'Action')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredProperties.map((prop) => {
                        const appr = approvalBadge(prop.approvalStatus, t);
                        const sub = subscriptionBadge(prop.subscriptionStatus, t);
                        const roomCount = prop.roomCount ?? 0;

                        return (
                          <tr
                            key={prop.id}
                            className="transition-colors hover:bg-[#F2F5FC]"
                          >
                            <td className="px-4 py-3.5 align-middle">
                              <p className="font-semibold text-ink">{prop.name}</p>
                              <p className="text-xs text-ink-muted">
                                {prop.address || '—'}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <p className="text-ink">{prop.ownerName || '—'}</p>
                              <p className="text-xs text-ink-muted">
                                {prop.ownerEmail || (prop.ownerPhone ? fmt.phone(prop.ownerPhone) : '—')}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-[4px] border border-[#C2D1EE] bg-[#EBF0FA] px-2 py-0.5 text-xs font-semibold text-[#2A468E]">
                                  {planShortLabel(prop.planName, t)}
                                </span>
                                <span className="rounded-[4px] border border-border bg-surface-soft px-2 py-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                                  {fmt.number(roomCount)} / {fmt.number(prop.roomLimit)}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <span
                                className={cn(
                                  'inline-flex rounded-[4px] px-2 py-0.5 text-xs font-semibold',
                                  appr.cls,
                                )}
                              >
                                {appr.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'inline-flex rounded-[4px] px-2 py-0.5 text-xs font-semibold',
                                    sub.cls,
                                  )}
                                >
                                  {sub.label}
                                </span>
                                {prop.subscriptionEndsAt ? (
                                  <span className="font-mono text-xs text-ink-faint">
                                    {formatDateIso(prop.subscriptionEndsAt, fmt.date)}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right align-middle">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openGovernanceSheet(prop)}
                              >
                                {t('সম্পাদনা', 'Edit Governance')}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 md:hidden">
                  {filteredProperties.map((prop) => {
                    const appr = approvalBadge(prop.approvalStatus, t);
                    const sub = subscriptionBadge(prop.subscriptionStatus, t);
                    const roomCount = prop.roomCount ?? 0;

                    return (
                      <article
                        key={prop.id}
                        className="space-y-3 rounded-card border border-border bg-surface-raised p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="font-semibold text-ink">{prop.name}</h2>
                            <p className="text-xs text-ink-muted">
                              {prop.ownerName || '—'}
                              {prop.ownerEmail ? ` · ${prop.ownerEmail}` : ''}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 rounded-[4px] px-2 py-0.5 text-xs font-semibold',
                              appr.cls,
                            )}
                          >
                            {appr.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-[4px] border border-[#C2D1EE] bg-[#EBF0FA] px-2 py-0.5 text-xs font-semibold text-[#2A468E]">
                            {planShortLabel(prop.planName, t)}
                          </span>
                          <span className="rounded-[4px] border border-border bg-surface-soft px-2 py-0.5 font-mono text-xs font-semibold text-ink tabular-nums">
                            {fmt.number(roomCount)} / {fmt.number(prop.roomLimit)}
                          </span>
                          <span
                            className={cn(
                              'rounded-[4px] px-2 py-0.5 text-xs font-semibold',
                              sub.cls,
                            )}
                          >
                            {sub.label}
                          </span>
                        </div>

                        <div className="flex items-center justify-between border-t border-border pt-2.5">
                          <span className="font-mono text-xs text-ink-faint">
                            {prop.subscriptionEndsAt
                              ? formatDateIso(prop.subscriptionEndsAt, fmt.date)
                              : '—'}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openGovernanceSheet(prop)}
                          >
                            {t('গভর্ন্যান্স সম্পাদনা', 'Edit Governance')}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : null}

        {/* TAB 3: Users (Search, Filters, Inline Badges, Edit & Add/Invite) */}
        {tab === 'users' ? (
          <section className="space-y-4" role="tabpanel">
            <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                <div className="relative min-w-[200px] flex-1">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint">
                    <SearchIcon size={16} />
                  </span>
                  <input
                    type="search"
                    aria-label={t('ব্যবহারকারী খুঁজুন', 'Search users')}
                    placeholder={t(
                      'নাম, ইমেইল বা ফোন দিয়ে খুঁজুন…',
                      'Search user name, email, or phone…',
                    )}
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="min-h-[42px] w-full rounded-[8px] border border-border-strong bg-surface-raised py-2 pl-9 pr-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:items-center">
                  <Select
                    id="user-prop-filter"
                    aria-label={t('প্রপার্টি ফিল্টার', 'Filter by property')}
                    value={userPropFilter}
                    onChange={(e) => setUserPropFilter(e.target.value)}
                    className="lg:min-w-[175px]"
                  >
                    <option value="all">{t('সব প্রপার্টি', 'All Properties')}</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    <option value="unassigned">{t('অনির্ধারিত', 'Unassigned')}</option>
                  </Select>

                  <Select
                    id="user-role-filter"
                    aria-label={t('রোল ফিল্টার', 'Filter by role')}
                    value={userRoleFilter}
                    onChange={(e) =>
                      setUserRoleFilter(e.target.value as 'all' | PropertyRole)
                    }
                    className="lg:min-w-[140px]"
                  >
                    <option value="all">{t('সব রোল', 'All Roles')}</option>
                    <option value="owner">{t('মালিক', 'Owner')}</option>
                    <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
                    <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
                  </Select>

                  <Select
                    id="user-status-filter"
                    aria-label={t('স্ট্যাটাস ও অ্যাডমিন ফিল্টার', 'Filter by status or admin')}
                    value={userStatusFilter}
                    onChange={(e) =>
                      setUserStatusFilter(e.target.value as UserStatusFilter)
                    }
                    className="lg:min-w-[155px]"
                  >
                    <option value="all">{t('সব স্ট্যাটাস', 'All')}</option>
                    <option value="admin">{t('প্ল্যাটফর্ম অ্যাডমিন', 'Platform Admin')}</option>
                    <option value="active">{t('সক্রিয়', 'Active')}</option>
                    <option value="disabled">{t('নিষ্ক্রিয়', 'Disabled')}</option>
                  </Select>
                </div>

                <Button
                  size="sm"
                  className="min-h-[42px] shrink-0"
                  leadingIcon={<PlusIcon size={16} />}
                  onClick={openAddUserSheet}
                >
                  {t('ইউজার যোগ / ইনভাইট', 'Add / Invite User')}
                </Button>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <EmptyState
                title={t('এই ফিল্টারে কোনো ইউজার নেই', 'No users match these filters')}
                caption={t(
                  'সার্চ বা প্রপার্টি/রোল ফিল্টার মুছে দেখুন অথবা নতুন ইউজার যোগ করুন।',
                  'Try clearing the property, role, or search filter, or invite a new user directly.',
                )}
                action={
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setUserSearch('');
                        setUserPropFilter('all');
                        setUserRoleFilter('all');
                        setUserStatusFilter('all');
                      }}
                    >
                      {t('ফিল্টার মুছুন', 'Clear filters')}
                    </Button>
                    <Button
                      size="sm"
                      leadingIcon={<PlusIcon size={15} />}
                      onClick={openAddUserSheet}
                    >
                      {t('ইউজার যোগ / ইনভাইট', 'Add / Invite User')}
                    </Button>
                  </div>
                }
              />
            ) : (
              <>
                {/* Desktop Users Table */}
                <div className="hidden overflow-x-auto rounded-card border border-border bg-surface-raised md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-soft text-xs font-semibold text-ink-muted">
                        <th className="px-4 py-3">{t('ব্যবহারকারী ও যোগাযোগ', 'User & Contact')}</th>
                        <th className="px-4 py-3">{t('যুক্ত প্রপার্টি ও রোল', 'Linked Properties & Roles')}</th>
                        <th className="px-4 py-3">{t('স্ট্যাটাস', 'Status')}</th>
                        <th className="px-4 py-3">{t('যোগদান', 'Joined')}</th>
                        <th className="px-4 py-3 text-right">{t('অ্যাকশন', 'Action')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredUsers.map((u) => {
                        const active = isUserActive(u);
                        return (
                          <tr
                            key={u.id}
                            className="transition-colors hover:bg-[#F2F5FC]"
                          >
                            <td className="px-4 py-3.5 align-middle">
                              <p className="font-semibold text-ink">
                                {u.ownerName || t('নাম নেই', 'Unnamed')}
                              </p>
                              <p className="text-xs text-ink-muted">
                                {u.email || '—'}
                                {u.phone ? (
                                  <>
                                    {' · '}
                                    <span className="font-mono">{fmt.phone(u.phone)}</span>
                                  </>
                                ) : null}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {u.memberships.map((m) => {
                                  const cls = roleBadgeClasses(m.role);
                                  return (
                                    <span
                                      key={m.memberId}
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-xs',
                                        cls.wrap,
                                        m.status === 'disabled' && 'opacity-65',
                                      )}
                                    >
                                      <span>{m.propertyName}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className={cn('font-bold', cls.role)}>
                                        {roleLabel(m.role, t)}
                                      </span>
                                      {m.status === 'disabled' ? (
                                        <span className="text-[#C92A2A]">
                                          ({t('নিষ্ক্রিয়', 'Disabled')})
                                        </span>
                                      ) : null}
                                    </span>
                                  );
                                })}

                                {u.isAdmin ? (
                                  <span className="inline-flex items-center rounded-[4px] border border-[#2A468E]/30 bg-[#2A468E] px-2 py-0.5 text-xs font-semibold text-white">
                                    {t('প্ল্যাটফর্ম অ্যাডমিন', 'Platform Admin')}
                                  </span>
                                ) : null}

                                {u.memberships.length === 0 && !u.isAdmin ? (
                                  <span className="inline-flex items-center rounded-[4px] border border-border bg-surface-soft px-2 py-0.5 text-xs font-medium text-ink-muted">
                                    {t('কোনো প্রপার্টি নেই', 'Unassigned')}
                                  </span>
                                ) : null}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-middle">
                              <span
                                className={cn(
                                  'inline-flex rounded-[4px] border px-2 py-0.5 text-xs font-semibold',
                                  active
                                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                    : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
                                )}
                              >
                                {active
                                  ? t('সক্রিয়', 'Active')
                                  : t('নিষ্ক্রিয়', 'Disabled')}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-middle font-mono text-xs text-ink-muted">
                              {formatDateIso(u.createdAt, fmt.date)}
                            </td>

                            <td className="px-4 py-3.5 text-right align-middle">
                              <Button
                                variant="secondary"
                                size="sm"
                                leadingIcon={<PencilIcon size={14} />}
                                onClick={() => openEditUserSheet(u)}
                              >
                                {t('সম্পাদনা', 'Edit')}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile User Cards */}
                <div className="space-y-3 md:hidden">
                  {filteredUsers.map((u) => {
                    const active = isUserActive(u);
                    return (
                      <article
                        key={u.id}
                        className="space-y-3 rounded-card border border-border bg-surface-raised p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="truncate font-semibold text-ink">
                              {u.ownerName || t('নাম নেই', 'Unnamed')}
                            </h2>
                            <p className="truncate text-xs text-ink-muted">
                              {u.email || '—'}
                              {u.phone ? ` · ${fmt.phone(u.phone)}` : ''}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 rounded-[4px] border px-2 py-0.5 text-xs font-semibold',
                              active
                                ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]',
                            )}
                          >
                            {active
                              ? t('সক্রিয়', 'Active')
                              : t('নিষ্ক্রিয়', 'Disabled')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {u.memberships.map((m) => {
                            const cls = roleBadgeClasses(m.role);
                            return (
                              <span
                                key={m.memberId}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-xs',
                                  cls.wrap,
                                  m.status === 'disabled' && 'opacity-65',
                                )}
                              >
                                <span>{m.propertyName}</span>
                                <span aria-hidden="true">·</span>
                                <span className={cn('font-bold', cls.role)}>
                                  {roleLabel(m.role, t)}
                                </span>
                                {m.status === 'disabled' ? (
                                  <span className="text-[#C92A2A]">
                                    ({t('নিষ্ক্রিয়', 'Disabled')})
                                  </span>
                                ) : null}
                              </span>
                            );
                          })}

                          {u.isAdmin ? (
                            <span className="inline-flex items-center rounded-[4px] border border-[#2A468E]/30 bg-[#2A468E] px-2 py-0.5 text-xs font-semibold text-white">
                              {t('প্ল্যাটফর্ম অ্যাডমিন', 'Platform Admin')}
                            </span>
                          ) : null}

                          {u.memberships.length === 0 && !u.isAdmin ? (
                            <span className="inline-flex items-center rounded-[4px] border border-border bg-surface-soft px-2 py-0.5 text-xs font-medium text-ink-muted">
                              {t('কোনো প্রপার্টি নেই', 'Unassigned')}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between border-t border-border pt-2.5">
                          <span className="font-mono text-xs text-ink-faint">
                            {formatDateIso(u.createdAt, fmt.date)}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            leadingIcon={<PencilIcon size={14} />}
                            onClick={() => openEditUserSheet(u)}
                          >
                            {t('ইউজার সম্পাদনা', 'Edit User')}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : null}

        {/* TAB 4: Audit Logs */}
        {tab === 'audit' ? (
          <section className="space-y-4" role="tabpanel">
            <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 min-w-0">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint">
                  <SearchIcon size={16} />
                </span>
                <input
                  type="search"
                  aria-label={t('অডিট লগ খুঁজুন', 'Search audit logs')}
                  placeholder={t(
                    'সম্পাদনকারী, অ্যাকশন বা বাড়ি খুঁজুন…',
                    'Filter by actor, action, or building…',
                  )}
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="min-h-[42px] w-full rounded-[8px] border border-border-strong bg-surface-raised py-2 pl-9 pr-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('অডিট ক্যাটাগরি ফিল্টার', 'Filter audit category')}
              >
                {(
                  [
                    ['all', t('সবগুলো', 'All')],
                    ['property', t('প্রপার্টি রিভিউ', 'Property Reviews')],
                    ['user', t('ইউজার ও রোল', 'Users & Roles')],
                  ] as const
                ).map(([key, label]) => {
                  const active = auditFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setAuditFilter(key)}
                      className={cn(
                        'min-h-[36px] cursor-pointer rounded-full border px-3 text-xs font-semibold transition-colors',
                        active
                          ? 'border-[#2A468E] bg-[#2A468E] text-white'
                          : 'border-[#8CC3DD] bg-surface-raised text-[#2A468E] hover:border-[#4B9CC2] hover:bg-[#ECF6FB]',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <EmptyState
                title={t('কোনো অডিট লগ নেই', 'No audit logs')}
                caption={t(
                  'প্ল্যাটফর্মের গুরুত্বপূর্ণ কার্যক্রম এখানে দেখা যাবে।',
                  'Platform-wide actions will appear here.',
                )}
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto rounded-card border border-border bg-surface-raised md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-soft text-xs font-semibold text-ink-muted">
                        <th className="px-4 py-3">{t('সময়', 'Time')}</th>
                        <th className="px-4 py-3">{t('সম্পাদনকারী', 'Actor')}</th>
                        <th className="px-4 py-3">{t('অ্যাকশন', 'Action')}</th>
                        <th className="px-4 py-3">{t('বিবরণ', 'Target & Summary')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredLogs.map((entry) => {
                        const actor = entry.actorId
                          ? (userMap.get(entry.actorId)?.ownerName ||
                            userMap.get(entry.actorId)?.email ||
                            entry.actorId)
                          : t('সিস্টেম', 'System');
                        const propName = entry.propertyId
                          ? propertyMap.get(entry.propertyId)?.name
                          : undefined;

                        return (
                          <tr
                            key={entry.id}
                            className="transition-colors hover:bg-[#F2F5FC]"
                          >
                            <td className="px-4 py-3.5 align-top font-mono text-xs text-ink-muted whitespace-nowrap">
                              {formatDateIso(entry.createdAt, fmt.date)}{' '}
                              {entry.createdAt.slice(11, 16)}
                            </td>
                            <td className="px-4 py-3.5 align-top font-medium text-ink">
                              {actor}
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <span className="inline-flex rounded-[4px] border border-[#8CC3DD] bg-[#EDF7FC] px-2 py-0.5 font-mono text-xs font-semibold text-[#0B6992]">
                                {entry.action}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-top text-xs text-ink-muted">
                              <div className="font-medium text-ink">
                                {propName ? `${propName} · ` : ''}
                                {entry.entityType}
                                {entry.entityId ? ` (${entry.entityId})` : ''}
                              </div>
                              {Object.keys(entry.detail).length > 0 ? (
                                <div className="mt-0.5 break-all font-mono text-[11px] text-ink-faint">
                                  {JSON.stringify(entry.detail)}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2.5 md:hidden">
                  {filteredLogs.map((entry) => {
                    const actor = entry.actorId
                      ? (userMap.get(entry.actorId)?.ownerName ||
                        userMap.get(entry.actorId)?.email ||
                        entry.actorId)
                      : t('সিস্টেম', 'System');
                    return (
                      <article
                        key={entry.id}
                        className="space-y-1.5 rounded-card border border-border bg-surface-raised p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-[4px] border border-[#8CC3DD] bg-[#EDF7FC] px-2 py-0.5 font-mono text-xs font-semibold text-[#0B6992]">
                            {entry.action}
                          </span>
                          <span className="font-mono text-xs text-ink-faint">
                            {formatDateIso(entry.createdAt, fmt.date)}{' '}
                            {entry.createdAt.slice(11, 16)}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-ink">
                          {actor} · {entry.entityType}
                          {entry.entityId ? ` (${entry.entityId})` : ''}
                        </p>
                        {Object.keys(entry.detail).length > 0 ? (
                          <p className="break-all font-mono text-[11px] text-ink-muted">
                            {JSON.stringify(entry.detail)}
                          </p>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        ) : null}
      </main>

      {/* SHEET 1: Quick Approve Property */}
      <Sheet
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        ariaLabel={t('প্রপার্টি অনুমোদন', 'Approve property')}
        className="max-h-[90dvh] overflow-y-auto md:max-w-[32rem]"
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {t('প্রপার্টি অনুমোদন করুন', 'Approve Property')}
            </h2>
            <p className="text-sm text-ink-muted">
              {approving?.name}
              {approving?.ownerName ? ` · ${approving.ownerName}` : ''}
            </p>
          </div>

          <div className="rounded-[8px] border border-[#8CC3DD] bg-[#EDF7FC] px-3.5 py-2.5 text-xs text-[#0B6992]">
            {t(
              'অনুমোদিত ও সক্রিয় করলে মালিক নির্ধারিত রুম লিমিট অনুযায়ী রুম যোগ করতে পারবেন।',
              'Setting status to Approved & Active lets the owner add rooms up to the assigned room limit immediately.',
            )}
          </div>

          <Select
            id="quick-plan"
            label={t('প্ল্যান (হতে–পর্যন্ত সীমা)', 'Plan (With Room Limit Range)')}
            value={quickPlan}
            onChange={(e) => handleQuickPlanChange(e.target.value as CanonicalPlanKey)}
          >
            {CANONICAL_PLANS.map((plan) => (
              <option key={plan.key} value={plan.key}>
                {planOptionLabel(plan.key, t)}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('রুম লিমিট', 'Room Limit')}
              type="number"
              inputMode="numeric"
              min={getPlanDefinition(quickPlan).minRooms}
              max={getPlanDefinition(quickPlan).maxRooms}
              value={quickRoomLimit}
              onChange={(e) => setQuickRoomLimit(e.target.value)}
              className="font-mono tabular-nums"
            />
            <Select
              id="quick-sub-status"
              label={t('সাবস্ক্রিপশন', 'Subscription Status')}
              value={quickSubStatus}
              onChange={(e) =>
                setQuickSubStatus(e.target.value as SubscriptionStatus)
              }
            >
              <option value="active">{t('সক্রিয়', 'Active')}</option>
              <option value="trial">{t('ট্রায়াল', 'Trial')}</option>
            </Select>
          </div>

          <p className="rounded-[8px] border border-[#D7DD7E] bg-[#FAFCEE] px-3 py-2 font-mono text-xs text-[#565E0E]">
            {planFeeHint(quickPlan, quickRoomLimit, t, fmt)}
          </p>

          <Input
            label={t('মেয়াদ শেষ (ঐচ্ছিক)', 'Subscription Ends At (optional)')}
            type="date"
            value={quickSubEnds}
            onChange={(e) => setQuickSubEnds(e.target.value)}
            className="font-mono"
          />

          {actionError ? (
            <p className="text-xs font-semibold text-[#C92A2A]">{actionError}</p>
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
                : t('অনুমোদন ও চালু করুন', 'Approve & Activate')}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* SHEET 2: Quick Reject Property */}
      <Sheet
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        ariaLabel={t('প্রপার্টি বাতিল', 'Reject property')}
        className="max-h-[90dvh] overflow-y-auto"
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {t('প্রপার্টি বাতিল করুন', 'Reject Property')}
            </h2>
            <p className="text-sm text-ink-muted">
              {rejecting?.name}
              {rejecting?.ownerName ? ` · ${rejecting.ownerName}` : ''}
            </p>
          </div>

          <div>
            <label
              htmlFor="quick-reject-reason"
              className="mb-1.5 block text-sm font-semibold text-ink"
            >
              {t('বাতিলের কারণ (মালিক দেখতে পাবেন)', 'Rejection Reason (shown to owner)')}
            </label>
            <textarea
              id="quick-reject-reason"
              rows={3}
              value={quickRejectReason}
              onChange={(e) => setQuickRejectReason(e.target.value)}
              placeholder={t(
                'যেমন: ঠিকানা অসম্পূর্ণ বা ডুপ্লিকেট প্রপার্টি…',
                'e.g. Duplicate property entry or incomplete address / bKash reference…',
              )}
              className="w-full rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
            />
          </div>

          {actionError ? (
            <p className="text-xs font-semibold text-[#C92A2A]">{actionError}</p>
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
                : t('বাতিল নিশ্চিত করুন', 'Reject Property')}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* SHEET 3: Edit Property Governance */}
      <Sheet
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        ariaLabel={t('প্রপার্টি গভর্ন্যান্স', 'Edit property governance')}
        className="max-h-[90dvh] overflow-y-auto md:max-w-[32rem]"
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {t('প্রপার্টি গভর্ন্যান্স সম্পাদনা', 'Edit Property Governance')}
            </h2>
            <p className="text-sm text-ink-muted">
              {editing?.name}
              {editing?.ownerName ? ` · ${editing.ownerName}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              id="gov-approval"
              label={t('অনুমোদন অবস্থা', 'Approval Status')}
              value={formApproval}
              onChange={(e) =>
                setFormApproval(e.target.value as PropertyApprovalStatus)
              }
            >
              <option value="pending">{t('অপেক্ষমাণ', 'Pending')}</option>
              <option value="approved">{t('অনুমোদিত', 'Approved')}</option>
              <option value="rejected">{t('বাতিল', 'Rejected')}</option>
              <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
            </Select>
            <Select
              id="gov-plan"
              label={t('প্ল্যান (হতে–পর্যন্ত সীমা)', 'Plan (Room Range)')}
              value={formPlan}
              onChange={(e) => handleFormPlanChange(e.target.value as CanonicalPlanKey)}
            >
              {CANONICAL_PLANS.map((plan) => (
                <option key={plan.key} value={plan.key}>
                  {planOptionLabel(plan.key, t)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('রুম লিমিট', 'Room Limit')}
              type="number"
              inputMode="numeric"
              min={getPlanDefinition(formPlan).minRooms}
              max={getPlanDefinition(formPlan).maxRooms}
              value={formRoomLimit}
              onChange={(e) => setFormRoomLimit(e.target.value)}
              className="font-mono tabular-nums"
            />
            <Select
              id="gov-sub-status"
              label={t('সাবস্ক্রিপশন', 'Subscription Status')}
              value={formSubStatus}
              onChange={(e) =>
                setFormSubStatus(e.target.value as SubscriptionStatus)
              }
            >
              <option value="trial">{t('ট্রায়াল', 'Trial')}</option>
              <option value="active">{t('সক্রিয়', 'Active')}</option>
              <option value="expired">{t('মেয়াদ শেষ', 'Expired')}</option>
              <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
            </Select>
          </div>

          <p className="rounded-[8px] border border-[#D7DD7E] bg-[#FAFCEE] px-3 py-2 font-mono text-xs text-[#565E0E]">
            {planFeeHint(formPlan, formRoomLimit, t, fmt)}
          </p>

          <Input
            label={t('মেয়াদ শেষ (ঐচ্ছিক)', 'Subscription Ends At (optional)')}
            type="date"
            value={formSubEnds}
            onChange={(e) => setFormSubEnds(e.target.value)}
            className="font-mono"
          />

          {formApproval === 'rejected' ? (
            <div>
              <label
                htmlFor="gov-reject-reason"
                className="mb-1.5 block text-sm font-semibold text-ink"
              >
                {t('বাতিলের কারণ', 'Rejection Reason')}
              </label>
              <textarea
                id="gov-reject-reason"
                rows={2}
                value={formRejection}
                onChange={(e) => setFormRejection(e.target.value)}
                className="w-full rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
              />
            </div>
          ) : null}

          {actionError ? (
            <p className="text-xs font-semibold text-[#C92A2A]">{actionError}</p>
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
              {saving
                ? t('সেভ হচ্ছে…', 'Saving…')
                : t('পরিবর্তন সেভ করুন', 'Save changes')}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* SHEET 4: Edit User & Inline Memberships */}
      <Sheet
        open={Boolean(editingUser)}
        onClose={() => setEditingUserId(null)}
        ariaLabel={t('ইউজার ও প্রপার্টি রোল সম্পাদনা', 'Edit User & Memberships')}
        className="max-h-[90dvh] overflow-y-auto md:max-w-[34rem]"
      >
        {editingUser ? (
          <div className="mt-3 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                {t('ইউজার ও প্রপার্টি রোল সম্পাদনা', 'Edit User & Memberships')}
              </h2>
              <p className="font-mono text-xs text-ink-muted">
                {editingUser.email}
              </p>
            </div>

            {euError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#C92A2A]"
              >
                {euError}
              </div>
            ) : null}

            {euNotice ? (
              <div
                role="status"
                className="rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#047857]"
              >
                {euNotice}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={t('পুরো নাম', 'Full Name')}
                value={euName}
                onChange={(e) => setEuName(e.target.value)}
              />
              <Input
                label={t('মোবাইল নম্বর', 'Phone')}
                type="tel"
                value={euPhone}
                onChange={(e) => setEuPhone(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                id="eu-lang"
                label={t('পছন্দের ভাষা', 'Preferred Language')}
                value={euLang}
                onChange={(e) => setEuLang(e.target.value as 'bn' | 'en')}
              >
                <option value="bn">{t('বাংলা', 'বাংলা')}</option>
                <option value="en">English</option>
              </Select>

              <div className="flex flex-col justify-end">
                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-border-strong bg-surface-soft px-3.5 py-2">
                  <span className="text-xs font-semibold text-ink">
                    {t('প্ল্যাটফর্ম সুপার অ্যাডমিন', 'Platform Super Admin')}
                  </span>
                  <input
                    type="checkbox"
                    checked={euIsAdmin}
                    onChange={(e) => setEuIsAdmin(e.target.checked)}
                    className="h-4 w-4 accent-[#2A468E]"
                  />
                </label>
              </div>
            </div>

            <p className="text-xs text-ink-faint">
              {t(
                'সুপার অ্যাডমিন /admin অ্যাক্সেস দেয়। অন্তত ১ জন সুপার অ্যাডমিন সক্রিয় থাকতে হবে।',
                'Grants /admin access. At least 1 platform super admin must remain.',
              )}
            </p>

            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={euSaving}
                onClick={() => void submitEditUserProfile()}
              >
                {euSaving
                  ? t('সেভ হচ্ছে…', 'Saving…')
                  : t('প্রোফাইল সেভ করুন', 'Save Profile')}
              </Button>
            </div>

            {/* Inline Memberships */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  {t('যুক্ত প্রপার্টি ও রোল', 'Linked Properties & Roles')}
                </h3>
                <span className="font-mono text-xs text-ink-muted">
                  {fmt.number(editingUser.memberships.length)}{' '}
                  {t('টি প্রপার্টি', 'properties')}
                </span>
              </div>

              {editingUser.memberships.length === 0 ? (
                <p className="rounded-[8px] border border-dashed border-border-strong bg-surface-soft px-3.5 py-3 text-xs text-ink-muted">
                  {t(
                    'এই ব্যবহারকারী এখনো কোনো প্রপার্টিতে যুক্ত নেই।',
                    'No linked property memberships yet.',
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {editingUser.memberships.map((m) => {
                    const busy = euMemBusyKey === m.propertyId;
                    return (
                      <div
                        key={m.memberId}
                        className="flex flex-col gap-2.5 rounded-[8px] border border-border bg-surface-raised p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            {m.propertyName}
                          </p>
                          <p
                            className={cn(
                              'text-xs font-medium',
                              m.status === 'active'
                                ? 'text-[#047857]'
                                : 'text-[#C92A2A]',
                            )}
                          >
                            {m.status === 'active'
                              ? t('অ্যাক্সেস সক্রিয়', 'Access Active')
                              : t('অ্যাক্সেস নিষ্ক্রিয়', 'Access Disabled')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Select
                            compact
                            disabled={busy}
                            aria-label={t('মেম্বারশিপ রোল', 'Membership role')}
                            value={m.role}
                            onChange={(e) =>
                              void handleUpdateMembership(
                                m.propertyId,
                                e.target.value as PropertyRole,
                                m.status,
                              )
                            }
                            className="min-w-[110px]"
                          >
                            <option value="owner">{t('মালিক', 'Owner')}</option>
                            <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
                            <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
                          </Select>

                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void handleUpdateMembership(
                                m.propertyId,
                                m.role,
                                m.status === 'active' ? 'disabled' : 'active',
                              )
                            }
                          >
                            {m.status === 'active'
                              ? t('নিষ্ক্রিয় করুন', 'Disable')
                              : t('সক্রিয় করুন', 'Enable')}
                          </Button>

                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busy}
                            aria-label={t('সদস্যপদ সরান', 'Remove membership')}
                            leadingIcon={<TrashIcon size={13} />}
                            onClick={() => void handleRemoveMembership(m)}
                          >
                            {t('সরান', 'Remove')}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Assign user to another property */}
              <div className="space-y-2 rounded-[8px] border border-border bg-surface-soft p-3">
                <p className="text-xs font-semibold text-ink">
                  {t('অন্য প্রপার্টিতে যুক্ত করুন', 'Assign to another property')}
                </p>
                {availableAssignProperties.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    {t(
                      'সব বিদ্যমান প্রপার্টিতে ইতিমধ্যে যুক্ত আছেন।',
                      'User is already assigned to all existing properties.',
                    )}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      compact
                      containerClassName="flex-1 min-w-[150px]"
                      aria-label={t('প্রপার্টি নির্বাচন', 'Select property to assign')}
                      value={euAssignPropId}
                      onChange={(e) => setEuAssignPropId(e.target.value)}
                    >
                      {availableAssignProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>

                    <Select
                      compact
                      containerClassName="min-w-[115px]"
                      aria-label={t('রোল নির্বাচন', 'Select role')}
                      value={euAssignRole}
                      onChange={(e) =>
                        setEuAssignRole(e.target.value as PropertyRole)
                      }
                    >
                      <option value="owner">{t('মালিক', 'Owner')}</option>
                      <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
                      <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
                    </Select>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={euMemBusyKey === 'assign' || !euAssignPropId}
                      onClick={() => void handleAssignMembership()}
                    >
                      {t('+ যুক্ত করুন', '+ Assign')}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-border pt-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditingUserId(null)}
              >
                {t('বন্ধ করুন', 'Close')}
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      {/* SHEET 5: Add / Invite User & Property */}
      <Sheet
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        ariaLabel={t('ইউজার যোগ / ইনভাইট ও প্রপার্টি', 'Add / Invite User & Property')}
        className="max-h-[90dvh] overflow-y-auto md:max-w-[34rem]"
      >
        <div className="mt-3 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              {t('ইউজার যোগ / ইনভাইট ও প্রপার্টি', 'Add / Invite User & Property')}
            </h2>
            <p className="text-xs text-ink-muted">
              {t(
                'মালিক, ম্যানেজার বা কেয়ারটেকার যুক্ত করুন এবং বিদ্যমান বা নতুন প্রপার্টিতে লিংক করুন।',
                'Onboard an owner, manager, or caretaker and link or create their property in one pass.',
              )}
            </p>
          </div>

          {/* Mode switcher */}
          <div
            className="inline-flex w-full rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] p-1"
            role="group"
            aria-label={t('প্রভিশনিং মোড', 'Provisioning mode')}
          >
            <button
              type="button"
              aria-pressed={auMode === 'invite'}
              onClick={() => {
                setAuMode('invite');
                setAuEdgeFnUnavailable(false);
                setAuError(null);
              }}
              className={cn(
                'min-h-[36px] flex-1 cursor-pointer rounded-[6px] px-3 text-xs font-semibold transition-all',
                auMode === 'invite'
                  ? 'bg-surface-raised text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.08)]'
                  : 'text-ink-muted hover:text-ink',
              )}
            >
              {t('ইমেইলে ইনভাইট', 'Invite by Email')}
            </button>
            <button
              type="button"
              aria-pressed={auMode === 'create'}
              onClick={() => {
                setAuMode('create');
                setAuError(null);
              }}
              className={cn(
                'min-h-[36px] flex-1 cursor-pointer rounded-[6px] px-3 text-xs font-semibold transition-all',
                auMode === 'create'
                  ? 'bg-surface-raised text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.08)]'
                  : 'text-ink-muted hover:text-ink',
              )}
            >
              {t('সরাসরি তৈরি করুন', 'Create User Now')}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('পুরো নাম', 'Full Name')}
              placeholder={t('যেমন: মাহমুদুল হাসান', 'e.g. Mahmudul Hasan')}
              value={auName}
              onChange={(e) => setAuName(e.target.value)}
            />
            <Input
              label={t('মোবাইল নম্বর', 'Phone')}
              type="tel"
              placeholder="01711-000000"
              value={auPhone}
              onChange={(e) => setAuPhone(e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('ইমেইল ঠিকানা', 'Email Address')}
              type="email"
              placeholder="name@building.bd"
              value={auEmail}
              onChange={(e) => setAuEmail(e.target.value)}
            />
            <Select
              id="au-role"
              label={t('প্রপার্টি রোল', 'Property Role')}
              value={auRole}
              disabled={auPropTarget === 'none'}
              onChange={(e) => setAuRole(e.target.value as PropertyRole)}
            >
              <option value="owner">{t('মালিক', 'Owner')}</option>
              <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
              <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
            </Select>
          </div>

          {auMode === 'create' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={t('অস্থায়ী পাসওয়ার্ড', 'Temporary Password')}
                  type="text"
                  placeholder={t('কমপক্ষে ৬ অক্ষর', 'Min 6 characters')}
                  value={auPassword}
                  onChange={(e) => setAuPassword(e.target.value)}
                  className="font-mono"
                />
                <Select
                  id="au-lang"
                  label={t('পছন্দের ভাষা', 'Preferred Language')}
                  value={auLang}
                  onChange={(e) => setAuLang(e.target.value as 'bn' | 'en')}
                >
                  <option value="bn">{t('বাংলা', 'বাংলা')}</option>
                  <option value="en">English</option>
                </Select>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-border-strong bg-surface-soft px-3.5 py-2.5">
                <div>
                  <span className="block text-xs font-semibold text-ink">
                    {t('প্ল্যাটফর্ম সুপার অ্যাডমিন (is_admin)', 'Platform Super Admin (is_admin)')}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {t('নতুন অ্যাকাউন্টকে /admin অ্যাক্সেস দেবে।', 'Grants /admin governance access immediately.')}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={auIsAdmin}
                  onChange={(e) => setAuIsAdmin(e.target.checked)}
                  className="h-4 w-4 accent-[#2A468E]"
                />
              </label>
            </div>
          ) : null}

          {/* Property Target */}
          <div className="space-y-3 border-t border-border pt-3">
            <span className="block text-sm font-semibold text-ink">
              {t('প্রপার্টি নির্ধারণ', 'Property Target')}
            </span>

            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={t('প্রপার্টি নির্ধারণের ধরন', 'Property target mode')}
            >
              {(
                [
                  ['none', t('শুধু ইউজার (কোনো প্রপার্টি নয়)', 'None / User only')],
                  ['existing', t('বিদ্যমান প্রপার্টি', 'Existing Property')],
                  ['new', t('+ নতুন প্রপার্টি তৈরি করুন', '+ Create New Property Inline')],
                ] as const
              ).map(([modeKey, modeLabel]) => {
                const active = auPropTarget === modeKey;
                return (
                  <button
                    key={modeKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAuPropTarget(modeKey)}
                    className={cn(
                      'min-h-[34px] cursor-pointer rounded-full border px-3 text-xs font-semibold transition-colors',
                      active
                        ? 'border-[#2A468E] bg-[#2A468E] text-white'
                        : 'border-[#8CC3DD] bg-surface-raised text-[#2A468E] hover:border-[#4B9CC2] hover:bg-[#ECF6FB]',
                    )}
                  >
                    {modeLabel}
                  </button>
                );
              })}
            </div>

            {auPropTarget === 'existing' ? (
              properties.length === 0 ? (
                <p className="rounded-[8px] border border-dashed border-border-strong bg-surface-soft px-3.5 py-2.5 text-xs text-ink-muted">
                  {t(
                    'কোনো বিদ্যমান প্রপার্টি নেই। নতুন প্রপার্টি তৈরি করুন।',
                    'No existing properties available. Switch to Create New Property Inline.',
                  )}
                </p>
              ) : (
                <Select
                  id="au-existing-prop"
                  aria-label={t('বিদ্যমান প্রপার্টি', 'Existing Property')}
                  value={auExistingPropId}
                  onChange={(e) => setAuExistingPropId(e.target.value)}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({fmt.number(p.roomCount ?? 0)}/{fmt.number(p.roomLimit)})
                    </option>
                  ))}
                </Select>
              )
            ) : null}

            {auPropTarget === 'new' ? (
              <div className="space-y-3 rounded-[10px] border border-border-strong bg-surface-soft p-3.5">
                <Input
                  label={t('নতুন প্রপার্টির নাম', 'New Property Name')}
                  placeholder={t('যেমন: পদ্মা হাইটস', 'e.g. Padma Heights')}
                  value={auNewPropName}
                  onChange={(e) => setAuNewPropName(e.target.value)}
                />
                <Input
                  label={t('বাড়ির ঠিকানা', 'Building Address')}
                  placeholder={t('যেমন: বাসা ১২, সেক্টর ১১, উত্তরা', 'e.g. House 12, Sector 11, Uttara')}
                  value={auNewPropAddr}
                  onChange={(e) => setAuNewPropAddr(e.target.value)}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    id="au-new-prop-plan"
                    label={t('প্ল্যান (হতে–পর্যন্ত সীমা)', 'Plan (Room Range)')}
                    value={auNewPropPlan}
                    onChange={(e) => {
                      const next = e.target.value as CanonicalPlanKey;
                      setAuNewPropPlan(next);
                      const cur = Number.parseInt(auNewPropLimit, 10);
                      if (next === 'free' && (!Number.isFinite(cur) || cur > STARTER_PLAN.maxRooms)) {
                        setAuNewPropLimit(String(STARTER_PLAN.defaultRoomLimit));
                      } else if (next === 'building' && (!Number.isFinite(cur) || cur < BUILDING_PLAN.minRooms)) {
                        setAuNewPropLimit(String(BUILDING_PLAN.defaultRoomLimit));
                      }
                    }}
                  >
                    {CANONICAL_PLANS.map((plan) => (
                      <option key={plan.key} value={plan.key}>
                        {planOptionLabel(plan.key, t)}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label={t('রুম লিমিট', 'Room Limit')}
                    type="number"
                    inputMode="numeric"
                    min={getPlanDefinition(auNewPropPlan).minRooms}
                    max={getPlanDefinition(auNewPropPlan).maxRooms}
                    value={auNewPropLimit}
                    onChange={(e) => setAuNewPropLimit(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>
                <p className="rounded-[8px] border border-[#D7DD7E] bg-white px-3 py-1.5 font-mono text-[11px] text-[#565E0E]">
                  {planFeeHint(auNewPropPlan, auNewPropLimit, t, fmt)}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    id="au-new-prop-approval"
                    label={t('অনুমোদন অবস্থা', 'Approval Status')}
                    value={auNewPropApproval}
                    onChange={(e) =>
                      setAuNewPropApproval(e.target.value as PropertyApprovalStatus)
                    }
                  >
                    <option value="approved">{t('অনুমোদিত', 'Approved')}</option>
                    <option value="pending">{t('অপেক্ষমাণ', 'Pending')}</option>
                    <option value="rejected">{t('বাতিল', 'Rejected')}</option>
                    <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
                  </Select>
                  <Select
                    id="au-new-prop-sub"
                    label={t('সাবস্ক্রিপশন', 'Subscription Status')}
                    value={auNewPropSubStatus}
                    onChange={(e) =>
                      setAuNewPropSubStatus(e.target.value as SubscriptionStatus)
                    }
                  >
                    <option value="active">{t('সক্রিয়', 'Active')}</option>
                    <option value="trial">{t('ট্রায়াল', 'Trial')}</option>
                    <option value="expired">{t('মেয়াদ শেষ', 'Expired')}</option>
                    <option value="suspended">{t('স্থগিত', 'Suspended')}</option>
                  </Select>
                </div>
              </div>
            ) : null}
          </div>

          {auError ? (
            <div
              role="alert"
              className="space-y-2 rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#C92A2A]"
            >
              <p>{auError}</p>
              {auEdgeFnUnavailable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAuMode('invite');
                    setAuEdgeFnUnavailable(false);
                    setAuError(null);
                  }}
                >
                  {t('ইমেইলে ইনভাইট মোডে যান', 'Switch to Invite by Email')}
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setAddUserOpen(false)}
            >
              {t('বাতিল', 'Cancel')}
            </Button>
            <Button
              className="flex-1"
              disabled={auSaving}
              onClick={() => void submitAddOrInviteUser()}
            >
              {auSaving
                ? t('সম্পন্ন হচ্ছে…', 'Processing…')
                : auMode === 'create'
                  ? t('ইউজার তৈরি ও যুক্ত করুন', 'Create User & Link')
                  : t('ইনভাইট পাঠান ও যুক্ত করুন', 'Send Invite & Link')}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
