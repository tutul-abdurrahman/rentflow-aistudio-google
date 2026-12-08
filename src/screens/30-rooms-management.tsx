import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRepository } from '../app/repository';
import EmptyState from '../components/EmptyState';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import Input from '../components/Input';
import Sheet from '../components/Sheet';
import { TrashIcon } from '../components/Icons';
import { asciiDigits } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { Property, PropertyPlanName, Room, Tenant } from '../lib/types';

/**
 * Screen 30 — রুম ব্যবস্থাপনা (design-output/screens/30-rooms-management.html).
 *
 * listRooms / addRoom / updateRoom / deleteRoom. Room vacancy is NOT a bare
 * toggle: status follows the tenant flow (add tenant → occupied, move-out → vacant).
 */

const GRID = 'mt-4 grid grid-cols-2 gap-3 md:mt-6 md:grid-cols-3 md:gap-4 xl:grid-cols-4';

const CHIP_OCCUPIED =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857]';
const CHIP_VACANT =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface-soft px-2.5 py-0.5 text-xs font-medium text-ink-muted';

const EDIT_BUTTON =
  'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#2A468E] transition-colors hover:bg-[#EBF0FA]';

function planLabel(planName: PropertyPlanName | undefined, t: (bn: string, en: string) => string): string {
  switch (planName) {
    case 'free':
      return t('ফ্রি প্ল্যান', 'Free Plan');
    case 'building':
      return t('বিল্ডিং প্ল্যান', 'Building Plan');
    case 'starter':
      return t('স্টার্টার প্ল্যান', 'Starter Plan');
    case 'pro':
      return t('প্রো প্ল্যান', 'Pro Plan');
    case 'enterprise':
      return t('এন্টারপ্রাইজ প্ল্যান', 'Enterprise Plan');
    default:
      return t('রুম প্ল্যান', 'Room Plan');
  }
}

function compareRooms(a: Room, b: Room): number {
  return asciiDigits(a.number).localeCompare(asciiDigits(b.number), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

type SheetMode = { mode: 'add' } | { mode: 'edit'; room: Room };

function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 3a2.83 2.83 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
    </svg>
  );
}

function RoomIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 21h16" />
      <path d="M6 21V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16" />
      <circle cx="14" cy="13" r="1.3" />
    </svg>
  );
}

