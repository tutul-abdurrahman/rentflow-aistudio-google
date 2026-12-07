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
import type { Property, Room, Tenant } from '../lib/types';

/**
 * Screen 30 — রুম ব্যবস্থাপনা (design-output/screens/30-rooms-management.html).
 *
 * listRooms / addRoom / updateRoom / deleteRoom. Room vacancy is NOT a bare
 * toggle: status follows the tenant flow (add tenant → occupied, move-out → vacant).
 */

const GRID = 'mt-4 grid grid-cols-2 gap-3 md:mt-6 md:grid-cols-3 md:gap-4 xl:grid-cols-4';

const CHIP_OCCUPIED =
  'inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-success-tint px-2.5 py-1 text-xs font-medium text-success';
const CHIP_VACANT =
  'inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-surface-soft px-2.5 py-1 text-xs font-medium text-ink-muted';

const EDIT_BUTTON =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-surface-soft hover:text-ink';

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
    setRooms(roomRows);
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
      setRooms(roomRows);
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
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-soft"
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
            <h1 className="text-lg font-bold leading-tight text-ink">{t('রুম', 'Rooms')}</h1>
            <p className="text-sm text-ink-muted">{subtitle}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-0">
          <span className="inline-flex items-center rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-muted">
            {`${fmt.digits(rooms.length)} / ${fmt.digits(roomLimit)} ${t('রুম', 'rooms')}`}
          </span>
          <button
            type="button"
            onClick={openAdd}
            disabled={atLimit}
            className="inline-flex items-center justify-center gap-2 rounded-button border border-secondary bg-transparent px-4 py-2.5 text-sm font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active disabled:cursor-not-allowed disabled:opacity-50"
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

      {atLimit ? (
        <p className="mt-3 rounded-card border border-warning bg-warning-tint px-4 py-2.5 text-xs font-medium text-ink">
          {t(
            `আপনার প্ল্যানের সর্বোচ্চ ${fmt.digits(roomLimit)}টি রুম পূর্ণ হয়েছে।`,
            `You have reached your plan limit of ${fmt.digits(roomLimit)} rooms.`,
          )}
        </p>
      ) : null}

      {saved ? (
        <p className="mt-3 text-xs text-success">{t('সেভ হয়েছে।', 'Saved.')}</p>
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
          <div className="skeleton h-32 rounded-card" />
          <div className="skeleton h-32 rounded-card" />
          <div className="skeleton h-32 rounded-card" />
          <div className="skeleton h-32 rounded-card" />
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
                className="rounded-card border border-border bg-surface-raised p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl font-bold leading-none tracking-tight text-ink">
                    {fmt.digits(room.number)}
                  </span>
                  <span className={occupied ? CHIP_OCCUPIED : CHIP_VACANT}>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        occupied ? 'bg-success' : 'bg-ink-faint'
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
                    className="mt-3 block truncate text-sm font-semibold text-primary"
                  >
                    {t('খালি — রেন্টি যোগ করুন', 'Vacant — add a tenant')}
                  </Link>
                )}

                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink">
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
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-danger transition-colors hover:bg-danger-tint"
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
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
            <PencilIcon size={22} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {sheet?.mode === 'edit' ? t('রুম সম্পাদনা', 'Edit room') : t('নতুন রুম', 'New room')}
            </h2>
            <p className="text-sm text-ink-muted">
              {sheet?.mode === 'edit'
                ? `${t('রুম', 'Room')} ${fmt.digits(sheet.room.number)}`
                : t('রুম নম্বর ও মাসিক ভাড়া দিন', 'Enter the room number and monthly rent')}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <Input
            label={t('রুম নম্বর', 'Room number')}
            type="text"
            inputMode="numeric"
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
            className="inline-flex flex-1 items-center justify-center rounded-button border border-secondary bg-transparent px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover active:bg-secondary-active"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-ink-faint"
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
          <p className="mt-3 text-sm text-danger">{saveError}</p>
        ) : null}
      </Sheet>

      <Sheet
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        ariaLabel={t('রুম মুছুন', 'Delete room')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-danger-tint text-danger">
            <TrashIcon size={22} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-ink">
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
          <p className="mt-3 text-sm text-danger">{deleteError}</p>
        ) : null}
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="inline-flex flex-1 items-center justify-center rounded-button border border-secondary bg-transparent px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={confirmDeleteRoom}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-button bg-danger px-5 py-3 text-base font-semibold text-surface-raised transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <TrashIcon size={18} />
            {deleting ? t('মুছা হচ্ছে…', 'Deleting…') : t('মুছুন', 'Delete')}
          </button>
        </div>
      </Sheet>
    </>
  );
}
