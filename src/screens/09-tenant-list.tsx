import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { buttonClass } from '../components/Button';
import EmptyState from '../components/EmptyState';
import { ChevronRightIcon, PlusIcon, SearchIcon, UsersIcon } from '../components/Icons';
import PageHeader from '../components/PageHeader';
import { cn } from '../lib/cn';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { initials, openAmount } from '../lib/view';
import { useAsync } from '../lib/useAsync';
import type { Bill, Room, Tenant } from '../lib/types';

type Filter = 'all' | 'active' | 'vacant';

interface TenantListData {
  tenants: Tenant[];
  rooms: Room[];
  bills: Bill[];
  archivedCount: number;
}

/** Bangla-aware search over name + room number (ASCII and Bengali digits). */
function matches(
  query: string,
  name: string,
  roomNumber: string,
  digits: (value: string | number) => string,
): boolean {
  if (!query) return true;
  const bangla = query.toLowerCase();
  return (
    name.toLowerCase().includes(bangla) ||
    roomNumber.includes(asciiDigits(query)) ||
    digits(roomNumber).includes(bangla)
  );
}

function MiniChip({ tone, children }: { tone: 'active' | 'due' | 'overdue'; children: ReactNode }) {
  const styles =
    tone === 'active'
      ? 'bg-success-tint text-success'
      : tone === 'due'
        ? 'bg-warning-tint text-ink'
        : 'bg-danger-tint text-danger';
  const dot = tone === 'active' ? 'bg-success' : tone === 'due' ? 'bg-warning' : 'bg-danger';
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-pill px-2 py-0.5 text-xs font-medium', styles)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden="true" />
      {children}
    </span>
  );
}

