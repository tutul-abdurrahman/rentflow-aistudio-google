import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import { PencilIcon } from '../components/Icons';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import Select from '../components/Select';
import Sheet from '../components/Sheet';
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
  if (role === 'owner') return 'border border-[#2A468E]/25 bg-[#EBF0FA] text-[#2A468E]';
  if (role === 'manager') return 'border border-[#8CC3DD] bg-[#EDF7FC] text-[#0B6992]';
  return 'border border-border bg-surface-soft text-ink-muted';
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

  // Edit member (including owner name & role) sheet
  const [editingMember, setEditingMember] = useState<PropertyMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<PropertyRole>('owner');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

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

  function openEditMember(member: PropertyMember) {
    setEditingMember(member);
    setEditName(member.name ?? '');
    setEditRole(member.role);
    setEditError(null);
  }

  async function handleSaveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMember || editSaving) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError(t('সদস্যের নাম লিখুন।', 'Enter member name.'));
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await repo.updateMember(editingMember.id, {
        name: trimmed,
        role: isOwner ? editRole : undefined,
      });
      setEditingMember(null);
      await load();
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : '';
      if (code === 'LAST_OWNER_REQUIRED') {
        setEditError(
          t(
            'প্রতিটি প্রপার্টিতে অন্তত একজন সক্রিয় মালিক থাকতে হবে। অন্য কাউকে মালিক করে তারপর ভূমিকা বদলান।',
            'A property must keep at least one active owner. Assign another owner first.',
          ),
        );
      } else {
        setEditError(
          t(
            'তথ্য আপডেট করা যায়নি। আবার চেষ্টা করুন।',
            'Could not update details. Please try again.',
          ),
        );
      }
    } finally {
      setEditSaving(false);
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
        <div className="mt-4 w-full space-y-4">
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
        <div className="mt-4 w-full">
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
          'মালিক, ম্যানেজার ও কেয়ারটেকারের তথ্য এবং ভূমিকা নিয়ন্ত্রণ করুন',
          'Manage owner, manager and caretaker details and roles',
        )}
        backTo="/more"
      />

      <div className="mt-4 w-full space-y-5">
        {isOwner ? (
          <section className="rounded-[12px] border border-border bg-surface-raised p-4 sm:p-5 shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
            <h2 className="font-display text-base font-semibold text-ink">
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
              className="mt-4 grid gap-3 sm:grid-cols-[1fr_11rem_auto] sm:items-end"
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
              <Select
                id="invite-role"
                label={t('ভূমিকা', 'Role')}
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as 'manager' | 'caretaker')
                }
              >
                <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
                <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
              </Select>
              <Button type="submit" disabled={inviting}>
                {inviting
                  ? t('তৈরি হচ্ছে…', 'Creating…')
                  : t('ইনভাইট তৈরি করুন', 'Create invite')}
              </Button>
            </form>

            {inviteError ? (
              <p className="mt-2 text-xs font-semibold text-[#C92A2A]">
                {inviteError}
              </p>
            ) : null}

            {createdInvite ? (
              <div className="mt-4 rounded-[8px] border border-[#8CC3DD] bg-[#EDF7FC] p-3.5">
                <p className="text-xs font-semibold text-ink">
                  {t(
                    'ইনভাইট লিংক তৈরি হয়েছে — এটি কপি করে পাঠান:',
                    'Invite link ready — copy and share it:',
                  )}
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code className="flex-1 overflow-x-auto rounded-[6px] border border-border bg-surface-raised px-3 py-2 text-xs text-ink">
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
          <div className="rounded-[12px] border border-border bg-surface-soft px-4 py-3 text-sm text-ink-muted">
            {t(
              'শুধুমাত্র প্রপার্টি মালিক নতুন সদস্য যোগ বা ভূমিকা পরিবর্তন করতে পারবেন।',
              'Only the property owner can invite members or change roles.',
            )}
          </div>
        )}

        {/* Members List */}
        <section className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('বর্তমান সদস্যরা', 'Team members')}
            </h2>
            <span className="inline-flex items-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857] tabular-nums">
              {`${fmt.digits(members.filter((m) => m.status === 'active').length)} ${t('সক্রিয়', 'active')}`}
            </span>
          </div>

          {members.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t('কোনো সদস্য নেই', 'No members yet')} />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {members.map((member) => {
                const isDisabled = member.status === 'disabled';
                const canToggle = isOwner && member.role !== 'owner';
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
                            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            roleBadgeClass(member.role),
                          )}
                        >
                          {roleLabel(member.role, t)}
                        </span>
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-xs font-semibold',
                            isDisabled
                              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#C92A2A]'
                              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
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

                    {isOwner ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditMember(member)}
                          disabled={busyId === member.id}
                          className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-3.5 py-1.5 text-xs font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
                        >
                          <PencilIcon size={14} />
                          {t('আপডেট', 'Edit')}
                        </button>
                        {canToggle ? (
                          <Button
                            variant={isDisabled ? 'secondary' : 'danger'}
                            size="sm"
                            disabled={busyId === member.id}
                            onClick={() => void handleToggleStatus(member)}
                          >
                            {isDisabled
                              ? t('সক্রিয় করুন', 'Enable')
                              : t('নিষ্ক্রিয় করুন', 'Disable')}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Pending Invites */}
        <section className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
            <h2 className="font-display text-base font-semibold text-ink">
              {t('অপেক্ষমাণ ইনভাইট', 'Pending invites')}
            </h2>
            <span className="inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] tabular-nums">
              {`${fmt.digits(pendingInvites.length)} ${t('অপেক্ষমাণ', 'pending')}`}
            </span>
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
                          'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          roleBadgeClass(invite.role),
                        )}
                      >
                        {roleLabel(invite.role, t)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-faint tabular-nums">
                      {t('মেয়াদ:', 'Expires:')}{' '}
                      {fmt.date(invite.expiresAt.slice(0, 10))}
                    </p>
                  </div>

                  {isOwner ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void copyInviteLink(invite)}
                      >
                        {copiedId === invite.id
                          ? t('কপি হয়েছে', 'Copied')
                          : t('লিংক কপি করুন', 'Copy Link')}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyId === invite.id}
                        onClick={() => void handleRevoke(invite.id)}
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

        <section className="rounded-[12px] border border-border bg-[#EBF0FA]/40 p-4 text-xs text-ink-muted space-y-1.5" aria-label={t('অনুমতির সীমা', 'Permission boundaries')}>
          <p className="font-semibold text-ink">{t('অনুমতির সীমা', 'Permission boundaries')}</p>
          <p>{t('মালিক: ইউটিলিটি নিয়ম, টিম, আয়-ব্যয় ও খালি রুম মুছা সহ সম্পূর্ণ নিয়ন্ত্রণ।', 'Owner: Full access including Utility Rules, Team, Finance, and deleting vacant rooms.')}</p>
          <p>{t('ম্যানেজার: মিটার, বিল, ভাড়াটে, আদায় ও ভবনের আয়-ব্যয় পরিচালনা করেন।', 'Manager: Manages meters, bills, tenants, collections, and building income/expenses.')}</p>
          <p>{t('কেয়ারটেকার: মিটার লেখা, ভাড়া আদায় ও স্লিপ প্রিন্ট — আয়-ব্যয় ও ভবন সেটিংস গোপন থাকে।', 'Caretaker: Enters meter readings, collects rent, and prints slips — Finance & Property Rules stay hidden.')}</p>
        </section>
      </div>

      <Sheet
        open={editingMember !== null}
        onClose={() => setEditingMember(null)}
        ariaLabel={t('সদস্যের তথ্য আপডেট করুন', 'Update member details')}
      >
        {editingMember ? (
          <form onSubmit={handleSaveMember} className="space-y-4 pt-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('সদস্যের তথ্য আপডেট করুন', 'Update member details')}
              </h2>
              {editingMember.email ? (
                <p className="mt-0.5 text-xs text-ink-muted">
                  {editingMember.email}
                </p>
              ) : null}
            </div>

            <Input
              label={t('নাম', 'Name')}
              value={editName}
              placeholder={t('পূর্ণ নাম লিখুন', 'Enter full name')}
              onChange={(e) => {
                setEditName(e.target.value);
                setEditError(null);
              }}
            />

            <Select
              label={t('ভূমিকা', 'Role')}
              value={editRole}
              disabled={!isOwner}
              onChange={(e) => {
                setEditRole(e.target.value as PropertyRole);
                setEditError(null);
              }}
              helper={
                editingMember.role === 'owner'
                  ? t(
                      'অন্য সদস্যকে মালিক না করে একমাত্র মালিকের ভূমিকা বদলানো যাবে না।',
                      'Assign another owner before changing the sole owner’s role.',
                    )
                  : undefined
              }
            >
              <option value="owner">{t('মালিক', 'Owner')}</option>
              <option value="manager">{t('ম্যানেজার', 'Manager')}</option>
              <option value="caretaker">{t('কেয়ারটেকার', 'Caretaker')}</option>
            </Select>

            {editError ? (
              <p role="alert" className="text-xs font-semibold text-[#C92A2A]">
                {editError}
              </p>
            ) : null}

            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={() => setEditingMember(null)}
              >
                {t('বাতিল', 'Cancel')}
              </Button>
              <Button type="submit" className="flex-1" disabled={editSaving}>
                {editSaving ? t('সেভ হচ্ছে…', 'Saving…') : t('সেভ করুন', 'Save')}
              </Button>
            </div>
          </form>
        ) : null}
      </Sheet>
    </>
  );
}
