import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import { cn } from '../lib/cn';
import { useI18n } from '../lib/i18n';
import type {
  PropertyInvite,
  PropertyMember,
  PropertyRole,
} from '../lib/types';

function roleLabel(role: PropertyRole, t: (bn: string, en: string) => string): string {
  if (role === 'owner') return t('মালিক', 'Owner');
  if (role === 'manager') return t('ম্যানেজার', 'Manager');
  return t('কেয়ারটেকার', 'Caretaker');
}

function roleBadgeClass(role: PropertyRole): string {
  if (role === 'owner') return 'bg-primary-tint text-primary';
  if (role === 'manager') return 'bg-info-tint text-info';
  return 'bg-surface-soft text-ink-muted';
}

export default function TeamManagement() {
  const repo = useRepository();
  const { t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [myRole, setMyRole] = useState<PropertyRole | null>(null);
  const [members, setMembers] = useState<PropertyMember[]>([]);
  const [invites, setInvites] = useState<PropertyInvite[]>([]);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'manager' | 'caretaker'>('manager');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<PropertyInvite | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [currentRole, memberList, inviteList] = await Promise.all([
        repo.getMyRole(),
        repo.listMembers(),
        repo.listInvites(),
      ]);
      setMyRole(currentRole);
      setMembers(memberList);
      setInvites(inviteList);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const isOwner = myRole === 'owner';

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || inviting) return;
    setInviteError(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setInviteError(t('সঠিক ইমেইল ঠিকানা দিন।', 'Enter a valid email address.'));
      return;
    }

    setInviting(true);
    try {
      const invite = await repo.inviteMember({ email: trimmed, role });
      setCreatedInvite(invite);
      setEmail('');
      await load();
    } catch {
      setInviteError(
        t('ইনভাইট তৈরি করা যায়নি। আবার চেষ্টা করুন।', 'Could not create invite. Please try again.'),
      );
    } finally {
      setInviting(false);
    }
  }

  async function copyInviteLink(invite: PropertyInvite) {
    const url = `${window.location.origin}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === invite.id ? null : prev));
      }, 2000);
    } catch {
      // Fallback: prompt selection if clipboard API is blocked
      window.prompt(t('লিংকটি কপি করুন:', 'Copy this invite link:'), url);
    }
  }

  async function handleRevoke(inviteId: string) {
    if (!isOwner || busyId) return;
    setBusyId(inviteId);
    try {
      await repo.revokeInvite(inviteId);
      if (createdInvite?.id === inviteId) setCreatedInvite(null);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRoleChange(memberId: string, nextRole: PropertyRole) {
    if (!isOwner || busyId) return;
    setBusyId(memberId);
    try {
      await repo.updateMemberRole(memberId, nextRole);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleStatus(member: PropertyMember) {
    if (!isOwner || busyId) return;
    setBusyId(member.id);
    try {
      await repo.toggleMemberStatus(
        member.id,
        member.status === 'active' ? 'disabled' : 'active',
      );
      await load();
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader
          title={t('টিম ও পারমিশন', 'Team & permissions')}
          backTo="/more"
        />
        <div className="mx-auto mt-4 max-w-3xl space-y-4">
          <div className="skeleton h-32 w-full rounded-card" />
          <div className="skeleton h-48 w-full rounded-card" />
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader
          title={t('টিম ও পারমিশন', 'Team & permissions')}
          backTo="/more"
        />
        <div className="mx-auto mt-4 max-w-3xl">
          <ErrorState {...loadErrorCopy(t)} onRetry={() => void load()} />
        </div>
      </>
    );
  }

  const pendingInvites = invites.filter((inv) => inv.status === 'pending');

  return (
    <>
      <PageHeader
        title={t('টিম ও পারমিশন', 'Team & permissions')}
        subtitle={t(
          'ম্যানেজার ও কেয়ারটেকার যোগ করে ভূমিকা নিয়ন্ত্রণ করুন',
          'Invite managers and caretakers and manage their roles',
        )}
        backTo="/more"
      />

      <div className="mx-auto mt-4 max-w-3xl space-y-5">
        {isOwner ? (
          <section className="rounded-card border border-border bg-surface-raised p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink">
              {t('নতুন সদস্য ইনভাইট করুন', 'Invite team member')}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {t(
                'ইনভাইট লিংক তৈরি করে আপনার ম্যানেজার বা কেয়ারটেকারকে পাঠান।',
                'Generate an invite link and share it with your manager or caretaker.',
              )}
            </p>

            <form
              onSubmit={handleInvite}
              className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end"
            >
              <Input
                label={t('ইমেইল', 'Email')}
                type="email"
                placeholder="staff@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setInviteError(null);
                }}
              />
              <div>
                <label
                  htmlFor="invite-role"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  {t('ভূমিকা', 'Role')}
                </label>
                <select
                  id="invite-role"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as 'manager' | 'caretaker')
                  }
                  className="w-full rounded-input border border-border bg-surface-raised px-3.5 py-3 text-sm text-ink focus:border-border-focus"
                >
                  <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
                  <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
                </select>
              </div>
              <Button type="submit" disabled={inviting}>
                {inviting
                  ? t('তৈরি হচ্ছে…', 'Creating…')
                  : t('ইনভাইট তৈরি করুন', 'Create invite')}
              </Button>
            </form>

            {inviteError ? (
              <p className="mt-2 text-xs font-medium text-danger">
                {inviteError}
              </p>
            ) : null}

            {createdInvite ? (
              <div className="mt-4 rounded-md border border-primary/30 bg-primary-tint/40 p-3.5">
                <p className="text-xs font-semibold text-ink">
                  {t(
                    'ইনভাইট লিংক তৈরি হয়েছে — এটি কপি করে পাঠান:',
                    'Invite link ready — copy and share it:',
                  )}
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code className="flex-1 overflow-x-auto rounded-sm border border-border bg-surface-raised px-3 py-2 text-xs text-ink">
                    {`${window.location.origin}/invite/${createdInvite.token}`}
                  </code>
                  <Button
                    variant="secondary"
                    onClick={() => void copyInviteLink(createdInvite)}
                  >
                    {copiedId === createdInvite.id
                      ? t('কপি হয়েছে', 'Copied')
                      : t('লিংক কপি করুন', 'Copy Link')}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        ) : (
          <div className="rounded-card border border-border bg-surface-soft px-4 py-3 text-sm text-ink-muted">
            {t(
              'শুধুমাত্র প্রপার্টি মালিক নতুন সদস্য যোগ বা ভূমিকা পরিবর্তন করতে পারবেন।',
              'Only the property owner can invite members or change roles.',
            )}
          </div>
        )}

        {/* Members List */}
        <section className="rounded-card border border-border bg-surface-raised">
          <div className="border-b border-border px-4 py-3.5">
            <h2 className="text-base font-semibold text-ink">
              {t('বর্তমান সদস্যরা', 'Team members')}
            </h2>
          </div>

          {members.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={t('কোনো সদস্য নেই', 'No members yet')}
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {members.map((member) => {
                const isDisabled = member.status === 'disabled';
                const canManage = isOwner && member.role !== 'owner';
                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-ink">
                          {member.name || member.email || member.userId}
                        </p>
                        <span
                          className={cn(
                            'rounded-pill px-2.5 py-0.5 text-xs font-medium',
                            roleBadgeClass(member.role),
                          )}
                        >
                          {roleLabel(member.role, t)}
                        </span>
                        <span
                          className={cn(
                            'rounded-pill px-2 py-0.5 text-xs font-medium',
                            isDisabled
                              ? 'bg-danger-tint text-danger'
                              : 'bg-success-tint text-success',
                          )}
                        >
                          {isDisabled
                            ? t('নিষ্ক্রিয়', 'Disabled')
                            : t('সক্রিয়', 'Active')}
                        </span>
                      </div>
                      {member.email ? (
                        <p className="mt-0.5 truncate text-xs text-ink-muted">
                          {member.email}
                        </p>
                      ) : null}
                    </div>

                    {canManage ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={t('ভূমিকা পরিবর্তন', 'Change role')}
                          value={member.role}
                          disabled={busyId === member.id}
                          onChange={(e) =>
                            void handleRoleChange(
                              member.id,
                              e.target.value as PropertyRole,
                            )
                          }
                          className="rounded-input border border-border bg-surface-raised px-3 py-2 text-xs font-medium text-ink focus:border-border-focus"
                        >
                          <option value="manager">
                            {t('ম্যানেজার', 'Manager')}
                          </option>
                          <option value="caretaker">
                            {t('কেয়ারটেকার', 'Caretaker')}
                          </option>
                        </select>
                        <Button
                          variant={isDisabled ? 'secondary' : 'danger'}
                          disabled={busyId === member.id}
                          onClick={() => void handleToggleStatus(member)}
                          className="px-3.5 py-2 text-xs"
                        >
                          {isDisabled
                            ? t('সক্রিয় করুন', 'Enable')
                            : t('নিষ্ক্রিয় করুন', 'Disable')}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Pending Invites */}
        <section className="rounded-card border border-border bg-surface-raised">
          <div className="border-b border-border px-4 py-3.5">
            <h2 className="text-base font-semibold text-ink">
              {t('অপেক্ষমাণ ইনভাইট', 'Pending invites')}
            </h2>
          </div>

          {pendingInvites.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={t('কোনো অপেক্ষমাণ ইনভাইট নেই', 'No pending invites')}
                caption={t(
                  'নতুন ইনভাইট পাঠালে তা এখানে দেখাবে।',
                  'Sent invites awaiting acceptance will appear here.',
                )}
              />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {pendingInvites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-ink">
                        {invite.email}
                      </p>
                      <span
                        className={cn(
                          'rounded-pill px-2.5 py-0.5 text-xs font-medium',
                          roleBadgeClass(invite.role),
                        )}
                      >
                        {roleLabel(invite.role, t)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-faint">
                      {t('মেয়াদ:', 'Expires:')}{' '}
                      {fmt.date(invite.expiresAt.slice(0, 10))}
                    </p>
                  </div>

                  {isOwner ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => void copyInviteLink(invite)}
                        className="px-3.5 py-2 text-xs"
                      >
                        {copiedId === invite.id
                          ? t('কপি হয়েছে', 'Copied')
                          : t('লিংক কপি করুন', 'Copy Link')}
                      </Button>
                      <Button
                        variant="danger"
                        disabled={busyId === invite.id}
                        onClick={() => void handleRevoke(invite.id)}
                        className="px-3.5 py-2 text-xs"
                      >
                        {t('বাতিল করুন', 'Revoke')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
