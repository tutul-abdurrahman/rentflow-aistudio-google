/**
 * RentFlow — recover the room of a tenant who moved out BEFORE the
 * final-month billing fix.
 *
 * Usage:
 *   node --env-file=.env scripts/backfill-archived-room.mjs           # dry run
 *   node --env-file=.env scripts/backfill-archived-room.mjs --apply   # writes
 *
 * Why: `moveOut` used to clear the tenant's room (`room_id = null`). A tenant
 * archived before the fix therefore has no room, so the engine cannot bill
 * their final month — the rent and utilities of their last month are
 * silently unbilled. `bills.tenant_id` is ON DELETE RESTRICT and every bill
 * carries both `room_id` and `tenant_id`, so the room a tenant last occupied
 * is the `room_id` of their most recent bill.
 *
 * What it does:
 * - finds tenants with `status = 'archived'` AND `room_id IS NULL`,
 * - looks up their most recent bill and sets `room_id` to that bill's room,
 * - leaves tenants without a bill alone and lists them as unresolvable.
 *
 * Safety:
 * - DRY RUN by default. `--apply` is required to write anything.
 * - Idempotent: a second run finds nothing left to do.
 * - Credentials come from the environment only (`VITE_SUPABASE_URL` +
 *   `SUPABASE_SERVICE_ROLE_KEY`) — never hardcoded.
 * - Writes only touch tenants whose room was recovered from THEIR OWN bills.
 * - Every read and every write is scoped by `property_id`, so a second
 *   property can never be read from or written to by mistake.
 * - A tenant with NO `move_out_date` is SKIPPED, never written: the column is
 *   nullable, and restoring a room without a move-out date produces an
 *   unbounded tenancy interval — the archived tenant would win the room
 *   every month and the CURRENT tenant would never be billed.
 * - A tenant whose room CHANGED after their last bill is flagged "verify
 *   manually" and NEVER written: they shifted rooms and moved out before the
 *   new room was ever billed, so the recovered room is the OLD one and the
 *   next bill would put the wrong room on the tenant's paper.
 * - A tenant whose move-out month was never billed (the move-out month is
 *   LATER than the month of their last bill) is flagged in the output too,
 *   with the room NUMBER so the owner can eyeball it against the room list.
 *   Such a row is written only when the room-change history proves the room
 *   did not change after that bill — see "the flag and the write gate" below.
 * - Tenant names are MASKED in every message — the output is meant to be
 *   pasted into a chat or a bug report, so it carries a first character and
 *   an id prefix, never a full name or a full id.
 *
 * Scope: one property (this app has one). `--property=<id>` or `OWNER_EMAIL`
 * in .env pin it explicitly; with several properties and no pin the script
 * refuses to write.
 *
 * The flag and the write gate
 * ---------------------------
 * "The move-out month is later than the month of the last bill" is the
 * ambiguous case the audit asks for, and it is printed as such. On its own
 * it is a blunt proxy: a tenant whose room was cleared BEFORE their final
 * month was billed has no tenancy at all (engine: `toTenancies` skips
 * `roomId === null`), so their last bill is the month before their move-out
 * and the proxy fires on EVERY row this script exists to fix — the tool would
 * never write anything. The room-change history (`tenant_events`) says
 * whether the room actually changed after that bill, so the WRITE gate uses
 * it: a row is written when the room did not change after the last bill, and
 * held back (never written) when it did.
 */

import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const APPLY = process.argv.includes('--apply');
const PROPERTY_FLAG = process.argv.find((arg) => arg.startsWith('--property='));
const PROPERTY_ID = PROPERTY_FLAG ? PROPERTY_FLAG.split('=')[1] : null;

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
  db: { schema: 'public' },
});

const countArchivedWithoutRoom = async (propertyId) => {
  let query = admin
    .from('tenants')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'archived')
    .is('room_id', null);
  if (propertyId) query = query.eq('property_id', propertyId);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
};

/**
 * The property this run may touch. One property in practice; pinned by
 * `--property=<id>` or `OWNER_EMAIL`, else the only property in the database.
 * `null` means "unresolved" — the script then refuses to write.
 */
const resolvePropertyId = async () => {
  if (PROPERTY_ID) return PROPERTY_ID;

  const ownerEmail = process.env.OWNER_EMAIL;
  if (ownerEmail) {
    const authAdmin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: users, error: listErr } = await authAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 50,
    });
    if (listErr) throw listErr;
    const owner = users.users.find((u) => u.email?.toLowerCase() === ownerEmail.toLowerCase());
    if (!owner) {
      console.error(`Owner not found: ${ownerEmail}`);
      process.exit(1);
    }
    const { data: props, error: propErr } = await admin
      .from('properties')
      .select('id')
      .eq('owner_id', owner.id);
    if (propErr) throw propErr;
    if ((props ?? []).length === 1) return props[0].id;
    console.error(
      `Owner ${ownerEmail} owns ${(props ?? []).length} properties — pin one with --property=<id>.`,
    );
    process.exit(1);
  }

  const { data: props, error } = await admin.from('properties').select('id');
  if (error) throw error;
  if ((props ?? []).length === 1) return props[0].id;
  console.error(
    `${(props ?? []).length} properties in the database — pin one with --property=<id> (or set OWNER_EMAIL in .env).`,
  );
  process.exit(1);
};

