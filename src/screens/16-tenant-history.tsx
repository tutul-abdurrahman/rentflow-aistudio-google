import { Link, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { FileTextIcon, ShuffleIcon } from '../components/Icons';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';
import { useI18n } from '../lib/i18n';
import { initials } from '../lib/view';
import { useAsync } from '../lib/useAsync';
import type { HistoryEvent, MonthKey, Property, Room, Tenant } from '../lib/types';

interface HistoryData {
  tenant: Tenant;
  room: Room | null;
  property: Property;
  activeMonth: MonthKey;
  events: HistoryEvent[];
}

const LEASE_LABELS = new Set(['রুম যোগদান', 'রুম বদল', 'মুভ-আউট']);

/**
 * History-event labels are STORED in Bangla by the repository (they are
 * persisted data, so the stored value is never rewritten). This local lookup
 * maps a stored label to its English text at render time only — the Bangla
 * source string stays the key so nothing else breaks.
 */
const EVENT_LABELS: Record<string, string> = {
  'রুম যোগদান': 'Move-in',
  'মাসিক বিল': 'Monthly bill',
  'পেমেন্ট': 'Payment',
  'রুম বদল': 'Room change',
  'মুভ-আউট': 'Move-out',
};

/** The stored event label, rendered in the active language. */
function eventLabel(stored: string, t: (bn: string, en: string) => string): string {
  const english = EVENT_LABELS[stored];
  return english ? t(stored, english) : stored;
}

/**
 * Events whose `detail` the repository composes itself (room number, paper
 * reference). The other events carry owner-typed text — the payment method
 * and the move-out note — and are never rewritten.
 */
const REPOSITORY_DETAIL_LABELS = new Set(['রুম যোগদান', 'মাসিক বিল', 'রুম বদল']);

/**
 * The repository builds some history details in Bangla too — it embeds the
 * word 'রুম' next to a room number or a paper reference. The stored value is
 * never rewritten; only that one label word is mapped for display, and only
 * for the events whose detail the repository composes itself.
 */
function eventDetail(
  stored: string,
  label: string,
  t: (bn: string, en: string) => string,
): string {
  if (!REPOSITORY_DETAIL_LABELS.has(label)) return stored;
  return stored
    .replace(/রুম/g, t('রুম', 'Room'))
    .replace('ভাড়াটে যোগ হয়েছে', t('ভাড়াটে যোগ হয়েছে', 'Added without a room'));
}

export default function TenantHistory() {
  const repository = useRepository();
  const { id } = useParams<{ id: string }>();
  const { t, fmt } = useI18n();

  const { data, loading, error } = useAsync<HistoryData | null>(async () => {
    if (!id) return null;
    const tenant = await repository.getTenant(id);
    if (!tenant) return null;
    const [rooms, property, activeMonth, events] = await Promise.all([
      repository.listRooms(),
      repository.getProperty(),
      repository.getActiveMonth(),
      repository.getTenantHistory(tenant.id),
    ]);
    const room = rooms.find((candidate) => candidate.id === tenant.roomId) ?? null;
    return { tenant, room, property, activeMonth, events };
  }, [repository, id]);

  if (loading && !data) {
    return (
      <div className="w-full">
        <div className="mt-6 h-40 animate-pulse rounded-card bg-surface-soft" aria-hidden="true" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full">
        <PageHeader title={t('রেন্টি লেজার', 'Tenant ledger')} backTo="/tenants" />
        <p className="mt-4 rounded-card border border-border bg-surface-raised px-4 py-6 text-center text-sm text-ink-muted">
          {t('রেন্টি খুঁজে পাওয়া যায়নি।', 'Tenant not found.')}
        </p>
      </div>
    );
  }

  const { tenant, room, property, activeMonth, events } = data;
  const isActive = tenant.status === 'active';
  const leaseEvents = events
    .filter((event) => LEASE_LABELS.has(event.label))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const moneyEvents = events.filter((event) => !LEASE_LABELS.has(event.label));

  const currentRoomLabel = fmt.digits(room?.number ?? '—');

  return (
    <div className="w-full">
      <PageHeader
        title={t('রেন্টি লেজার', 'Tenant ledger')}
        subtitle={t('বিল ও পেমেন্ট — রুম অনুযায়ী', 'Bills and payments — by room')}
        backTo={`/tenants/${tenant.id}`}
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
              {`${t('রুম', 'Room')} ${currentRoomLabel}`}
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
          <span className="text-sm text-ink-muted">{t('লিজ শুরু', 'Lease started')}</span>
          <span className="text-sm font-semibold text-ink tabular-nums">{fmt.date(tenant.moveInDate)}</span>
        </div>
      </section>

      <div className="mt-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        <div className="space-y-3">
          <section className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('লিজ ও রুম বদল', 'Lease and room changes')}>
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <ShuffleIcon className="shrink-0 text-[#2A468E]" />
              <h2 className="font-display text-base font-semibold text-ink">
                {t('লিজ ও রুম বদল', 'Lease and room changes')}
              </h2>
            </div>
            <ol className="relative px-5 py-4 before:absolute before:bottom-5 before:left-[27px] before:top-5 before:w-px before:bg-border">
              {leaseEvents.map((event) => (
                <li key={event.id} className="relative pb-5 pl-6">
                  <span className="absolute left-0 top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#2A468E] bg-surface-raised">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2A468E]" />
                  </span>
                  <p className="text-sm font-semibold text-ink">{eventLabel(event.label, t)}</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {fmt.date(event.date)}
                    {event.detail ? ` · ${fmt.digits(eventDetail(event.detail, event.label, t))}` : ''}
                  </p>
                </li>
              ))}
              <li className="relative pl-6">
                <span className="absolute left-0 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#2A468E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                </span>
                <p className="text-sm font-semibold text-ink">{t('বর্তমান', 'Current')}</p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {isActive
                    ? `${t('রুম', 'Room')} ${currentRoomLabel} · ${fmt.month(activeMonth)}`
                    : `${t('প্রাক্তন', 'Previous')} · ${t('রুম', 'Room')} ${currentRoomLabel}`}
                </p>
              </li>
            </ol>
          </section>
        </div>

        <section className="mt-4 lg:mt-0" aria-label={t('বিল ও পেমেন্ট', 'Bills and payments')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('বিল ও পেমেন্ট', 'Bills and payments')}</h2>
          {moneyEvents.length === 0 ? (
            <p className="mt-2 rounded-[12px] border border-border bg-surface-raised px-5 py-6 text-center text-sm text-ink-muted">
              {t('এখনও কোনো বিল বা পেমেন্ট নেই।', 'No bills or payments yet.')}
            </p>
          ) : (
            <div className="mt-2 space-y-2.5">
              {moneyEvents.map((event) => {
                const isPayment = event.label === 'পেমেন্ট';
                return (
                  <div
                    key={event.id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <FileTextIcon size={16} className="shrink-0 text-[#2A468E]" />
                        {eventLabel(event.label, t)}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                        {fmt.date(event.date)}
                        {event.detail ? ` · ${fmt.digits(eventDetail(event.detail, event.label, t))}` : ''}
                      </p>
                    </div>
                    {typeof event.amount === 'number' ? (
                      <span className={isPayment ? 'shrink-0 text-sm font-bold text-[#047857] tabular-nums' : 'shrink-0 text-sm font-bold text-ink tabular-nums'}>
                        {isPayment ? '+' : ''}{fmt.taka(event.amount)}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <p className="mt-6 text-center text-xs text-ink-faint">{property.name}</p>
      <p className="mt-1 text-center text-xs text-ink-faint">
        <Link to={`/tenants/${tenant.id}`} className="font-semibold text-[#2A468E] hover:text-[#1E3570]">
          {t('প্রোফাইলে ফিরে যান', 'Back to the profile')}
        </Link>
      </p>
    </div>
  );
}
