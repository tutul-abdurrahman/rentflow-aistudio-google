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
 *
 * Scope: one property (this app has one). `--property=<id>` or `OWNER_EMAIL`
 * in .env pin it explicitly; with several properties and no pin the script
 * refuses to write.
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

/** The room the tenant last occupied = the room of their most recent bill. */
const lastBillRoom = async (tenantId) => {
  const { data: bills, error } = await admin
    .from('bills')
    .select('room_id, month, created_at')
    .eq('tenant_id', tenantId)
    .order('month', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  const bill = (bills ?? [])[0];
  if (!bill) return { roomId: null, month: null };
  return { roomId: bill.room_id ?? null, month: bill.month ?? null };
};

const resolvable = [];
const unresolvable = [];
for (const tenant of tenants ?? []) {
  const { roomId, month } = await lastBillRoom(tenant.id);
  if (roomId) {
    resolvable.push({ tenant, roomId, month });
  } else {
    unresolvable.push({ tenant, month });
  }
}

console.log('\n--- would set ---');
for (const { tenant, roomId, month } of resolvable) {
  console.log(
    `  ${tenant.name} (${tenant.id}) → room ${roomId}` +
      (month ? `  [last bill ${month}]` : '') +
      (tenant.move_out_date ? `  [moved out ${tenant.move_out_date}]` : ''),
  );
}
if (resolvable.length === 0) console.log('  (none)');

console.log('\n--- could not resolve (left alone) ---');
for (const { tenant, month } of unresolvable) {
  console.log(
    `  ${tenant.name} (${tenant.id})` +
      (month ? `  [last bill ${month} has no room]` : '  [no bill]'),
  );
}
if (unresolvable.length === 0) console.log('  (none)');

if (!APPLY) {
  console.log(`\nDRY RUN — nothing written. Re-run with --apply to set ${resolvable.length} room(s).`);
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
    .select('id, room_id');
  if (error) throw error;
  const row = (data ?? [])[0];
  if (row?.room_id !== roomId) {
    console.error(`  FAILED to set the room of ${tenant.name} (${tenant.id})`);
    process.exitCode = 1;
    continue;
  }
  updated += 1;
}

const after = await countArchivedWithoutRoom(propertyId);
console.log('\nbefore: {"archived_without_room": ' + before + '}');
console.log('after:  {"archived_without_room": ' + after + '}');
console.log(`updated ${updated} tenant(s)`);
if (unresolvable.length > 0) {
  console.log(
    `WARNING: ${unresolvable.length} tenant(s) could not be resolved — their final month is still unbilled.`,
  );
}
console.log(
  after === 0
    ? 'BACKFILL COMPLETE — every archived tenant now carries their last room.'
    : `WARNING: ${after} archived tenant(s) still have no room.`,
);
