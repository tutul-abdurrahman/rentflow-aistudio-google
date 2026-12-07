/**
 * RentFlow — apply supabase/schema.sql to the Supabase Postgres database.
 *
 * Usage: node --env-file=.env scripts/apply-schema.mjs
 * Tries the direct db host first, then the IPv4 session pooler.
 * Idempotent: schema.sql uses create-if-not-exists + drop-if-exists policies.
 *
 * The script asserts what it applied: the 14 public tables and expected
 * role-based RLS policies must both be there afterwards, otherwise it exits
 * non-zero.
 */

import { readFileSync } from 'node:fs';
import pg from 'pg';

/** The tables the app needs. */
const EXPECTED_TABLES = [
  'adjustments',
  'audit_logs',
  'bills',
  'finance_entries',
  'ledger_entries',
  'meter_readings',
  'platform_admins',
  'profiles',
  'properties',
  'property_invites',
  'property_members',
  'rooms',
  'tenant_events',
  'tenants',
];

/** Minimum number of RLS policies expected across the 14 tables. */
const EXPECTED_MIN_POLICIES = 26;

const ref = process.env.SUPABASE_PROJECT_REF;
const password = process.env.SUPABASE_DB_PASSWORD;
const directHost = process.env.SUPABASE_DB_HOST;
const dbName = process.env.SUPABASE_DB_NAME || 'postgres';
const dbUser = process.env.SUPABASE_DB_USER || 'postgres';

if (!ref || !password || !directHost) {
  console.error('Missing SUPABASE_PROJECT_REF / SUPABASE_DB_PASSWORD / SUPABASE_DB_HOST in .env');
  process.exit(1);
}

const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');

const candidates = [
  { host: directHost, port: 5432, user: dbUser, ssl: { rejectUnauthorized: false }, label: 'direct' },
  {
    host: `aws-0-ap-south-1.pooler.supabase.com`,
    port: 5432,
    user: `postgres.${ref}`,
    ssl: { rejectUnauthorized: false },
    label: 'pooler-ap-south-1',
  },
  {
    host: `aws-0-ap-southeast-1.pooler.supabase.com`,
    port: 5432,
    user: `postgres.${ref}`,
    ssl: { rejectUnauthorized: false },
    label: 'pooler-ap-southeast-1',
  },
];

let client = null;
for (const cfg of candidates) {
  try {
    const c = new pg.Client({ ...cfg, password, database: dbName, connectionTimeoutMillis: 8000 });
    await c.connect();
    console.log(`connected via ${cfg.label}`);
    client = c;
    break;
  } catch (err) {
    console.log(`${cfg.label} failed: ${err.message}`);
  }
}
if (!client) {
  console.error('Could not connect to the database via any route.');
  process.exit(1);
}

await client.query(sql);
const { rows } = await client.query(
  `select table_name from information_schema.tables
   where table_schema = 'public' order by table_name`,
);
console.log('tables:', rows.map((r) => r.table_name).join(', '));
const pol = await client.query(
  `select count(*)::int as n from pg_policies where schemaname = 'public'`,
);
console.log(`policies: ${pol.rows[0].n}`);

// ---- assert what was applied ----
const found = rows.map((r) => r.table_name);
const missing = EXPECTED_TABLES.filter((table) => !found.includes(table));
const unexpected = found.filter((table) => !EXPECTED_TABLES.includes(table));
const policyCount = pol.rows[0].n;

const failures = [];
if (missing.length > 0) failures.push(`missing tables: ${missing.join(', ')}`);
if (unexpected.length > 0) failures.push(`unexpected tables: ${unexpected.join(', ')}`);
if (found.length !== EXPECTED_TABLES.length) {
  failures.push(`expected ${EXPECTED_TABLES.length} tables, found ${found.length}`);
}
if (policyCount < EXPECTED_MIN_POLICIES) {
  failures.push(`expected at least ${EXPECTED_MIN_POLICIES} RLS policies, found ${policyCount}`);
}

await client.end();

if (failures.length > 0) {
  console.error('');
  console.error('schema check FAILED:');
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log('schema applied.');
