import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import { CheckCircleIcon, LogOutIcon, UserIcon, WalletIcon } from '../components/Icons';
import PageHeader from '../components/PageHeader';
import RadioCard from '../components/RadioCard';
import Sheet from '../components/Sheet';
import StatusChip from '../components/StatusChip';
import { resolutionDescription, resolutionLabel, useI18n } from '../lib/i18n';
import { initials } from '../lib/view';
import { useAsync } from '../lib/useAsync';
import type { MonthKey, Property, Room, Tenant } from '../lib/types';
import type { MoveOutInput } from '../lib/repository/types';

interface MoveOutData {
  tenant: Tenant;
  room: Room | null;
  property: Property;
  activeMonth: MonthKey;
  totalDue: number;
  openBillsCount: number;
}

const RESOLUTIONS: MoveOutInput['resolution'][] = ['refund', 'hold', 'adjust'];

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function MoveOut() {
  const repository = useRepository();
  const { id } = useParams<{ id: string }>();
  const { lang, t, fmt } = useI18n();

  const { data, loading, error } = useAsync<MoveOutData | null>(async () => {
    if (!id) return null;
    const tenant = await repository.getTenant(id);
    if (!tenant) return null;
    const [rooms, property, activeMonth, dueSummary] = await Promise.all([
      repository.listRooms(),
      repository.getProperty(),
      repository.getActiveMonth(),
      repository.getTenantTotalDue(tenant.id),
    ]);
    const room = rooms.find((candidate) => candidate.id === tenant.roomId) ?? null;
    return {
      tenant,
      room,
      property,
      activeMonth,
      totalDue: dueSummary.totalDue,
      openBillsCount: dueSummary.openBills.length,
    };
  }, [repository, id]);

  const [resolution, setResolution] = useState<MoveOutInput['resolution']>('refund');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!loading && (error || !data)) {
    return (
      <div className="w-full">
        <PageHeader title={t('মুভ আউট', 'Move-out')} backTo="/tenants" />
        <p className="mt-4 rounded-card border border-border bg-surface-raised px-4 py-6 text-center text-sm text-ink-muted">
          {t('রেন্টি খুঁজে পাওয়া যায়নি।', 'Tenant not found.')}
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="w-full">
        <div className="mt-6 h-48 animate-pulse rounded-card bg-surface-soft" aria-hidden="true" />
      </div>
    );
  }

  const { tenant, room, property, activeMonth, totalDue, openBillsCount } = data;
  const outstanding = totalDue;
  const deposit = tenant.depositAmount ?? 0;
  const netBalance = deposit - outstanding;

  const applyMoveOut = async () => {
    setApplying(true);
    setFormError(null);
    try {
      await repository.moveOut(tenant.id, {
        date,
        resolution,
        note: note.trim() ? note.trim() : undefined,
      });
      setSheetOpen(false);
      setSuccess(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSheetOpen(false);
      setFormError(
        t('মুভ আউট সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।', 'Could not complete the move-out. Try again.'),
      );
    } finally {
      setApplying(false);
    }
  };

  if (success) {
    return (
      <div className="w-full">
        <PageHeader title={t('মুভ আউট', 'Move-out')} subtitle={property.name} backTo={`/tenants/${tenant.id}`} />
        <div className="mt-4 flex flex-col items-center rounded-card border border-border bg-surface-raised px-6 py-12 text-center">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-tint text-primary">
            <CheckCircleIcon size={44} strokeWidth={2.2} />
          </span>
          <h2 className="mt-5 text-xl font-bold text-ink">{t('মুভ আউট সম্পন্ন!', 'Move-out complete!')}</h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            {t('প্রাক্তন রেন্টি আর্কাইভে সেভ হয়েছে', 'The previous tenant is saved in the archive')}
          </p>
          <div className="mt-7 w-full space-y-2.5">
            <Link
              to="/tenants/archive"
              className="inline-flex w-full items-center justify-center gap-2 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active"
            >
              <WalletIcon size={18} />
              {t('আর্কাইভ দেখুন', 'View archive')}
            </Link>
            <Link
              to="/tenants"
              className="inline-flex w-full items-center justify-center gap-2 rounded-button border border-secondary bg-surface-raised px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
            >
              {t('রেন্টি তালিকা', 'Tenant list')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <PageHeader
        title={t('মুভ আউট', 'Move-out')}
        subtitle={property.name}
        backTo={`/tenants/${tenant.id}`}
        action={
          <span className="ml-auto shrink-0 rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink-faint">
            {fmt.month(activeMonth)}
          </span>
        }
      />

      <section className="mt-4 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('রেন্টি', 'Tenant')}>
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <UserIcon className="shrink-0 text-[#2A468E]" />
          <h2 className="font-display text-base font-semibold text-ink">{t('রেন্টি', 'Tenant')}</h2>
        </div>
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EBF0FA] text-sm font-bold text-[#2A468E]">
            {initials(tenant.name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-ink">{tenant.name}</p>
              <StatusChip variant="paid" label={t('সক্রিয়', 'Active')} />
            </div>
            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
              {`${t('রুম', 'Room')} ${fmt.digits(room?.number ?? '—')} · ${t('মাসিক ভাড়া', 'Monthly rent')} ${fmt.taka(room?.rent ?? 0)}`}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('চূড়ান্ত হিসাব', 'Final calculation')}>
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <WalletIcon className="shrink-0 text-[#2A468E]" />
          <h2 className="font-display text-base font-semibold text-ink">{t('চূড়ান্ত হিসাব', 'Final calculation')}</h2>
        </div>
        <div className="divide-y divide-border">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <span className="shrink-0 text-sm text-ink-muted">
              {t('মোট বকেয়া', 'Total due')}
              {openBillsCount > 0 ? (
                <span className="ml-1.5 text-xs text-ink-faint tabular-nums">
                  {t(`(${fmt.digits(openBillsCount)}টি খোলা বিল)`, `(${fmt.digits(openBillsCount)} open ${openBillsCount === 1 ? 'bill' : 'bills'})`)}
                </span>
              ) : null}
            </span>
            <span className={outstanding > 0 ? 'text-sm font-semibold text-[#C92A2A] tabular-nums' : 'text-sm font-semibold text-[#047857] tabular-nums'}>
              {fmt.taka(outstanding)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <span className="shrink-0 text-sm text-ink-muted">{t('জমা / নিরাপত্তা আমানত', 'Security deposit')}</span>
            <span className="text-sm font-semibold text-ink tabular-nums">{fmt.taka(deposit)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 bg-[#EBF0FA]/50 px-5 py-3.5">
            <span className="shrink-0 text-sm font-semibold text-ink">
              {netBalance >= 0
                ? t('ফেরতযোগ্য নিট টাকা', 'Net refundable')
                : t('পাওনা নিট টাকা', 'Net payable')}
            </span>
            <span className={netBalance >= 0 ? 'text-sm font-bold text-[#047857] tabular-nums' : 'text-sm font-bold text-[#C92A2A] tabular-nums'}>
              {fmt.taka(Math.abs(netBalance))}
            </span>
          </div>
        </div>
      </section>

      <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('জামানত কী করবেন', 'What to do with the deposit')}>
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <CheckCircleIcon className="shrink-0 text-[#2A468E]" />
          <h2 className="font-display text-base font-semibold text-ink">{t('জামানত কী করবেন', 'What to do with the deposit')}</h2>
        </div>
        <div className="space-y-2 p-4" role="radiogroup" aria-label={t('জামানতের ব্যবস্থা', 'Deposit arrangement')}>
          {RESOLUTIONS.map((option) => (
            <RadioCard
              key={option}
              name="move-out-resolution"
              value={option}
              checked={resolution === option}
              onChange={(value) => setResolution(value as MoveOutInput['resolution'])}
              title={resolutionLabel(lang, option)}
              description={resolutionDescription(lang, option)}
            />
          ))}
        </div>
      </section>

      <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('মুভ আউটের তথ্য', 'Move-out details')}>
        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
          <div>
            <label htmlFor="mo-date" className="mb-1.5 block text-sm font-semibold text-ink">
              {t('মুভ আউটের তারিখ', 'Move-out date')} <span className="text-[#C92A2A]">*</span>
            </label>
            <input
              id="mo-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-full min-h-[44px] rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm sm:text-base text-ink tabular-nums transition-colors hover:border-[#4B9CC2] focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="mo-note" className="mb-1.5 block text-sm font-semibold text-ink">
              {t('নোট (ইচ্ছা হলে)', 'Note (optional)')}
            </label>
            <textarea
              id="mo-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('যেকোনো নোট লিখুন…', 'Write any note…')}
              className="w-full resize-none rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm sm:text-base text-ink transition-colors hover:border-[#4B9CC2] placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
            />
          </div>
        </div>
      </section>

      <div
        className="mt-3 rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-sm text-[#C92A2A]"
        role="alert"
      >
        <p className="font-semibold">
          {t('মুভ-আউটের স্থায়ী প্রভাব', 'Permanent move-out consequences')}
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#991B1B]">
          <li>
            {t(
              `রুম ${fmt.digits(room?.number ?? '—')} সাথে সাথে খালি হিসেবে চিহ্নিত হবে।`,
              `Room ${fmt.digits(room?.number ?? '—')} immediately becomes vacant.`,
            )}
          </li>
          <li>
            {t(
              `${tenant.name} ২ বছরের প্রাক্তন আর্কাইভে স্থানান্তরিত হবেন; পুরনো বিল অপরিবর্তিত থাকবে।`,
              `${tenant.name} moves to the 2-year previous tenants archive; past bills remain intact.`,
            )}
          </li>
        </ul>
      </div>

      {formError ? (
        <p role="alert" className="mt-3 rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#C92A2A]">
          {formError}
        </p>
      ) : null}

      <div className="mt-5 pb-2">
        <Button
          variant="danger"
          fullWidth
          disabled={!date}
          onClick={() => setSheetOpen(true)}
          leadingIcon={<LogOutIcon size={18} />}
        >
          {t('মুভ আউট সম্পন্ন করুন', 'Complete move-out')}
        </Button>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        ariaLabel={t('মুভ আউট নিশ্চিত করুন', 'Confirm move-out')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <LogOutIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('মুভ আউট নিশ্চিত করুন', 'Confirm move-out')}
            </h2>
            <p className="text-sm text-ink-muted">
              {t(
                `${tenant.name} প্রাক্তন রেন্টি হবেন — হিস্টরি ২ বছর থেকে যাবে`,
                `${tenant.name} becomes the previous tenant — the history is kept for 2 years`,
              )}
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setSheetOpen(false)}>
            {t('বাতিল', 'Cancel')}
          </Button>
          <button
            type="button"
            disabled={applying}
            onClick={applyMoveOut}
            className="inline-flex flex-1 min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
          >
            <CheckCircleIcon size={18} />
            {applying ? t('সম্পন্ন হচ্ছে…', 'Completing…') : t('সম্পন্ন করুন', 'Complete')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
