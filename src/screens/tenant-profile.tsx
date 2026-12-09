import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import {
  ClockIcon,
  FileTextIcon,
  LogOutIcon,
  PencilIcon,
  ShuffleIcon,
  UserIcon,
  WalletIcon,
} from '../components/Icons';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';
import { useI18n } from '../lib/i18n';
import { initials } from '../lib/view';
import { useAsync } from '../lib/useAsync';
import type { Bill, BillStatus, MonthKey, Property, Room, Tenant } from '../lib/types';

interface BillRow {
  month: MonthKey;
  total: number;
  status: BillStatus;
}

interface ProfileData {
  tenant: Tenant;
  room: Room | null;
  property: Property;
  activeMonth: MonthKey;
  totalDue: number;
  openBills: Bill[];
  meterCurrent: number | null;
  billRows: BillRow[];
}

interface ActionTileProps {
  to: string;
  label: string;
  icon: ReactNode;
  tone?: 'default' | 'danger';
}

function ActionTile({ to, label, icon, tone = 'default' }: ActionTileProps) {
  return (
    <Link
      to={to}
      className={
        tone === 'danger'
          ? 'flex flex-col items-center gap-1.5 rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] px-1 py-3 text-[#C92A2A] transition-colors hover:border-[#C92A2A] hover:bg-[#FEE2E2]'
          : 'flex flex-col items-center gap-1.5 rounded-[12px] border border-border bg-surface-raised px-1 py-3 text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#EBF0FA]/60'
      }
    >
      <span className="shrink-0">{icon}</span>
      <span
        className={
          tone === 'danger'
            ? 'text-center text-xs font-semibold leading-tight text-[#C92A2A]'
            : 'text-center text-xs font-semibold leading-tight text-ink'
        }
      >
        {label}
      </span>
    </Link>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3.5">
      <dt className="shrink-0 text-sm text-ink-muted">{label}</dt>
      <dd className="text-right text-sm font-medium text-ink tabular-nums">{children}</dd>
    </div>
  );
}

function statusChip(status: BillStatus) {
  return <StatusChip variant={status} />;
}

