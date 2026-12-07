import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
import { CalendarIcon, ChevronDownIcon, HomeIcon, InfoIcon, PlusIcon, UserIcon } from '../components/Icons';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { useAsync } from '../lib/useAsync';
import type { MonthKey, Property, Room } from '../lib/types';

interface AddTenantData {
  property: Property;
  vacantRooms: Room[];
  activeMonth: MonthKey;
}

/** The locale picker — `t(bn, en)` from `useI18n()`. */
type Translate = (bn: string, en: string) => string;

function ruleNote(rule: Property['midMonthRule'], t: Translate): string {
  return rule === 'day_wise'
    ? t(
        'মাসের মাঝপথে যোগ দিলে ভাড়া দিন-ভিত্তিক হিসাব হবে — বাড়ির সেটিং অনুযায়ী।',
        'If the tenant moves in mid-month, rent is calculated day-wise — as per the property setting.',
      )
    : t(
        'মাসের মাঝপথে যোগ দিলেও পুরো মাসের ভাড়া হবে — বাড়ির সেটিং অনুযায়ী।',
        'Even for a mid-month move-in, the full month’s rent is charged — as per the property setting.',
      );
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function AddTenant() {
  const repository = useRepository();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, fmt } = useI18n();
  const requestedRoomId = searchParams.get('roomId') ?? '';

  const { data, loading } = useAsync<AddTenantData>(async () => {
    const [property, rooms, activeMonth] = await Promise.all([
      repository.getProperty(),
      repository.listRooms(),
      repository.getActiveMonth(),
    ]);
    return { property, vacantRooms: rooms.filter((room) => room.status === 'vacant'), activeMonth };
  }, [repository]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [roomId, setRoomId] = useState('');
  const [moveInDate, setMoveInDate] = useState(todayIso());
  const [depositAmount, setDepositAmount] = useState('0');
  const [nidNumber, setNidNumber] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    room?: string;
    date?: string;
    deposit?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const vacantRooms = data?.vacantRooms ?? [];
  const noVacancy = !loading && data !== null && vacantRooms.length === 0;

  useEffect(() => {
    if (!roomId && requestedRoomId && vacantRooms.some((r) => r.id === requestedRoomId)) {
      setRoomId(requestedRoomId);
    }
  }, [roomId, requestedRoomId, vacantRooms]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: typeof errors = {};
    const digits = asciiDigits(phone).replace(/\D/g, '');
    const parsedDeposit = depositAmount.trim() === '' ? 0 : Number(asciiDigits(depositAmount));
    if (!name.trim()) nextErrors.name = t('নাম লিখুন', 'Enter the name');
    if (digits.length < 7 || digits.length > 15)
      nextErrors.phone = t('সঠিক ৭–১৫ সংখ্যার ফোন নম্বর দিন', 'Enter a valid 7–15 digit phone number');
    if (!roomId) nextErrors.room = t('রুম বেছে নিন', 'Choose a room');
    if (!moveInDate) nextErrors.date = t('তারিখ দিন', 'Enter a date');
    if (!Number.isFinite(parsedDeposit) || parsedDeposit < 0)
      nextErrors.deposit = t('সঠিক জমা পরিমাণ লিখুন', 'Enter a valid deposit amount');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const tenant = await repository.addTenant({
        name: name.trim(),
        phone: digits,
        roomId,
        moveInDate,
        depositAmount: Math.round(parsedDeposit),
        nidNumber: nidNumber.trim() || undefined,
        emergencyContact: emergencyContact.trim() || undefined,
      });
      navigate(`/tenants/${tenant.id}`);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setFormError(
        code === 'ROOM_OCCUPIED'
          ? t('এই রুমে আগেই একজন রেন্টি আছেন।', 'This room already has a tenant.')
          : t('রেন্টি যোগ করা যায়নি। আবার চেষ্টা করুন।', 'Could not add the tenant. Try again.'),
      );
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title={t('নতুন রেন্টি', 'New tenant')}
        subtitle={data?.property.name}
        backTo="/tenants"
        action={
          data ? (
            <span className="ml-auto shrink-0 rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink-faint">
              {fmt.month(data.activeMonth)}
            </span>
          ) : undefined
        }
      />

      <form className="mt-4" noValidate onSubmit={handleSubmit}>
        <section className="rounded-card border border-border bg-surface-raised" aria-label={t('ব্যক্তিগত তথ্য', 'Personal details')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <UserIcon className="shrink-0 text-primary" />
            <h2 className="text-base font-semibold text-ink">{t('ব্যক্তিগত তথ্য', 'Personal details')}</h2>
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
              onChange={(event) => setPhone(asciiDigits(event.target.value).replace(/\D/g, '').slice(0, 15))}
              error={errors.phone}
              helper={t('৭–১৫ সংখ্যার মোবাইল বা ফোন নম্বর', '7–15 digit mobile or phone number')}
            />
            <Input
              label={t('এনআইডি নম্বর (ঐচ্ছিক)', 'NID number (optional)')}
              placeholder={t('জাতীয় পরিচয়পত্র নম্বর', 'National ID number')}
              value={nidNumber}
              onChange={(event) => setNidNumber(event.target.value)}
            />
            <Input
              label={t('জরুরি যোগাযোগ (ঐচ্ছিক)', 'Emergency contact (optional)')}
              placeholder={t('নাম বা ফোন নম্বর', 'Contact name or phone')}
              value={emergencyContact}
              onChange={(event) => setEmergencyContact(event.target.value)}
            />
          </div>
        </section>

        <section className="mt-3 rounded-card border border-border bg-surface-raised" aria-label={t('রুম ও তারিখ', 'Room and date')}>
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <HomeIcon className="shrink-0 text-primary" />
            <h2 className="text-base font-semibold text-ink">{t('রুম ও তারিখ', 'Room and date')}</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            <div>
              <label htmlFor="tn-room" className="mb-1.5 block text-sm font-medium text-ink">
                {t('রুম', 'Room')} <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <select
                  id="tn-room"
                  value={roomId}
                  disabled={noVacancy}
                  onChange={(event) => setRoomId(event.target.value)}
                  className="w-full appearance-none rounded-input border border-border bg-surface-raised px-4 py-3 pr-10 text-md text-ink transition-colors focus:border-border-focus disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-faint"
                >
                  <option value="">{t('রুম বেছে নিন', 'Choose a room')}</option>
                  {vacantRooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {`${t('রুম', 'Room')} ${fmt.digits(room.number)} — ${t('খালি', 'Vacant')}`}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon size={18} className="pointer-events-none absolute inset-y-0 right-4 my-auto text-ink-faint" />
              </div>
              {errors.room ? (
                <p className="mt-1.5 text-xs text-danger">{errors.room}</p>
              ) : (
                <p className="mt-1.5 text-xs text-ink-faint">
                  {noVacancy
                    ? t('এখন কোনো খালি রুম নেই।', 'No vacant room right now.')
                    : t('শুধু খালি রুম বেছে নেওয়া যায়', 'Only vacant rooms can be chosen')}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="tn-move-in" className="mb-1.5 block text-sm font-medium text-ink">
                {t('যোগদানের তারিখ', 'Move-in date')} <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <input
                  id="tn-move-in"
                  type="date"
                  value={moveInDate}
                  onChange={(event) => setMoveInDate(event.target.value)}
                  className="w-full rounded-input border border-border bg-surface-raised px-4 py-3 text-md text-ink transition-colors focus:border-border-focus"
                />
                <CalendarIcon size={18} className="pointer-events-none absolute inset-y-0 right-4 my-auto text-ink-faint" />
              </div>
              {errors.date ? <p className="mt-1.5 text-xs text-danger">{errors.date}</p> : null}
            </div>

            <div className="md:col-span-2">
              <Input
                label={t('জমা / নিরাপত্তা আমানত', 'Security deposit')}
                prefix={t('৳', '৳')}
                type="text"
                inputMode="numeric"
                value={depositAmount}
                onChange={(event) => setDepositAmount(asciiDigits(event.target.value).replace(/[^\d]/g, ''))}
                error={errors.deposit}
                helper={t('আগে থেকে কোনো অগ্রিম বা জামানত না থাকলে ০ রাখুন', 'Leave 0 if no security deposit is held')}
              />
            </div>
          </div>
        </section>

        {data ? (
          <div className="mt-3 flex items-start gap-3 rounded-card bg-surface-sunken p-4">
            <InfoIcon className="mt-0.5 shrink-0 text-info" />
            <p className="text-sm leading-relaxed text-ink-muted">{ruleNote(data.property.midMonthRule, t)}</p>
          </div>
        ) : null}

        {formError ? (
          <p role="alert" className="mt-3 rounded-card border border-danger bg-danger-tint px-4 py-3 text-sm text-danger">
            {formError}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <Link
            to="/tenants"
            className="inline-flex w-full items-center justify-center rounded-button border border-secondary bg-transparent px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active sm:flex-1"
          >
            {t('বাতিল', 'Cancel')}
          </Link>
          <Button
            type="submit"
            className="w-full sm:flex-1"
            disabled={saving || noVacancy}
            leadingIcon={<PlusIcon size={18} />}
          >
            {saving ? t('সেভ হচ্ছে…', 'Saving…') : t('রেন্টি যোগ করুন', 'Add tenant')}
          </Button>
        </div>
      </form>
    </div>
  );
}
