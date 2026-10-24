/**
 * RentFlow — verify the tenant foreign keys are RESTRICT, not CASCADE.
 *
 * Usage: node --env-file=.env scripts/verify-fks.mjs
 *
 * Financial history must survive a tenant row disappearing: a bill, a ledger
 * entry and a loan all point at public.tenants, and those three must be
 * `on delete restrict`. A CASCADE sneaking back in would silently delete a
 * tenant's bills and payments, so this script asserts it and exits non-zero
 * when the database does not match. Read-only — it only SELECTs.
 */

import pg from 'pg';

/** The FKs that must never cascade. */
const REQUIRED_RESTRICT = ['bills', 'ledger_entries', 'loans'];

/** pg_constraint.confdeltype → readable name. */
const DELETE_RULES = {
  a: 'NO ACTION',
  r: 'RESTRICT',
  c: 'CASCADE',
  n: 'SET NULL',
  d: 'SET DEFAULT',
};

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST,
  port: Number(process.env.SUPABASE_DB_PORT || 5432),
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  database: process.env.SUPABASE_DB_NAME || 'postgres',
  ssl: { rejectUnauthorized: false },
});

let rows = [];
try {
  await client.connect();
  const r = await client.query(
    `select conrelid::regclass::text as tbl, conname, confdeltype
     from pg_constraint
     where contype = 'f' and conname like '%tenant_id_fkey'
     order by conrelid::regclass::text`,
  );
  rows = r.rows;
} catch (err) {
  console.error(`could not read the foreign keys: ${err.message}`);
  await client.end().catch(() => {});
  process.exit(1);
}

for (const row of rows) {
  const rule = DELETE_RULES[row.confdeltype] ?? row.confdeltype;
  const mark = row.confdeltype === 'r' ? ' ✓' : '';
  console.log(`${row.tbl} · ${row.conname} · delete=${rule}${mark}`);
}
await client.end();

// ---- assert ----
const byTable = new Map();
for (const row of rows) {
  byTable.set(String(row.tbl).split('.').pop(), row);
}

const failures = [];
for (const table of REQUIRED_RESTRICT) {
  const row = byTable.get(table);
  if (!row) {
    failures.push(`${table}: no tenant_id foreign key found`);
  } else if (row.confdeltype !== 'r') {
    const rule = DELETE_RULES[row.confdeltype] ?? row.confdeltype;
    failures.push(`${table}.${row.conname}: ON DELETE ${rule} — expected RESTRICT`);
  }
}

if (failures.length > 0) {
  console.error('');
  console.error('FK check FAILED — financial history must not cascade:');
  for (const failure of failures) console.error(`  ${failure}`);
  console.error('');
  console.error('Re-apply the schema: node --env-file=.env scripts/apply-schema.mjs');
  process.exit(1);
}

console.log('FK check OK — bills, ledger_entries and loans all restrict on delete.');