const propertyId = await resolvePropertyId();

let tenantQuery = admin
  .from('tenants')
  .select('id, name, phone, room_id, move_in_date, move_out_date')
  .eq('status', 'archived')
  .is('room_id', null)
  .eq('property_id', propertyId)
  .order('name');
const { data: tenants, error: tenantErr } = await tenantQuery;
if (tenantErr) throw tenantErr;

const before = await countArchivedWithoutRoom(propertyId);
console.log(`property: ${propertyId}`);
console.log(`archived tenants without a room: ${before}`);

if ((tenants ?? []).length === 0) {
  console.log('Nothing to backfill — every archived tenant already has a room.');
  console.log('before: {"archived_without_room": 0}');
  console.log('after:  {"archived_without_room": 0}');
  process.exit(0);
}

/** Room numbers of THIS property — the dry run prints the number, not a uuid. */
const loadRoomNumbers = async (propertyId) => {
  const { data, error } = await admin
    .from('rooms')
    .select('id, number')
    .eq('property_id', propertyId);
  if (error) throw error;
  const numbers = new Map();
  for (const row of data ?? []) numbers.set(row.id, row.number);
  return numbers;
};

const roomNumbers = await loadRoomNumbers(propertyId);

/** "A (uuid)" — the number the owner knows, plus the id for the record. */
const roomLabel = (roomId) => {
  const number = roomNumbers.get(roomId);
  return number ? `${number} (${roomId})` : `${roomId}`;
};

/**
 * A tenant is PII. The output of this script is pasted into chats and bug
 * reports, so a tenant shows up as its first character plus an id prefix —
 * enough to tell two tenants apart, not enough to identify one.
 */
const maskTenant = (tenant) => {
  const first = (tenant.name ?? '').trim().charAt(0) || '?';
  const prefix = (tenant.id ?? '').slice(0, 4);
  return `${first}...${prefix}`;
};

