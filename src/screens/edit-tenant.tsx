import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import { CheckIcon, ChevronDownIcon, HomeIcon, LockIcon, UserIcon } from '../components/Icons';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { useAsync } from '../lib/useAsync';
import type { MonthKey, Property, Room, Tenant } from '../lib/types';

interface EditTenantData {
  tenant: Tenant;
  room: Room | null;
  property: Property;
  activeMonth: MonthKey;
}

export default function EditTenant() {
  const repository = useRepository();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { t, fmt } = useI18n();

  const { data, loading, error } = useAsync<EditTenantData | null>(async () => {
    if (!id) return null;
    const tenant = await repository.getTenant(id);
    if (!tenant) return null;
    const [rooms, property, activeMonth] = await Promise.all([
      repository.listRooms(),
      repository.getProperty(),
      repository.getActiveMonth(),
    ]);
    const room = rooms.find((candidate) => candidate.id === tenant.roomId) ?? null;
    return { tenant, room, property, activeMonth };
  }, [repository, id]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (data && !hydrated) {
      setName(data.tenant.name);
      setPhone(data.tenant.phone);
      setHydrated(true);
    }
  }, [data, hydrated]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!id) return;
    setFormError(null);

    const nextErrors: typeof errors = {};
    const digits = asciiDigits(phone).replace(/\D/g, '');
    if (!name.trim()) nextErrors.name = t('নাম লিখুন', 'Enter the name');
    if (digits.length !== 11)
      nextErrors.phone = t('সঠিক ১১ সংখ্যার নম্বর দিন', 'Enter a valid 11-digit number');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await repository.updateTenant(id, { name: name.trim(), phone: digits });
      navigate(`/tenants/${id}`);
    } catch {
      setFormError(t('পরিবর্তন সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save the changes. Try again.'));
      setSaving(false);
    }
  };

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
        <PageHeader title={t('রেন্টি এডিট', 'Edit tenant')} backTo="/tenants" />
        <p className="mt-4 rounded-card border border-border bg-surface-raised px-4 py-6 text-center text-sm text-ink-muted">
          {t('রেন্টি খুঁজে পাওয়া যায়নি।', 'Tenant not found.')}
        </p>
      </div>
    );
  }

  const { tenant, room, property, activeMonth } = data;

  return (
    <div className="w-full">
      <PageHeader
        title={t('রেন্টি এডিট', 'Edit tenant')}
        subtitle={`${tenant.name} · ${t('রুম', 'Room')} ${fmt.digits(room?.number ?? '—')}`}
        backTo={`/tenants/${tenant.id}`}
        action={
          <span className="ml-auto shrink-0 rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink-faint">
            {fmt.month(activeMonth)}
          </span>
        }
      />

      <form className="mt-4" noValidate onSubmit={handleSubmit}>
        <section className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('ব্যক্তিগত তথ্য', 'Personal details')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <UserIcon className="shrink-0 text-[#2A468E]" />
            <h2 className="font-display text-base font-semibold text-ink">{t('ব্যক্তিগত তথ্য', 'Personal details')}</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            <Input
              label={t('নাম *', 'Name *')}
              placeholder={t('পূর্ণ নাম লিখুন', 'Enter the full name')}
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={errors.name}
            />
            <Input
              label={t('মোবাইল *', 'Mobile *')}
              type="tel"
              inputMode="numeric"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(event) => setPhone(asciiDigits(event.target.value).replace(/\D/g, '').slice(0, 11))}
              error={errors.phone}
            />
          </div>
        </section>

        <section className="mt-3 rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]" aria-label={t('রুম', 'Room')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <HomeIcon className="shrink-0 text-[#2A468E]" />
            <h2 className="font-display text-base font-semibold text-ink">{t('রুম', 'Room')}</h2>
          </div>
          <div className="p-5">
            <label htmlFor="te-room" className="mb-1.5 block text-sm font-semibold text-ink">
              {t('রুম', 'Room')}
            </label>
            <div className="relative">
              <select
                id="te-room"
                value={room?.id ?? ''}
                disabled
                className="w-full min-h-[44px] cursor-not-allowed appearance-none rounded-[8px] border border-border bg-surface-soft px-3.5 py-2.5 pr-10 text-sm sm:text-base text-ink-muted"
              >
                <option value={room?.id ?? ''}>
                  {`${t('রুম', 'Room')} ${fmt.digits(room?.number ?? '—')} — ${tenant.name}`}
                </option>
              </select>
              <ChevronDownIcon size={18} className="pointer-events-none absolute inset-y-0 right-3.5 my-auto text-ink-faint" />
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
              <LockIcon size={14} />
              {t(
                'রুম বদলাতে প্রোফাইল থেকে “রুম বদল” ব্যবহার করুন',
                'To change the room, use “Room change” from the profile',
              )}
            </p>
          </div>
        </section>

        {formError ? (
          <p role="alert" className="mt-3 rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-[#C92A2A]">
            {formError}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Link
            to={`/tenants/${tenant.id}`}
            className="inline-flex w-full min-h-[44px] items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7] sm:flex-1"
          >
            {t('বাতিল', 'Cancel')}
          </Link>
          <Button type="submit" className="w-full sm:flex-1" disabled={saving} leadingIcon={<CheckIcon size={18} />}>
            {saving ? t('সেভ হচ্ছে…', 'Saving…') : t('সেভ করুন', 'Save')}
          </Button>
        </div>
      </form>
      <p className="mt-4 text-center text-xs text-ink-faint">{property.name}</p>
    </div>
  );
}