export default function RoomsManagement() {
  const repo = useRepository();
  const { lang, t, fmt } = useI18n();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [sheet, setSheet] = useState<SheetMode | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [roomNumber, setRoomNumber] = useState('');
  const [rent, setRent] = useState('');
  const [numberError, setNumberError] = useState<string | undefined>();
  const [rentError, setRentError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  /** the quiet inline line under the header: did the last save work? */
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>();

  const load = async () => {
    const [prop, roomRows, activeTenants] = await Promise.all([
      repo.getProperty(),
      repo.listRooms(),
      repo.listTenants('active'),
    ]);
    setProperty(prop);
    setRooms(roomRows.slice().sort(compareRooms));
    setTenants(activeTenants);
    setLoading(false);
  };

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const [prop, roomRows, activeTenants] = await Promise.all([
        repo.getProperty(),
        repo.listRooms(),
        repo.listTenants('active'),
      ]);
      if (!alive) return;
      setProperty(prop);
      setRooms(roomRows.slice().sort(compareRooms));
      setTenants(activeTenants);
      setLoading(false);
    })().catch(() => {
      if (!alive) return;
      setLoadError(true);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [repo, reloadKey]);

  const openAdd = () => {
    setRoomNumber('');
    setRent('');
    setNumberError(undefined);
    setRentError(undefined);
    setSaveError(undefined);
    setSaved(false);
    setSheet({ mode: 'add' });
  };

  const openEdit = (room: Room) => {
    setRoomNumber(room.number);
    setRent(String(room.rent));
    setNumberError(undefined);
    setRentError(undefined);
    setSaveError(undefined);
    setSaved(false);
    setSheet({ mode: 'edit', room });
  };

  const save = async () => {
    const number = asciiDigits(roomNumber.trim());
    const rentText = rent.trim();
    const parsedRent = Number(rentText);
    let invalid = false;

    if (!number) {
      setNumberError(t('রুম নম্বর লিখুন।', 'Enter a room number.'));
      invalid = true;
    } else {
      setNumberError(undefined);
    }
    // Rent 0 is legitimate (vacant / owner-occupied rooms) — reject only an
    // empty field, NaN, or a negative amount.
    if (rentText === '' || !Number.isFinite(parsedRent) || parsedRent < 0) {
      setRentError(t('০ বা বেশি ভাড়া লিখুন।', 'Enter a rent of 0 or more.'));
      invalid = true;
    } else {
      setRentError(undefined);
    }
    if (invalid || !sheet) return;

    setSaving(true);
    setSaved(false);
    setSaveError(undefined);
    try {
      if (sheet.mode === 'add') {
        await repo.addRoom({ number, rent: parsedRent });
      } else {
        await repo.updateRoom(sheet.room.id, { number, rent: parsedRent });
      }
      setSheet(null);
      setSaved(true);
      await load();
    } catch (error) {
      // 'ROOM_EXISTS' is the repository's error CODE — never shown as text.
      const code = error instanceof Error ? error.message : '';
      if (code === 'ROOM_EXISTS') {
        setNumberError(t('এই রুম নম্বর আগে থেকেই আছে।', 'This room number already exists.'));
      } else if (code === 'ROOM_LIMIT_REACHED') {
        setSaveError(
          t(
            'রুমের সর্বোচ্চ সীমা পূর্ণ হয়েছে। প্ল্যান আপগ্রেড করতে সাপোর্টে যোগাযোগ করুন।',
            'Room limit reached for your plan. Contact support to upgrade.',
          ),
        );
      } else {
        setSaveError(
          t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteRoom = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await repo.deleteRoom(deleteTarget.id);
      setDeleteTarget(null);
      setSaved(true);
      await load();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ROOM_HAS_HISTORY') {
        setDeleteError(
          t(
            'এই রুমে বিল বা সমন্বয়ের ইতিহাস আছে — মুছে ফেলা যাবে না।',
            'This room has bill or adjustment history and cannot be deleted.',
          ),
        );
      } else if (code === 'ROOM_OCCUPIED') {
        setDeleteError(
          t(
            'রুমে সক্রিয় ভাড়াটে আছেন — আগে মুভ-আউট সম্পন্ন করুন।',
            'This room has an active tenant — complete move-out first.',
          ),
        );
      } else {
        setDeleteError(
          t('রুম মুছে ফেলা যায়নি। আবার চেষ্টা করুন।', 'Could not delete room. Please try again.'),
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const roomLimit = property?.roomLimit ?? 5;
  const atLimit = rooms.length >= roomLimit;
  const capacityPct = roomLimit > 0 ? Math.min(100, Math.round((rooms.length / roomLimit) * 100)) : 0;

  const tenantNameFor = (roomId: string): string | undefined =>
    tenants.find((tenant) => tenant.roomId === roomId)?.name;

  const firstNumber = rooms[0]?.number;
  const lastNumber = rooms[rooms.length - 1]?.number;

  /** '৩টি রুম' — the Bangla word hugs the digits, English gets a space. */
  const roomCountText = (count: number): string => {
    const digits = fmt.digits(String(count));
    return lang === 'en'
      ? `${digits} ${t('রুম', 'rooms')}`
      : `${digits}${t('টি রুম', 'rooms')}`;
  };

  const subtitle =
    rooms.length > 0
      ? `${roomCountText(rooms.length)} · ${fmt.digits(firstNumber ?? '')}–${fmt.digits(lastNumber ?? '')}`
      : t('কোনো রুম যোগ করা হয়নি', 'No rooms added yet');

  return (
    <>
      <header className="pt-5 lg:flex lg:items-center lg:justify-between lg:pt-8">
        <div className="flex items-center gap-2.5">
          <Link
            to="/more"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-all hover:border-[#4B9CC2] hover:bg-[#DFF0F7]"
            aria-label={t('পেছনে', 'Back')}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 6-6 6 6 6" />
            </svg>
          </Link>
          <div>
            <h1 className="font-display text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl">{t('রুম', 'Rooms')}</h1>
            <p className="text-sm text-ink-muted tabular-nums">{subtitle}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-0">
          <span className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#EDF7FC] px-3 py-1.5 text-xs font-semibold text-[#0B6992] tabular-nums">
            {`${fmt.digits(rooms.length)} / ${fmt.digits(roomLimit)} ${t('রুম', 'rooms')} · ${planLabel(property?.planName, t)}`}
          </span>
          <button
            type="button"
            onClick={openAdd}
            disabled={atLimit}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-4 py-2 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            {t('নতুন রুম', 'Add room')}
          </button>
        </div>
      </header>

      {property && !loading ? (
        <section
          className="mt-4 rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)]"
          aria-label={t('প্ল্যানের রুম ধারণক্ষমতা', 'Plan room capacity')}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink tabular-nums">
              {t(
                `${fmt.digits(roomLimit)}টির মধ্যে ${fmt.digits(rooms.length)}টি রুম ব্যবহৃত · ${planLabel(property.planName, t)}`,
                `${fmt.digits(rooms.length)} of ${fmt.digits(roomLimit)} rooms used · ${planLabel(property.planName, t)}`,
              )}
            </p>
            <span className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#EDF7FC] px-2.5 py-0.5 text-xs font-semibold text-[#0B6992] tabular-nums">
              {`${fmt.digits(capacityPct)}%`}
            </span>
          </div>
          <div
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-surface-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={capacityPct}
          >
            <div
              className="h-full rounded-full bg-[#2A468E] transition-all"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            {t(
              'নতুন ভাড়া শুধু ভবিষ্যতের চক্রে প্রযোজ্য — আগের সংরক্ষিত বিল অপরিবর্তিত থাকে।',
              'Rent edits apply to future cycles only — stored bills remain untouched.',
            )}
          </p>
        </section>
      ) : null}

      {atLimit ? (
        <p className="mt-3 rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs font-semibold text-[#B45309]">
          {t(
            `আপনার প্ল্যানের সর্বোচ্চ ${fmt.digits(roomLimit)}টি রুম পূর্ণ হয়েছে।`,
            `You have reached your plan limit of ${fmt.digits(roomLimit)} rooms.`,
          )}
        </p>
      ) : null}

      {saved ? (
        <p className="mt-3 text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p>
      ) : null}

      {loadError ? (
        <div className="mt-4">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      ) : loading ? (
        <div className={GRID} aria-hidden="true">
          <div className="skeleton h-32 rounded-[12px]" />
          <div className="skeleton h-32 rounded-[12px]" />
          <div className="skeleton h-32 rounded-[12px]" />
          <div className="skeleton h-32 rounded-[12px]" />
        </div>
      ) : rooms.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<RoomIcon />}
            title={t('এখনও কোনো রুম যোগ করা হয়নি', 'No rooms added yet')}
            caption={t(
              'প্রথমে রুম যোগ করুন, তারপর রেন্টি বসালেই বিল তৈরি শুরু হবে।',
              'Add a room first — set the rent and bills will start to be generated.',
            )}
            actionLabel={t('রুম যোগ করুন', 'Add room')}
            onAction={openAdd}
          />
        </div>
      ) : (
        <section className={GRID} aria-label={t('রুমের তালিকা', 'Room list')}>
          {rooms.map((room) => {
            const occupied = room.status === 'occupied';
            const tenantName = tenantNameFor(room.id);
            return (
              <div
                key={room.id}
                className="rounded-[12px] border border-border bg-surface-raised p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04)] transition-colors hover:border-[#4B9CC2]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-2xl font-bold leading-none tracking-tight text-ink tabular-nums">
                    {fmt.digits(room.number)}
                  </span>
                  <span className={occupied ? CHIP_OCCUPIED : CHIP_VACANT}>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        occupied ? 'bg-[#047857]' : 'bg-ink-faint'
                      }`}
                      aria-hidden="true"
                    />
                    {occupied ? t('ভাড়া হয়েছে', 'Occupied') : t('খালি', 'Vacant')}
                  </span>
                </div>

                {occupied ? (
                  <p className="mt-3 truncate text-sm font-semibold text-ink">
                    {tenantName ?? '—'}
                  </p>
                ) : (
                  <Link
                    to={`/tenants/add?roomId=${encodeURIComponent(room.id)}`}
                    className="mt-3 block truncate text-sm font-semibold text-[#2A468E] hover:text-[#1E3570]"
                  >
                    {t('খালি — রেন্টি যোগ করুন', 'Vacant — add a tenant')}
                  </Link>
                )}

                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink tabular-nums">
                    {fmt.taka(room.rent)}
                    <span className="ml-0.5 text-xs font-medium text-ink-faint">
                      {t('/মাস', '/month')}
                    </span>
                  </p>
                  <div className="flex items-center gap-1">
                    {!occupied ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(room);
                        }}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#C92A2A] transition-colors hover:bg-[#FEF2F2]"
                        aria-label={t(
                          `রুম ${fmt.digits(room.number)} মুছুন`,
                          `Delete room ${fmt.digits(room.number)}`,
                        )}
                      >
                        <TrashIcon size={15} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openEdit(room)}
                      className={EDIT_BUTTON}
                      aria-label={t(
                        `রুম ${fmt.digits(room.number)} সম্পাদনা করুন`,
                        `Edit room ${fmt.digits(room.number)}`,
                      )}
                    >
                      <PencilIcon />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <Sheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        ariaLabel={
          sheet?.mode === 'edit' ? t('রুম সম্পাদনা', 'Edit room') : t('নতুন রুম', 'New room')
        }
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EBF0FA] text-[#2A468E]">
            <PencilIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {sheet?.mode === 'edit' ? t('রুম সম্পাদনা', 'Edit room') : t('নতুন রুম', 'New room')}
            </h2>
            <p className="text-sm text-ink-muted tabular-nums">
              {sheet?.mode === 'edit'
                ? `${t('রুম', 'Room')} ${fmt.digits(sheet.room.number)}`
                : t('রুম নম্বর ও মাসিক ভাড়া দিন', 'Enter the room number and monthly rent')}
            </p>
          </div>
        </div>

        {sheet?.mode === 'edit' ? (
          <p className="mt-3 rounded-[8px] border border-[#D7DD7E] bg-[#F6F8D4] px-3 py-2 text-xs font-medium text-[#18264E]">
            {t(
              'নতুন ভাড়া পরের মাস থেকে কার্যকর হবে — পুরনো বিল কখনো বদলাবে না।',
              'Rent applies to future cycles — stored bills never change.',
            )}
          </p>
        ) : null}

        <div className="mt-4 space-y-4">
          <Input
            label={t('রুম নম্বর', 'Room number')}
            type="text"
            inputMode="numeric"
            className="tabular-nums"
            value={roomNumber}
            error={numberError}
            onChange={(event) => {
              setNumberError(undefined);
              setRoomNumber(event.target.value);
            }}
          />
          <Input
            label={t('মাসিক ভাড়া', 'Monthly rent')}
            prefix="৳"
            type="text"
            inputMode="numeric"
            className="tabular-nums"
            value={rent}
            error={rentError}
            onChange={(event) => {
              setRentError(undefined);
              setRent(event.target.value);
            }}
          />
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setSheet(null)}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m4 12 5 5L20 7" />
            </svg>
            {t('সেভ করুন', 'Save')}
          </button>
        </div>
        {saveError ? (
          <p className="mt-3 text-sm font-semibold text-[#C92A2A]">{saveError}</p>
        ) : null}
      </Sheet>

      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        ariaLabel={t('রুম মুছুন', 'Delete room')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <TrashIcon size={22} />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {deleteTarget
                ? t(
                    `রুম ${fmt.digits(deleteTarget.number)} মুছবেন?`,
                    `Delete room ${fmt.digits(deleteTarget.number)}?`,
                  )
                : ''}
            </h2>
            <p className="text-sm text-ink-muted">
              {t(
                'শুধু ইতিহাসহীন খালি রুম মুছে ফেলা যায়।',
                'Only vacant rooms with no billing history can be deleted.',
              )}
            </p>
          </div>
        </div>
        {deleteError ? (
          <p className="mt-3 text-sm font-semibold text-[#C92A2A]">{deleteError}</p>
        ) : null}
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={confirmDeleteRoom}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <TrashIcon size={18} />
            {deleting ? t('মুছা হচ্ছে…', 'Deleting…') : t('মুছুন', 'Delete')}
          </button>
        </div>
      </Sheet>
    </>
  );
}