/** The room the tenant last occupied = the room of their most recent bill. */
const lastBillRoom = async (tenantId) => {
  const { data: bills, error } = await admin
    .from('bills')
    .select('room_id, month, created_at')
    .eq('tenant_id', tenantId)
    .eq('property_id', propertyId)
    .order('month', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const bill = (bills ?? [])[0];
  if (!bill) return { roomId: null, month: null };
  return { roomId: bill.room_id ?? null, month: bill.month ?? null };
};

/**
 * Room changes on record for a tenant.
 *
 * `tenant_events` holds five kinds of row — 'রুম যোগদান' (move-in),
 * 'মাসিক বিল' (monthly bill), 'পেমেন্ট' (payment), 'রুম বদল' (room change) and
 * 'মুভ-আউট' (move-out) — so the query MUST filter on the room-change label.
 * A monthly-bill event is dated from the bill's `created_at`, which is routinely
 * a month later than the bill itself; treating every event as a room change
 * would flag every candidate as ambiguous and the backfill would write nothing.
 */
const ROOM_CHANGE_LABEL = 'রুম বদল';

const tenantRoomChanges = async (tenantId) => {
  const { data, error } = await admin
    .from('tenant_events')
    .select('date, label')
    .eq('tenant_id', tenantId)
    .eq('label', ROOM_CHANGE_LABEL)
    .eq('property_id', propertyId);
  if (error) throw error;
  return data ?? [];
};

/** Did the tenant change rooms on or after the month of their last bill? */
const roomChangedAfterLastBill = (events, billMonth) =>
  events.some((event) => {
    const month = (event.date ?? '').slice(0, 7);
    if (!month) return false;
    if (!billMonth) return true;
    return month >= billMonth;
  });

const resolvable = [];
const ambiguous = [];
const skipped = [];
const unresolvable = [];
for (const tenant of tenants ?? []) {
  // No move-out date → an unbounded tenancy interval. Skip BEFORE anything
  // else: this check also runs in the dry run, so the owner always sees it.
  if (!tenant.move_out_date) {
    skipped.push({ tenant });
    continue;
  }
  const { roomId, month } = await lastBillRoom(tenant.id);
  if (!roomId) {
    unresolvable.push({ tenant, month });
    continue;
  }
  const billMonth = month ? month.slice(0, 7) : null;
  const moveOutMonth = tenant.move_out_date.slice(0, 7);
  // The audit's ambiguous case: the move-out month was never billed, so the
  // last bill's room may no longer be the room the tenant left.
  const monthNeverBilled = Boolean(billMonth) && moveOutMonth > billMonth;
  const events = await tenantRoomChanges(tenant.id);
  const roomChanged = roomChangedAfterLastBill(events, billMonth);
  if (roomChanged) {
    // The room demonstrably changed after the last bill → never write.
    ambiguous.push({ tenant, roomId, month, monthNeverBilled });
    continue;
  }
  resolvable.push({ tenant, roomId, month, monthNeverBilled });
}

console.log('\n--- would set ---');
for (const { tenant, roomId, month, monthNeverBilled } of resolvable) {
  console.log(
    `  ${maskTenant(tenant)} → room ${roomLabel(roomId)}` +
      (month ? `  [last bill ${month}]` : '') +
      `  [moved out ${tenant.move_out_date}]` +
      (monthNeverBilled
        ? '  [NOTE: the move-out month was never billed — check the room number]'
        : ''),
  );
}
if (resolvable.length === 0) console.log('  (none)');

console.log('\n--- verify manually (never written) ---');
for (const { tenant, roomId, month, monthNeverBilled } of ambiguous) {
  console.log(
    `  ${maskTenant(tenant)} → room ${roomLabel(roomId)}` +
      (month ? `  [last bill ${month}]` : '') +
      `  [moved out ${tenant.move_out_date}]` +
      (monthNeverBilled
        ? '  [NOTE: the move-out month was never billed]'
        : '') +
      '  [WARNING: the room changed after the last bill — the recovered room may be wrong]',
  );
}
if (ambiguous.length === 0) console.log('  (none)');

console.log('\n--- skipped (no move-out date) ---');
for (const { tenant } of skipped) {
  console.log(`  ${maskTenant(tenant)}  [no move-out date — never written]`);
}
if (skipped.length === 0) console.log('  (none)');

console.log('\n--- could not resolve (left alone) ---');
for (const { tenant, month } of unresolvable) {
  console.log(
    `  ${maskTenant(tenant)}` +
      (month ? `  [last bill ${month} has no room]` : '  [no bill]'),
  );
}
if (unresolvable.length === 0) console.log('  (none)');

if (!APPLY) {
  console.log(`\nDRY RUN — nothing written. Re-run with --apply to set ${resolvable.length} room(s).`);
  const monthNeverBilled = resolvable.filter((row) => row.monthNeverBilled).length;
  if (monthNeverBilled > 0) {
    console.log(
      `${monthNeverBilled} tenant(s) moved out in a month that was never billed — check their room number before applying.`,
    );
  }
  if (ambiguous.length > 0) {
    console.log(
      `${ambiguous.length} tenant(s) are flagged "verify manually" and are NEVER written by --apply.`,
    );
  }
  if (skipped.length > 0) {
    console.log(
      `${skipped.length} tenant(s) have no move-out date and are NEVER written by --apply.`,
    );
  }
  console.log('before: {"archived_without_room": ' + before + '}');
  console.log('after:  {"archived_without_room": ' + before + '} (dry run — unchanged)');
  process.exit(0);
}

let updated = 0;
for (const { tenant, roomId } of resolvable) {
  const { data, error } = await admin
    .from('tenants')
    .update({ room_id: roomId })
    .eq('id', tenant.id)
    .eq('property_id', propertyId)
    .select('id, room_id');
  if (error) throw error;
  const row = (data ?? [])[0];
  if (row?.room_id !== roomId) {
    console.error(`  FAILED to set the room of ${maskTenant(tenant)}`);
    process.exitCode = 1;
    continue;
  }
  updated += 1;
}

const after = await countArchivedWithoutRoom(propertyId);
console.log('\nbefore: {"archived_without_room": ' + before + '}');
console.log('after:  {"archived_without_room": ' + after + '}');
console.log(`updated ${updated} tenant(s)`);
const monthNeverBilled = resolvable.filter((row) => row.monthNeverBilled).length;
if (monthNeverBilled > 0) {
  console.log(
    `NOTE: ${monthNeverBilled} tenant(s) moved out in a month that was never billed — check their room number.`,
  );
}
if (skipped.length > 0) {
  console.log(
    `SKIPPED: ${skipped.length} tenant(s) have no move-out date — they keep no room on purpose.`,
  );
}
if (unresolvable.length > 0) {
  console.log(
    `WARNING: ${unresolvable.length} tenant(s) could not be resolved — their final month is still unbilled.`,
  );
}
if (ambiguous.length > 0) {
  console.log(
    `WARNING: ${ambiguous.length} tenant(s) need a manual room check — they were NOT written.`,
  );
}
console.log(
  after === 0
    ? 'BACKFILL COMPLETE — every archived tenant now carries their last room.'
    : `WARNING: ${after} archived tenant(s) still have no room.`,
);