function TenantCard({ tenant, room, bill }: { tenant: Tenant; room?: Room; bill?: Bill }) {
  const { t, fmt } = useI18n();
  const outstanding = bill ? openAmount(bill.total, bill.paidAmount) : 0;

  return (
    <Link
      to={`/tenants/${tenant.id}`}
      className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-4 transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-tint to-[#CBEAE5] text-sm font-bold text-primary ring-1 ring-primary/15">
        {initials(tenant.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-ink">{tenant.name}</p>
          <MiniChip tone="active">{t('সক্রিয়', 'Active')}</MiniChip>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-ink-muted">
            {`${t('রুম', 'Room')} ${fmt.digits(room?.number ?? '—')} · ${t('ভাড়া', 'Rent')} ${fmt.taka(room?.rent ?? 0)}`}
          </p>
          {outstanding > 0 ? (
            <MiniChip tone={bill?.status === 'due' ? 'overdue' : 'due'}>
              {`${fmt.taka(outstanding)} ${t('বাকি', 'Remaining')}`}
            </MiniChip>
          ) : null}
        </div>
      </div>
      <ChevronRightIcon size={18} className="shrink-0 text-ink-faint" />
    </Link>
  );
}

function VacantCard({ room }: { room: Room }) {
  const { t, fmt } = useI18n();
  return (
    <Link
      to={`/tenants/add?roomId=${encodeURIComponent(room.id)}`}
      className="flex items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface-raised p-4 transition-all hover:border-primary/45 hover:bg-primary-tint/20"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-soft text-sm font-bold text-ink-faint">
        {fmt.digits(room.number)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-muted">
          {`${t('খালি রুম', 'Vacant room')} ${fmt.digits(room.number)}`}
        </p>
        <p className="mt-0.5 text-xs text-ink-faint">{t('রেন্টি যোগ করুন', 'Add tenant')}</p>
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
        <PlusIcon size={16} />
      </span>
    </Link>
  );
}

function SkeletonCard() {
  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-4">
      <span className="skeleton h-11 w-11 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="skeleton h-4 w-2/3 rounded-pill" />
        <div className="skeleton h-3 w-1/2 rounded-pill" />
      </div>
    </div>
  );
}

const CHIP_BASE =
  'inline-flex items-center gap-1 rounded-pill border px-3.5 py-1.5 text-sm transition-all';
const CHIP_IDLE = 'border-border bg-surface-raised font-medium text-ink-muted hover:border-border-strong hover:bg-surface-soft hover:text-ink';
const CHIP_ACTIVE = 'border-[#095E54] bg-gradient-to-b from-[#118B7C] to-[#0B6A5F] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(13,122,109,0.45)]';

export default function TenantList() {
  const repository = useRepository();
  const { t, fmt } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const { data, loading, error } = useAsync<TenantListData>(async () => {
    const [tenants, rooms, archived, activeMonth] = await Promise.all([
      repository.listTenants('active'),
      repository.listRooms(),
      repository.listTenants('archived'),
      repository.getActiveMonth(),
    ]);
    const bills = await repository.listBills(activeMonth);
    return { tenants, rooms, bills, archivedCount: archived.length };
  }, [repository]);

  const rooms = data?.rooms ?? [];
  const tenants = data?.tenants ?? [];
  const vacantRooms = useMemo(() => rooms.filter((room) => room.status === 'vacant'), [rooms]);

  const roomMap = useMemo(() => new Map(rooms.map((room) => [room.id, room])), [rooms]);
  const billByTenant = useMemo(
    () => new Map((data?.bills ?? []).map((bill) => [bill.tenantId, bill])),
    [data?.bills],
  );

  const compareRooms = (a: string, b: string) =>
    asciiDigits(a).localeCompare(asciiDigits(b), undefined, {
      numeric: true,
      sensitivity: 'base',
    });

  const trimmed = query.trim();
  const visibleTenants = tenants
    .filter((tenant) =>
      matches(trimmed, tenant.name, roomMap.get(tenant.roomId ?? '')?.number ?? '', fmt.digits),
    )
    .sort((a, b) => {
      const roomA = roomMap.get(a.roomId ?? '')?.number ?? '';
      const roomB = roomMap.get(b.roomId ?? '')?.number ?? '';
      if (!roomA && !roomB) return a.name.localeCompare(b.name);
      if (!roomA) return 1;
      if (!roomB) return -1;
      const cmp = compareRooms(roomA, roomB);
      return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
    });
  const visibleVacant = vacantRooms
    .filter((room) => matches(trimmed, '', room.number, fmt.digits))
    .sort((a, b) => compareRooms(a.number, b.number));

  const showTenants = filter !== 'vacant';
  const showVacant = filter !== 'active';

  const subtitle = t(
    `${fmt.digits(tenants.length)} জন সক্রিয় · ${fmt.digits(vacantRooms.length)}টি খালি রুম`,
    `${fmt.digits(tenants.length)} active · ${fmt.digits(vacantRooms.length)} vacant ${
      vacantRooms.length === 1 ? 'room' : 'rooms'
    }`,
  );

  return (
    <>
      <PageHeader
        title={t('রেন্টি', 'Tenants')}
        subtitle={loading && !data ? undefined : subtitle}
        action={
          <Link
            to="/tenants/add"
            className={buttonClass({
              variant: 'primary',
              className: 'shrink-0 px-4 py-2.5 text-sm',
            })}
          >
            <PlusIcon size={16} />
            {t('নতুন', 'New')}
          </Link>
        }
      />

      <div className="mt-4">
        <div className="relative">
          <SearchIcon size={18} className="pointer-events-none absolute inset-y-0 left-4 my-auto text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('নাম বা রুম খুঁজুন…', 'Search by name or room…')}
            aria-label={t('রেন্টি খুঁজুন', 'Search tenants')}
            className="w-full rounded-input border border-border bg-surface-raised py-3 pl-11 pr-4 text-md text-ink shadow-[0_1px_2px_rgba(18,32,42,0.03)] transition-colors hover:border-border-strong placeholder:text-ink-faint focus:border-border-focus"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={cn(CHIP_BASE, filter === 'all' ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {t('সব', 'All')} {fmt.digits(tenants.length + vacantRooms.length)}
          </button>
          <button
            type="button"
            aria-pressed={filter === 'active'}
            onClick={() => setFilter('active')}
            className={cn(CHIP_BASE, filter === 'active' ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {t('সক্রিয়', 'Active')} {fmt.digits(tenants.length)}
          </button>
          <button
            type="button"
            aria-pressed={filter === 'vacant'}
            onClick={() => setFilter('vacant')}
            className={cn(CHIP_BASE, filter === 'vacant' ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {t('খালি', 'Vacant')} {fmt.digits(vacantRooms.length)}
          </button>
          <Link to="/tenants/archive" className={cn(CHIP_BASE, CHIP_IDLE)}>
            {t('প্রাক্তন', 'Previous')} {fmt.digits(data?.archivedCount ?? 0)}
          </Link>
        </div>

        <div className="mt-3">
          <Link
            to="/tenants/archive"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary transition-colors hover:text-primary-hover"
          >
            {t('আর্কাইভ দেখুন', 'View archive')}
            <ChevronRightIcon size={14} />
          </Link>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-card border border-danger bg-danger-tint px-4 py-3 text-sm text-danger">
          {t('রেন্টি তালিকা লোড করা যায়নি।', 'Could not load the tenant list.')}
        </p>
      ) : loading && !data ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-4" aria-hidden="true">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : tenants.length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={<UsersIcon size={28} />}
          title={t('এখনও কোনো রেন্টি নেই', 'No tenants yet')}
          caption={t(
            'প্রথম রেন্টি যোগ করে রুমের বিল ও কালেকশন শুরু করুন।',
            'Add the first tenant to start billing rooms and tracking collections.',
          )}
          action={
            <Link
              to="/tenants/add"
              className={buttonClass({ variant: 'primary', className: 'mt-5' })}
            >
              <PlusIcon size={18} />
              {t('প্রথম রেন্টি যোগ করুন', 'Add the first tenant')}
            </Link>
          }
        />
      ) : (
        <section className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-4" aria-label={t('রেন্টি তালিকা', 'Tenant list')}>
          {showTenants
            ? visibleTenants.map((tenant) => (
                <TenantCard
                  key={tenant.id}
                  tenant={tenant}
                  room={roomMap.get(tenant.roomId ?? '')}
                  bill={billByTenant.get(tenant.id)}
                />
              ))
            : null}
          {showVacant ? visibleVacant.map((room) => <VacantCard key={room.id} room={room} />) : null}
          {visibleTenants.length === 0 && visibleVacant.length === 0 ? (
            <p className="text-sm text-ink-muted lg:col-span-2">{t('কিছু পাওয়া যায়নি।', 'Nothing found.')}</p>
          ) : null}
        </section>
      )}
    </>
  );
}
