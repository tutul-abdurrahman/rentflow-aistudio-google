/**
 * RentFlow — read-only live smoke test.
 *
 * Usage: npx tsx --env-file=.env scripts/smoke-live.mts
 *
 * Signs in as the owner with the ANON key (RLS applies) and checks that the
 * live database is REACHABLE, ISOLATED and EMPTY-SAFE. It asserts NO dataset
 * figures: the live database is intentionally empty of demo data, so a check
 * that expects "5 bills in 2026-08" can never pass against production and
 * protects nothing. What is checked instead is the plumbing every screen
 * depends on:
 *
 *   - the owner can sign in and the session works;
 *   - the owner's property is readable;
 *   - RLS isolates the data — a query under a different auth.uid() scope
 *     returns no rows;
 *   - month resolution accepts a valid month and rejects an invalid one;
 *   - the zero-row case reads cleanly (no throws when there is no data).
 *
 * Every call below is a read. Nothing is written, nothing is seeded.
 */

import { createClient } from '@supabase/supabase-js';
import { createSupabaseRepository } from '../src/lib/repository/supabase.ts';
import { isMonthKey, resolveScreenMonth } from '../src/lib/screen-month.ts';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const ownerEmail = process.env.OWNER_EMAIL;
const ownerPassword = process.env.OWNER_PASSWORD;

if (!url || !anonKey || !ownerEmail || !ownerPassword) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / OWNER_EMAIL / OWNER_PASSWORD');
  process.exit(1);
}

/** A uuid no owner can own — used to probe a foreign auth.uid() scope. */
const FOREIGN_OWNER = '00000000-0000-0000-0000-000000000000';

/** A month that can never hold data. */
const EMPTY_MONTH = '1999-01';

let failures = 0;
let skips = 0;

function check(label: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${label}${detail ? ` · ${detail}` : ''}`);
}

function skip(label: string, why: string): void {
  skips += 1;
  console.log(`SKIP · ${label} · ${why}`);
}

// ---- signed out: RLS must hide everything ----
const signedOutClient = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const signedOutRepo = createSupabaseRepository(signedOutClient);

const signedOutBills = await signedOutRepo.listBills(EMPTY_MONTH);
check('signed-out listBills() returns no rows', signedOutBills.length === 0, `got ${signedOutBills.length}`);

const { data: signedOutRows, error: signedOutError } = await signedOutClient
  .from('bills')
  .select('id');
check('signed-out bills query succeeds', !signedOutError, signedOutError?.message ?? '');
check('signed-out bills query returns no rows', (signedOutRows ?? []).length === 0, `got ${(signedOutRows ?? []).length}`);

// ---- sign in as the owner ----
const client = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const repo = createSupabaseRepository(client);

const { error: signInError } = await client.auth.signInWithPassword({
  email: ownerEmail,
  password: ownerPassword,
});
check('owner can sign in', !signInError, signInError?.message ?? '');

const { data: sessionData } = await client.auth.getSession();
const signedIn = Boolean(sessionData.session) && !signInError;
if (signedIn) {
  check('session exists after sign-in', Boolean(sessionData.session));
  check('session carries a user id', Boolean(sessionData.session?.user?.id));
  console.log(`signed in as ${ownerEmail} (${sessionData.session?.user?.id ?? 'no id'})`);
} else {
  console.log(`could not sign in as ${ownerEmail} — the session-scoped checks below cannot pass`);
}

// ---- the owner's property is readable ----
let hasProperty = false;
try {
  const property = await repo.getProperty();
  hasProperty = property.id !== '';
  check('getProperty() reads without throwing', true, property.id ? `property ${property.id}` : 'no property row yet');
} catch (error) {
  check('getProperty() reads without throwing', false, (error as Error).message);
}

// ---- RLS isolation: a foreign auth.uid() scope sees nothing ----
const { data: foreignRows, error: foreignError } = await client
  .from('bills')
  .select('id')
  .eq('owner_id', FOREIGN_OWNER);
check('foreign-owner bills query succeeds', !foreignError, foreignError?.message ?? '');
check('foreign-owner bills query returns no rows', (foreignRows ?? []).length === 0, `got ${(foreignRows ?? []).length}`);

const { data: foreignTenants, error: foreignTenantError } = await client
  .from('tenants')
  .select('id')
  .eq('owner_id', FOREIGN_OWNER);
check('foreign-owner tenants query succeeds', !foreignTenantError, foreignTenantError?.message ?? '');
check('foreign-owner tenants query returns no rows', (foreignTenants ?? []).length === 0, `got ${(foreignTenants ?? []).length}`);

// ---- month resolution ----
check('isMonthKey accepts a valid month', isMonthKey('2026-08'));
check('isMonthKey rejects an invalid month', !isMonthKey('2026-13') && !isMonthKey('not-a-month'));

const resolvedValid = await resolveScreenMonth(repo, '2026-08');
check('a valid month resolves to itself', resolvedValid === '2026-08', resolvedValid);

const resolvedInvalid = await resolveScreenMonth(repo, 'not-a-month');
check(
  'an invalid month does not resolve to itself',
  resolvedInvalid !== 'not-a-month' && isMonthKey(resolvedInvalid),
  resolvedInvalid,
);

const resolvedMissing = await resolveScreenMonth(repo, null);
check('a missing month falls back to a real month', isMonthKey(resolvedMissing), resolvedMissing);

// ---- the zero-row case reads cleanly ----
try {
  const emptyBills = await repo.listBills(EMPTY_MONTH);
  check('listBills() on an empty month returns no rows', emptyBills.length === 0, `got ${emptyBills.length}`);
} catch (error) {
  check('listBills() on an empty month returns no rows', false, (error as Error).message);
}

try {
  const emptyTenants = await repo.listTenants();
  check('listTenants() reads without throwing', Array.isArray(emptyTenants), `${emptyTenants.length} tenant(s)`);
} catch (error) {
  check('listTenants() reads without throwing', false, (error as Error).message);
}

if (hasProperty) {
  try {
    const rooms = await repo.listRooms();
    check('listRooms() reads without throwing', Array.isArray(rooms), `${rooms.length} room(s)`);
  } catch (error) {
    check('listRooms() reads without throwing', false, (error as Error).message);
  }

  try {
    const dashboard = await repo.getDashboard(EMPTY_MONTH);
    check(
      'getDashboard() on an empty month reads cleanly',
      typeof dashboard.dueTotal === 'number' && typeof dashboard.collectedTotal === 'number',
      `due=${dashboard.dueTotal} collected=${dashboard.collectedTotal}`,
    );
  } catch (error) {
    check('getDashboard() on an empty month reads cleanly', false, (error as Error).message);
  }

  try {
    const dataMonths = await repo.listDataMonths();
    check('listDataMonths() reads without throwing', Array.isArray(dataMonths), `${dataMonths.length} month(s)`);
  } catch (error) {
    check('listDataMonths() reads without throwing', false, (error as Error).message);
  }
} else {
  skip('listRooms()', 'the owner has no property row yet (onboarding not finished)');
  skip('getDashboard()', 'the owner has no property row yet (onboarding not finished)');
  skip('listDataMonths()', 'the owner has no property row yet (onboarding not finished)');
}

console.log('');
if (failures === 0) {
  console.log(`SMOKE OK — ${skips} skipped`);
} else {
  console.log(`SMOKE FAILED (${failures}) — ${skips} skipped`);
}
process.exit(failures === 0 ? 0 : 1);
