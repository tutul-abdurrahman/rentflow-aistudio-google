import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import { SearchIcon, TrashIcon, WalletIcon } from '../components/Icons';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { cn } from '../lib/cn';
import { asciiDigits } from '../lib/format';
import { resolutionLabel, useI18n } from '../lib/i18n';
import { initials } from '../lib/view';
import { useAsync } from '../lib/useAsync';
import type { Tenant } from '../lib/types';

function matches(
  query: string,
  tenant: Tenant,
  digits: (value: string | number) => string,
): boolean {
  if (!query) return true;
  const bangla = query.toLowerCase();
  return (
    tenant.name.toLowerCase().includes(bangla) ||
    tenant.phone.includes(asciiDigits(query)) ||
    digits(tenant.phone).includes(bangla)
  );
}

const CHIP_BASE = 'inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-sm transition-colors cursor-pointer tabular-nums';
const CHIP_IDLE = 'border-border bg-surface-raised font-medium text-ink-muted hover:border-[#4B9CC2] hover:bg-[#EBF0FA]/50 hover:text-[#2A468E]';
const CHIP_ACTIVE = 'border-[#2A468E] bg-[#2A468E] font-semibold text-white shadow-[0_2px_8px_-2px_rgba(24,38,78,0.28)]';

export default function VacatedArchive() {
  const repository = useRepository();
  const { lang, t, fmt } = useI18n();
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<Tenant | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, loading, error, reload } = useAsync<Tenant[]>(
    () => repository.listTenants('archived'),
    [repository],
  );

  const archived = data ?? [];

  const years = useMemo(() => {
    const map = new Map<string, number>();
    for (const tenant of archived) {
      if (!tenant.moveOutDate) continue;
      const key = tenant.moveOutDate.slice(0, 4);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [archived]);

  const trimmed = query.trim();
  const visible = archived.filter((tenant) => matches(trimmed, tenant, fmt.digits));
  const filtered = year === 'all' ? visible : visible.filter((tenant) => tenant.moveOutDate?.slice(0, 4) === year);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setFormError(null);
    try {
      await repository.deleteArchivedTenant(pendingDelete.id);
      setPendingDelete(null);
      reload();
    } catch (caught) {
      setFormError(
        caught instanceof Error && caught.message === 'TENANT_HAS_HISTORY'
          ? t(
              'এই রেন্টির বিল বা লেজার আছে — হিস্ট্রি রেখে দিন।',
              'This tenant has bills or ledger entries — keep the history.',
            )
          : t('রেকর্ড মোছা যায়নি। আবার চেষ্টা করুন।', 'Could not delete the record. Try again.'),
      );
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="w-full">
      <PageHeader
        title={t('প্রাক্তন রেন্টি', 'Previous tenants')}
        subtitle={t('২ বছরের হিস্টরি এখানে থাকে', 'Two years of history are kept here')}
        backTo="/tenants"
      />

      <div className="mt-4">
        <div className="relative">
          <SearchIcon size={18} className="pointer-events-none absolute inset-y-0 left-4 my-auto text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('নাম বা মোবাইল খুঁজুন…', 'Search by name or mobile…')}
            aria-label={t('প্রাক্তন রেন্টি খুঁজুন', 'Search previous tenants')}
            className="w-full rounded-[8px] border border-border-strong bg-surface-raised py-3 pl-11 pr-4 text-sm sm:text-base text-ink shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors hover:border-[#4B9CC2] placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('বছর ফিল্টার', 'Year filter')}>
          <button
            type="button"
            aria-pressed={year === 'all'}
            onClick={() => setYear('all')}
            className={cn(CHIP_BASE, year === 'all' ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {t('সব', 'All')} {fmt.digits(archived.length)}
          </button>
          {years.map(([key, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={year === key}
              onClick={() => setYear(key)}
              className={cn(CHIP_BASE, year === key ? CHIP_ACTIVE : CHIP_IDLE)}
            >
              {fmt.digits(key)} {fmt.digits(count)}
            </button>
          ))}
        </div>
      </div>

      {formError ? (
        <p role="alert" className="mt-4 rounded-card border border-danger bg-danger-tint px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-card border border-danger bg-danger-tint px-4 py-3 text-sm text-danger">
          {t('আর্কাইভ লোড করা যায়নি।', 'Could not load the archive.')}
        </p>
      ) : loading && !data ? (
        <div className="mt-4 space-y-3" aria-hidden="true">
          <div className="skeleton h-20 rounded-card" />
          <div className="skeleton h-20 rounded-card" />
        </div>
      ) : archived.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-card border border-border bg-surface-raised px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-tint text-primary">
            <WalletIcon size={28} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink">
            {t('কোনো প্রাক্তন রেন্টি নেই', 'No previous tenants')}
          </h2>
          <p className="mt-1.5 max-w-60 text-sm text-ink-muted">
            {t(
              'মুভ আউট করলে রেন্টির ২ বছরের হিস্টরি এখানে থাকবে।',
              'When a tenant moves out, their 2 years of history stays here.',
            )}
          </p>
          <Link
            to="/tenants"
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active"
          >
            {t('রেন্টি তালিকা দেখুন', 'View tenant list')}
          </Link>
        </div>
      ) : (
        <section className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-4" aria-label={t('প্রাক্তন রেন্টি তালিকা', 'Previous tenant list')}>
          {filtered.map((tenant) => (
            <div
              key={tenant.id}
              className="relative rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)] transition-colors hover:border-[#4B9CC2]"
            >
              <Link
                to={`/tenants/${tenant.id}/history`}
                className="flex items-center gap-3 rounded-[12px] p-4 pr-14"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EBF0FA] text-sm font-bold text-[#2A468E]">
                  {initials(tenant.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{tenant.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {tenant.moveOutDate
                      ? `${t('মুভ আউট', 'Move-out')} ${fmt.date(tenant.moveOutDate)}`
                      : t('মুভ আউটের তারিখ নেই', 'No move-out date')}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-faint tabular-nums">{fmt.phone(tenant.phone)}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface-soft px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" aria-hidden="true" />
                  {tenant.moveOutResolution
                    ? resolutionLabel(lang, tenant.moveOutResolution)
                    : t('প্রাক্তন', 'Previous')}
                </span>
              </Link>
              <button
                type="button"
                aria-label={t(`${tenant.name} এর রেকর্ড মুছুন`, `Delete ${tenant.name}'s record`)}
                onClick={() => setPendingDelete(tenant)}
                className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#C92A2A] transition-colors hover:bg-[#FEF2F2]"
              >
                <TrashIcon size={18} />
              </button>
            </div>
          ))}
{filtered.length === 0 ? (
            <p className="text-sm text-ink-muted lg:col-span-2">{t('কিছু পাওয়া যায়নি।', 'Nothing found.')}</p>
          ) : null}
        </section>
      )}

      <Sheet
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        ariaLabel={t('রেকর্ড মুছুন নিশ্চিত করুন', 'Confirm deleting the record')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <TrashIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t(`${pendingDelete?.name}র রেকর্ড মুছবেন?`, `Delete ${pendingDelete?.name}'s record?`)}
            </h2>
            <p className="text-sm text-ink-muted">
              {t(
                '২ বছরের আর্কাইভ থেকে মুছে যাবে। ফেরত আনা যাবে না।',
                'It will be removed from the 2-year archive. It cannot be restored.',
              )}
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setPendingDelete(null)}>
            {t('বাতিল', 'Cancel')}
          </Button>
          <button
            type="button"
            disabled={deleting}
            onClick={confirmDelete}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <TrashIcon size={18} />
            {deleting ? t('মুছা হচ্ছে…', 'Deleting…') : t('মুছে ফেলুন', 'Delete')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