export default function TenantProfile() {
  const repository = useRepository();
  const { id } = useParams<{ id: string }>();
  const { t, fmt } = useI18n();

  const { data, loading, error } = useAsync<ProfileData | null>(async () => {
    if (!id) return null;
    const tenant = await repository.getTenant(id);
    if (!tenant) return null;

    const [rooms, property, activeMonth] = await Promise.all([
      repository.listRooms(),
      repository.getProperty(),
      repository.getActiveMonth(),
    ]);
    const [dueSummary, meter, history] = await Promise.all([
      repository.getTenantTotalDue(tenant.id),
      repository.getMeterEntry(activeMonth),
      repository.getTenantHistory(tenant.id),
    ]);

    const room = rooms.find((candidate) => candidate.id === tenant.roomId) ?? null;
    const meterCurrent = tenant.roomId
      ? (meter?.rooms.find((row) => row.roomId === tenant.roomId)?.current ?? null)
      : null;

    const months = [
      ...new Set(
        history
          .filter((event) => event.label === 'মাসিক বিল')
          .map((event) => event.date.slice(0, 7)),
      ),
    ].sort((a, b) => b.localeCompare(a));
    const monthBills = await Promise.all(months.map((month) => repository.listBills(month)));
    const billRows: BillRow[] = monthBills
      .map((list, index) => {
        const found = list.find((candidate) => candidate.tenantId === tenant.id);
        return found ? { month: months[index], total: found.total, status: found.status } : null;
      })
      .filter((row): row is BillRow => row !== null);

    return {
      tenant,
      room,
      property,
      activeMonth,
      totalDue: dueSummary.totalDue,
      openBills: dueSummary.openBills,
      meterCurrent,
      billRows,
    };
  }, [repository, id]);

  if (loading && !data) {
    return (
      <div className="w-full">
        <div className="mt-6 h-28 animate-pulse rounded-card bg-surface-soft" aria-hidden="true" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full">
        <p role="alert" className="mt-4 rounded-card border border-danger bg-danger-tint px-4 py-3 text-sm text-danger">
          {t('প্রোফাইল লোড করা যায়নি।', 'Could not load the profile.')}
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="w-full">
        <PageHeader title={t('রেন্টি প্রোফাইল', 'Tenant profile')} backTo="/tenants" />
        <p className="mt-4 rounded-card border border-border bg-surface-raised px-4 py-6 text-center text-sm text-ink-muted">
          {t('রেন্টি খুঁজে পাওয়া যায়নি।', 'Tenant not found.')}
        </p>
      </div>
    );
  }

  const { tenant, room, property, activeMonth, totalDue, openBills, meterCurrent, billRows } = data;
  const outstanding = totalDue;
  const hasPrevDue = openBills.some((b) => b.lines.some((line) => line.kind === 'prev_due' && line.amount > 0));
  const isActive = tenant.status === 'active';
  /**
   * An archived tenant keeps their LAST room, and a room carries TODAY's rent
   * — not the rent they paid. The label has to say which one it is, so the
   * profile never presents the room's current rent as the archived tenant's
   * own. An active tenant keeps the "Monthly rent" label, byte for byte.
   */
  const rentLabel = isActive
    ? t('মাসিক ভাড়া', 'Monthly rent')
    : t('রুমের বর্তমান ভাড়া', "Room's current rent");
  const rentValue = isActive
    ? fmt.taka(room?.rent ?? 0)
    : room
      ? fmt.taka(room.rent)
      : '—';

  return (
    <div className="w-full">
      <PageHeader
        title={t('রেন্টি প্রোফাইল', 'Tenant profile')}
        subtitle={property.name}
        backTo="/tenants"
        action={
          <span className="ml-auto shrink-0 rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink-faint">
            {fmt.month(activeMonth)}
          </span>
        }
      />

      <section className="mt-4 rounded-[12px] border border-border bg-surface-raised p-5 shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('রেন্টি পরিচিতি', 'Tenant identity')}>
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#EBF0FA] text-lg font-bold text-[#2A468E] ring-1 ring-[#2A468E]/15">
            {initials(tenant.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display truncate text-lg font-bold text-ink">{tenant.name}</h2>
            <p className="mt-0.5 text-sm text-ink-muted tabular-nums">
              {`${t('রুম', 'Room')} ${fmt.digits(room?.number ?? '—')} · ${fmt.month(activeMonth)}`}
            </p>
          </div>
          {isActive ? (
            <StatusChip variant="paid" label={t('সক্রিয়', 'Active')} />
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-soft px-3 py-1 text-xs font-medium text-ink-faint">
              <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" aria-hidden="true" />
              {t('প্রাক্তন', 'Previous')}
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between rounded-[8px] bg-[#EBF0FA]/60 px-4 py-3">
          <span className="text-sm text-ink-muted">{rentLabel}</span>
          <span className="text-sm font-bold text-ink tabular-nums">{rentValue}</span>
        </div>
      </section>

      <section className="mt-3 grid grid-cols-4 gap-2.5" aria-label={t('দ্রুত অ্যাকশন', 'Quick actions')}>
        {isActive ? (
          <>
            <ActionTile to={`/tenants/${tenant.id}/shift`} label={t('রুম বদল', 'Room change')} icon={<ShuffleIcon size={20} />} />
            <ActionTile to={`/tenants/${tenant.id}/edit`} label={t('সম্পাদনা', 'Edit')} icon={<PencilIcon size={20} />} />
            <ActionTile to={`/tenants/${tenant.id}/move-out`} label={t('মুভ আউট', 'Move-out')} tone="danger" icon={<LogOutIcon size={20} />} />
          </>
        ) : null}
        <ActionTile to={`/tenants/${tenant.id}/history`} label={t('লেজার', 'Ledger')} icon={<ClockIcon size={20} />} />
      </section>

      <div className="mt-3 grid md:grid-cols-2 md:gap-3 lg:gap-4">
        <section className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('তথ্য', 'Details')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <UserIcon className="shrink-0 text-[#2A468E]" />
            <h2 className="font-display text-base font-semibold text-ink">{t('তথ্য', 'Details')}</h2>
          </div>
          <dl className="divide-y divide-border">
            <InfoRow label={t('মোবাইল', 'Mobile')}>{fmt.phone(tenant.phone)}</InfoRow>
            <InfoRow label={t('যোগদানের তারিখ', 'Move-in date')}>{fmt.date(tenant.moveInDate)}</InfoRow>
            {tenant.nidNumber ? (
              <InfoRow label={t('এনআইডি নম্বর', 'NID number')}>{fmt.digits(tenant.nidNumber)}</InfoRow>
            ) : null}
            {tenant.emergencyContact ? (
              <InfoRow label={t('জরুরি যোগাযোগ', 'Emergency contact')}>{tenant.emergencyContact}</InfoRow>
            ) : null}
            {meterCurrent !== null ? (
              <InfoRow label={t('সাব-মিটারের শেষ রিডিং', 'Last sub-meter reading')}>
                {`${fmt.number(meterCurrent)} ${t('ইউনিট', 'units')}`}
              </InfoRow>
            ) : null}
          </dl>
        </section>

        <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)] md:mt-0" aria-label={t('আর্থিক', 'Financials')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <WalletIcon className="shrink-0 text-[#2A468E]" />
            <h2 className="font-display text-base font-semibold text-ink">{t('আর্থিক', 'Financials')}</h2>
          </div>
          <dl className="divide-y divide-border">
            <InfoRow label={rentLabel}>{rentValue}</InfoRow>
            <InfoRow label={t('জমা / নিরাপত্তা আমানত', 'Security deposit')}>
              {fmt.taka(tenant.depositAmount ?? 0)}
            </InfoRow>
            <InfoRow label={t('মোট বকেয়া', 'Total due')}>
              {outstanding > 0 ? (
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <span className="font-bold text-[#C92A2A]">{fmt.taka(outstanding)}</span>
                  <StatusChip variant={hasPrevDue ? 'overdue' : 'due'} />
                </span>
              ) : (
                <span className="font-semibold text-[#047857]">{t('বাকি নেই', 'Nothing due')}</span>
              )}
            </InfoRow>
            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <dt className="shrink-0 text-sm text-ink-muted">{t('অবস্থা', 'Status')}</dt>
              <dd>
                {isActive ? (
                  <StatusChip variant="paid" label={t('সক্রিয়', 'Active')} />
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-3 py-1 text-xs font-medium text-ink-faint">
                    <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" aria-hidden="true" />
                    {t('প্রাক্তন', 'Previous')}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {billRows.length > 0 ? (
        <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('বিলের ইতিহাস', 'Bill history')}>
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-display flex items-center gap-2 text-base font-semibold text-ink">
              <FileTextIcon className="shrink-0 text-[#2A468E]" />
              {t('বিলের ইতিহাস', 'Bill history')}
            </h2>
            <Link to={`/tenants/${tenant.id}/history`} className="text-sm font-semibold text-[#2A468E] hover:text-[#1E3570]">
              {t('পুরো লেজার', 'Full ledger')}
            </Link>
          </div>
          <div className="divide-y divide-border">
            {billRows.map((row) => (
              <div key={row.month} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{fmt.month(row.month)}</p>
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {`${t('মোট', 'Total')} ${fmt.taka(row.total)}`}
                  </p>
                </div>
                {statusChip(row.status)}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
