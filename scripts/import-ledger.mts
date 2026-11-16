/**
 * RentFlow — make the live database match the owner's paper ledger.
 *
 * The paper (`docs/ledger/Rent Manager - V3.md`) is authoritative for May–October
 * 2026. This runner reads the live property, builds the exact target state,
 * prints a per-row diff, and writes only when told to.
 *
 * Usage (the .env lives outside this worktree — pass it by absolute path):
 *
 *   npx tsx --env-file=D:\projects\rentflow-aistudio-google\.env scripts/import-ledger.mts            # dry run
 *   npx tsx --env-file=D:\projects\rentflow-aistudio-google\.env scripts/import-ledger.mts --apply    # writes
 *
 * `--dry-run` is the default and is read-only end to end: selects only, no
 * backup side effect, no write path. `--apply` dumps bills, ledger_entries,
 * meter_readings, tenants and adjustments to the temp folder FIRST and refuses
 * to continue if that dump fails.
 *
 * Node 22.12 cannot execute `.mts` (`ERR_UNKNOWN_FILE_EXTENSION`) and plain
 * `node --experimental-strip-types` cannot follow the engine's extensionless
 * imports, so the runner goes through `tsx` — the same pattern as
 * `scripts/seed-demo.mts` and `scripts/smoke-live.mts`.
 *
 * Never run `--apply` from a developer seat: it writes the owner's live money.
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  monthTenantByRoom,
  paperRef,
  toTenancies,
} from '../src/lib/engine/index.ts';
import type { BillLine, BillStatus, Tenant } from '../src/lib/types.ts';
import {
  monthTotals,
  parseLedgerSheet,
  roomNumberOf,
  SHEET_MONTHS,
  SHEET_TOTALS,
  toBillDrafts,
  type SheetBillDraft,
  type SheetMonth,
} from './ledger-sheet.mts';

// ------------------------------------------------------------- constants --

const SHEET_FILE = fileURLToPath(
  new URL('../docs/ledger/Rent Manager - V3.md', import.meta.url),
);

/** The owner's payment rows are cash, booked from the paper ledger. */
const LEDGER_METHOD = 'নগদ';
const LEDGER_NOTE = 'কাগজের খাতা থেকে';

/**
 * Two move-in dates caused the drift. `from` is what the live DB holds today;
 * `to` is the corrected date the owner confirmed.
 */
const MOVE_IN_FIXES: Record<string, { from: string; to: string }> = {
  '04': { from: '2026-07-01', to: '2026-08-01' },
  '01': { from: '2026-10-01', to: '2026-09-01' },
};

/**
 * Room 04 was empty from June until the new tenant's corrected August start.
 * The ৳2,951 debt carried through June and July belongs to the archived
 * May-only tenant (whose row has no room_id any more, so `toTenancies` skips
 * it). The brief names June explicitly; May and July are the same debt and the
 * same person — without them the paper cannot be stored at all.
 */
const LEGACY_ROOM = '04';
const LEGACY_MONTHS = new Set<SheetMonth>(['2026-05', '2026-06', '2026-07']);

/** The only bill the paper does not produce: September room 2 (the paper says 0). */
const EXPECTED_DELETION = '2026-09|02';

/**
 * Screen 18's 12 rows for May–July are import scaffolding, not owner entries:
 * 8 × `আগের বাকি` (now the bills' `opening: true` prev_due lines) and 4 ×
 * `এককালীন চার্জ` (a rent split into 3,500 + 500 before the room's rent fell
 * to 3,500; the stored bill now carries the true 4,000). Leaving them would
 * double-list the same money.
 */
const SCAFFOLDING_MONTHS = new Set(['2026-05', '2026-06', '2026-07']);
const SCAFFOLDING_LABELS = new Set(['আগের বাকি', 'এককালীন চার্জ']);
const SCAFFOLDING_COUNT = 12;

/** `getPrevDueByRoom('2026-11')` after the import — brief §Done when (4). */
const EXPECTED_NOV_CARRY: Record<string, number> = {
  '01': 2380,
  '02': 3170,
  '03': 3270,
  '04': 3380,
  '05': 11370,
  '06': 8072,
  '07': 4830,
  '09': 11230,
  '10': 8890,
  '11': 5590,
  '12': 4970,
  '13': 15569,
  '14': 33685,
  '15': 34095,
  '17': 8787,
};

// ----------------------------------------------------------------- types --

interface RoomRow {
  id: string;
  number: string;
  rent: number | string;
  status: string;
}

interface TenantRow {
  id: string;
  name: string;
  room_id: string | null;
  status: string;
  move_in_date: string | null;
  move_out_date: string | null;
}

interface BillRow {
  id: string;
  month: string;
  room_id: string;
  tenant_id: string;
  lines: BillLine[];
  utilities_total: number | string;
  total: number | string;
  paper_ref: string;
  status: BillStatus;
  paid_amount: number | string;
}

interface LedgerRow {
  id: string;
  bill_id: string;
  tenant_id: string;
  month: string;
  amount: number | string;
  paid_at: string;
  method: string | null;
  note: string | null;
}

interface MeterRow {
  id: string;
  month: string;
  room_id: string | null;
  utility: 'electricity' | 'water';
  previous: number | string;
  current: number | string;
}

interface AdjustmentRow {
  id: string;
  month: string;
  room_id: string;
  label: string;
  amount: number | string;
  note: string | null;
}

interface TargetBill extends SheetBillDraft {
  roomId: string;
  tenantId: string;
  paperRef: string;
}

interface LedgerTarget {
  amount: number;
  paidAt: string;
  method: string;
  note: string;
}

// --------------------------------------------------------------- helpers --

function stop(message: string): never {
  throw new Error(`STOP: ${message}`);
}

const money = (value: number | string | null | undefined): number =>
  value === null || value === undefined ? 0 : Math.round(Number(value));

function lastDayOfMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const day = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, '0')}`;
}

function lineSignature(line: BillLine): string {
  return [
    line.kind,
    line.label,
    line.amount,
    line.detail ?? '',
    line.opening === true ? 'opening' : '',
  ].join('|');
}

function linesEqual(left: BillLine[], right: BillLine[]): boolean {
  return (
    left.length === right.length &&
    left.every((line, index) => lineSignature(line) === lineSignature(right[index]))
  );
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// ------------------------------------------------------------ entry point --

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    'Missing VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — pass the repo .env with --env-file=<absolute path>',
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const unknownArgs = args.filter((arg) => arg !== '--apply' && arg !== '--dry-run');
if (unknownArgs.length > 0) {
  console.error(`Unknown argument(s): ${unknownArgs.join(' ')} — use --dry-run (default) or --apply`);
  process.exit(1);
}
if (args.includes('--apply') && args.includes('--dry-run')) {
  console.error('Use either --dry-run or --apply, not both');
  process.exit(1);
}
const apply = args.includes('--apply');

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/**
 * Top-level `stop()` throws; print the reason (not a stack) and leave with a
 * failure code. A real crash keeps its stack.
 */
function reportFailure(reason: unknown): never {
  const message = reason instanceof Error ? reason.message : String(reason);
  console.error(message);
  if (!message.startsWith('STOP:') && reason instanceof Error && reason.stack) {
    console.error(reason.stack);
  }
  process.exit(1);
}

process.on('unhandledRejection', reportFailure);
process.on('uncaughtException', reportFailure);

// ------------------------------------------------------------- read live --

const { data: properties, error: propertyError } = await admin
  .from('properties')
  .select('id, owner_id, name')
  .order('created_at', { ascending: true });
if (propertyError) throw propertyError;
if ((properties ?? []).length !== 1) {
  stop(`expected exactly one property, found ${(properties ?? []).length}`);
}
const property = properties![0];
const propertyId = property.id as string;
const ownerId = property.owner_id as string;

const [
  roomsResult,
  tenantsResult,
  billsResult,
  ledgerResult,
  metersResult,
  adjustmentsResult,
] = await Promise.all([
  admin.from('rooms').select('id, number, rent, status').eq('property_id', propertyId),
  admin
    .from('tenants')
    .select('id, name, room_id, status, move_in_date, move_out_date')
    .eq('property_id', propertyId),
  admin.from('bills').select('*').eq('property_id', propertyId),
  admin.from('ledger_entries').select('*').eq('property_id', propertyId),
  admin.from('meter_readings').select('*').eq('property_id', propertyId),
  admin.from('adjustments').select('*').eq('property_id', propertyId),
]);

for (const [label, result] of [
  ['rooms', roomsResult],
  ['tenants', tenantsResult],
  ['bills', billsResult],
  ['ledger_entries', ledgerResult],
  ['meter_readings', metersResult],
  ['adjustments', adjustmentsResult],
] as const) {
  if (result.error) throw new Error(`reading ${label} failed: ${result.error.message}`);
}

const rooms = (roomsResult.data ?? []) as RoomRow[];
const tenants = (tenantsResult.data ?? []) as TenantRow[];
const bills = (billsResult.data ?? []) as BillRow[];
const ledger = (ledgerResult.data ?? []) as LedgerRow[];
const meters = (metersResult.data ?? []) as MeterRow[];
const adjustments = (adjustmentsResult.data ?? []) as AdjustmentRow[];

const roomsByNumber = new Map(rooms.map((room) => [room.number, room]));
const roomsById = new Map(rooms.map((room) => [room.id, room]));

// ----------------------------------------------------------- read paper --

const markdown = fs.readFileSync(SHEET_FILE, 'utf8');
const rows = parseLedgerSheet(markdown);
const drafts = toBillDrafts(rows);
const sheetByKey = new Map(rows.map((row) => [`${row.month}|${roomNumberOf(row.room)}`, row]));

for (const month of SHEET_MONTHS) {
  for (const room of rooms) {
    if (!sheetByKey.has(`${month}|${room.number}`)) {
      stop(`the paper has no row for ${month} room ${room.number}`);
    }
  }
}

// --------------------------------------------------------- target tenants --

const activeByRoom = new Map<string, TenantRow>();
for (const tenant of tenants) {
  if (tenant.status !== 'active' || !tenant.room_id) continue;
  const existing = activeByRoom.get(tenant.room_id);
  if (existing) {
    stop(`two active tenants share room ${roomsById.get(tenant.room_id)?.number ?? tenant.room_id}`);
  }
  activeByRoom.set(tenant.room_id, tenant);
}

for (const tenant of tenants) {
  if (!tenant.move_in_date) stop(`tenant ${tenant.name} has no move_in_date`);
}

interface TenantChange {
  id: string;
  name: string;
  roomNumber: string;
  from: string;
  to: string;
}

const tenantChanges: TenantChange[] = [];
for (const [roomNumber, fix] of Object.entries(MOVE_IN_FIXES)) {
  const room = roomsByNumber.get(roomNumber) ?? stop(`room ${roomNumber} not found`);
  const tenant = activeByRoom.get(room.id) ?? stop(`no active tenant in room ${roomNumber}`);
  if (tenant.move_in_date === fix.to) continue;
  if (tenant.move_in_date !== fix.from) {
    stop(
      `room ${roomNumber} tenant "${tenant.name}" moves in on ${tenant.move_in_date}, expected ${fix.from} (or ${fix.to})`,
    );
  }
  tenantChanges.push({
    id: tenant.id,
    name: tenant.name,
    roomNumber,
    from: fix.from,
    to: fix.to,
  });
}

/** The tenancy list the target state is built from — with the dates corrected. */
const targetTenants: Tenant[] = tenants.map((tenant) => {
  const fix = tenant.room_id
    ? MOVE_IN_FIXES[roomsById.get(tenant.room_id)?.number ?? '']
    : undefined;
  const tenancy: Tenant = {
    id: tenant.id,
    propertyId,
    name: tenant.name,
    phone: '',
    roomId: tenant.room_id,
    status: tenant.status === 'archived' ? 'archived' : 'active',
    moveInDate: fix && tenant.move_in_date === fix.from ? fix.to : (tenant.move_in_date as string),
    createdAt: '',
  };
  if (tenant.move_out_date) tenancy.moveOutDate = tenant.move_out_date;
  return tenancy;
});

const tenancies = toTenancies(targetTenants);
const monthTenants = new Map(
  SHEET_MONTHS.map((month) => [month, monthTenantByRoom(tenancies, month)]),
);

const archived = tenants.filter((tenant) => tenant.status === 'archived');
if (archived.length !== 1) {
  stop(`expected exactly one archived tenant (room 04's May-only tenant), found ${archived.length}`);
}
const legacyTenant = archived[0];
if (!(legacyTenant.move_out_date ?? '').startsWith('2026-05')) {
  stop(`archived tenant "${legacyTenant.name}" did not move out in May 2026`);
}

function tenantForBill(month: SheetMonth, roomNumber: string): string {
  const room = roomsByNumber.get(roomNumber) ?? stop(`room ${roomNumber} not found`);
  const owner = monthTenants.get(month)?.get(room.id);
  if (owner) {
    if (LEGACY_ROOM === roomNumber && LEGACY_MONTHS.has(month) && owner.id !== legacyTenant.id) {
      stop(`room ${roomNumber} in ${month} resolves to "${owner.name}", expected the archived May tenant`);
    }
    return owner.id;
  }
  if (roomNumber === LEGACY_ROOM && LEGACY_MONTHS.has(month)) return legacyTenant.id;
  stop(
    `no tenancy owns room ${roomNumber} in ${month} — the brief says never invent a tenant (fix the tenant dates or the paper first)`,
  );
}

// ----------------------------------------------------------- target bills --

const existingByKey = new Map<string, BillRow>();
for (const bill of bills) {
  const roomNumber = roomsById.get(bill.room_id)?.number;
  if (!roomNumber) stop(`bill ${bill.id} points at an unknown room`);
  existingByKey.set(`${bill.month}|${roomNumber}`, bill);
}

const refs = bills.map((bill) => bill.paper_ref);

/**
 * The stored bill is the archive (PRODUCTION.md §4.1). When the rent amount is
 * unchanged, keep the live bill's `rent.detail`: June room 02's "15/30 day" is
 * the only record of why a 2,600 rent was billed 1,400.
 */
function keepRentDetail(lines: BillLine[], existing?: BillRow): BillLine[] {
  const rent = lines.find((line) => line.kind === 'rent');
  const archived = (existing?.lines ?? []).find((line) => line.kind === 'rent');
  if (!rent || !archived?.detail) return lines;
  if (archived.amount !== rent.amount) return lines;
  return lines.map((line) =>
    line === rent ? { ...line, detail: archived.detail } : line,
  );
}

const targets: TargetBill[] = drafts.map((draft) => {
  const room = roomsByNumber.get(draft.roomNumber) ?? stop(`room ${draft.roomNumber} not found`);
  const existing = existingByKey.get(`${draft.month}|${draft.roomNumber}`);
  const ref = existing?.paper_ref ?? paperRef(draft.month, draft.roomNumber, refs);
  refs.push(ref);
  return {
    ...draft,
    lines: keepRentDetail(draft.lines, existing),
    roomId: room.id,
    tenantId: tenantForBill(draft.month, draft.roomNumber),
    paperRef: ref,
  };
});

const targetsByKey = new Map(targets.map((target) => [`${target.month}|${target.roomNumber}`, target]));

// --------------------------------------------------------- target ledger --

const ledgerTargets = new Map<string, LedgerTarget>();
for (const target of targets) {
  if (target.paidAmount <= 0) continue;
  ledgerTargets.set(`${target.month}|${target.roomNumber}`, {
    amount: target.paidAmount,
    paidAt: lastDayOfMonth(target.month),
    method: LEDGER_METHOD,
    note: LEDGER_NOTE,
  });
}

const ledgerByBill = new Map<string, LedgerRow[]>();
for (const entry of ledger) {
  const list = ledgerByBill.get(entry.bill_id) ?? [];
  list.push(entry);
  ledgerByBill.set(entry.bill_id, list);
}

// ---------------------------------------------------------- target meters --

interface MeterChange {
  id: string;
  label: string;
  from: number;
  to: number;
}

/** A paper reading the live table never had a row for. */
interface MeterInsert {
  month: SheetMonth;
  roomNumber: string;
  roomId: string;
  previous: number;
  current: number;
}

const meterChanges: MeterChange[] = [];
const meterInserts: MeterInsert[] = [];
/** Paper readings that disagree with the live current — reported, never "fixed". */
const readingNotes: string[] = [];

const electricityByMonthRoom = new Map<string, MeterRow>();
for (const meter of meters) {
  if (meter.utility !== 'electricity') continue;
  if (!meter.room_id) stop(`electricity reading ${meter.id} has no room`);
  const roomNumber = roomsById.get(meter.room_id)?.number;
  if (!roomNumber) stop(`electricity reading ${meter.id} points at an unknown room`);
  const key = `${meter.month}|${roomNumber}`;
  if (electricityByMonthRoom.has(key)) stop(`two electricity readings for ${key}`);
  electricityByMonthRoom.set(key, meter);
}

/**
 * Every paper row carries both a reading and a unit figure, so `previous` is
 * exact: `current − elecUnits`. No chaining, no guessing. A room the paper read
 * but the live table never billed gets its row created here, with the paper's
 * reading as `current` (never change a live `current`).
 */
for (const row of rows) {
  const roomNumber = roomNumberOf(row.room);
  const room = roomsByNumber.get(roomNumber) ?? stop(`room ${roomNumber} not found`);
  const key = `${row.month}|${roomNumber}`;
  const meter = electricityByMonthRoom.get(key);
  const units = row.elecUnits ?? 0;

  if (!meter) {
    if (row.reading === null) {
      stop(`${row.month} room ${roomNumber}: the paper has no reading and the live table has no row`);
    }
    const previous = row.reading - units;
    if (previous < 0) stop(`${row.month} room ${roomNumber}: previous ${previous} is negative`);
    meterInserts.push({
      month: row.month,
      roomNumber,
      roomId: room.id,
      previous,
      current: row.reading,
    });
    continue;
  }

  const current = money(meter.current);
  if (row.reading !== null && row.reading !== current) {
    // The brief says never change `current`; report the drift instead.
    readingNotes.push(
      `${row.month} r${roomNumber}: live current ${current}, paper reads ${row.reading} (${current - row.reading}) — current left alone`,
    );
  }
  const previous = current - units;
  if (previous < 0) stop(`${row.month} room ${roomNumber}: previous ${previous} is negative`);
  if (previous > current) {
    stop(`${row.month} room ${roomNumber}: previous ${previous} exceeds current ${current}`);
  }

  if (money(meter.previous) !== previous) {
    meterChanges.push({
      id: meter.id,
      label: `${row.month} r${roomNumber} electricity`,
      from: money(meter.previous),
      to: previous,
    });
  }
}

for (const key of electricityByMonthRoom.keys()) {
  if (!sheetByKey.has(key)) stop(`live electricity reading ${key} has no paper row`);
}

const waterRows = meters.filter((meter) => meter.utility === 'water');
const waterByMonth = new Map(waterRows.map((meter) => [meter.month, meter]));
if (waterRows.length !== SHEET_MONTHS.length) {
  stop(`expected ${SHEET_MONTHS.length} building water rows, found ${waterRows.length}`);
}

/** Rooms that took a water share that month, and the one share they all paid. */
function waterShareOf(month: SheetMonth): { units: number; rooms: number } {
  const sharing = rows.filter(
    (row) => row.month === month && (row.waterUnits ?? 0) > 0,
  );
  const units = new Set(sharing.map((row) => row.waterUnits ?? 0));
  if (units.size !== 1) {
    stop(`${month}: the paper has more than one water share (${[...units].join(', ')})`);
  }
  return { units: sharing[0]?.waterUnits ?? 0, rooms: sharing.length };
}

let priorWater: number | null = null
for (const month of SHEET_MONTHS) {
  const meter = waterByMonth.get(month) ?? stop(`no building water row for ${month}`);
  const current = money(meter.current);
  const { units, rooms: sharing } = waterShareOf(month);
  // One building meter: `previous` is the PRIOR month's reading, never a
  // re-derived figure — the paper only records each room's rounded share, and
  // share × (rooms + 1) does not equal the meter's real movement every month.
  // Only the first month has no predecessor, so its previous comes from the
  // paper's own share (the inverse of the engine's water split).
  const previous = priorWater ?? current - units * (sharing + 1);
  if (previous < 0) stop(`${month}: water previous ${previous} is negative`);
  if (previous > current) {
    stop(`${month}: water previous ${previous} exceeds current ${current}`);
  }
  priorWater = current;
  if (money(meter.previous) !== previous) {
    meterChanges.push({
      id: meter.id,
      label: `${month} building water`,
      from: money(meter.previous),
      to: previous,
    });
  }
}

// ------------------------------------------------------------- bill diff --

interface BillChange {
  kind: 'create' | 'update' | 'delete';
  key: string;
  target?: TargetBill;
  existing?: BillRow;
  fields: string[];
}

const billChanges: BillChange[] = [];
for (const target of targets) {
  const key = `${target.month}|${target.roomNumber}`;
  const existing = existingByKey.get(key);
  if (!existing) {
    billChanges.push({ kind: 'create', key, target, fields: ['new bill'] });
    continue;
  }
  const fields: string[] = [];
  if (existing.room_id !== target.roomId) fields.push('room');
  if (existing.tenant_id !== target.tenantId) {
    fields.push(`tenant ${existing.tenant_id.slice(0, 8)} -> ${target.tenantId.slice(0, 8)}`);
  }
  if (money(existing.total) !== target.total) fields.push(`total ${money(existing.total)} -> ${target.total}`);
  if (money(existing.utilities_total) !== target.utilitiesTotal) {
    fields.push(`utilities ${money(existing.utilities_total)} -> ${target.utilitiesTotal}`);
  }
  if (money(existing.paid_amount) !== target.paidAmount) {
    fields.push(`paid ${money(existing.paid_amount)} -> ${target.paidAmount}`);
  }
  if (existing.status !== target.status) fields.push(`status ${existing.status} -> ${target.status}`);
  if (existing.paper_ref !== target.paperRef) fields.push(`ref ${existing.paper_ref} -> ${target.paperRef}`);
  if (!linesEqual(existing.lines ?? [], target.lines)) {
    fields.push(`lines ${(existing.lines ?? []).length} -> ${target.lines.length}`);
  }
  if (fields.length > 0) billChanges.push({ kind: 'update', key, target, existing, fields });
}

const extraBills = bills.filter((bill) => {
  const roomNumber = roomsById.get(bill.room_id)!.number;
  return !targetsByKey.has(`${bill.month}|${roomNumber}`);
});
for (const bill of extraBills) {
  const roomNumber = roomsById.get(bill.room_id)!.number;
  const key = `${bill.month}|${roomNumber}`;
  if (key !== EXPECTED_DELETION) {
    stop(`live bill ${key} has no row on the paper — the brief covers only ${EXPECTED_DELETION}`);
  }
  billChanges.push({ kind: 'delete', key, existing: bill, fields: [`total ${money(bill.total)}`] });
}

// ----------------------------------------------------------- ledger diff --

interface LedgerChange {
  key: string;
  billId: string | null;
  target: TargetBill;
  current: LedgerRow[];
  desired: LedgerTarget | null;
}

const ledgerChanges: LedgerChange[] = [];
for (const target of targets) {
  const key = `${target.month}|${target.roomNumber}`;
  const existing = existingByKey.get(key);
  const current = existing ? (ledgerByBill.get(existing.id) ?? []) : [];
  const desired = ledgerTargets.get(key) ?? null;
  const matches =
    desired === null
      ? current.length === 0
      : current.length === 1 &&
        money(current[0].amount) === desired.amount &&
        current[0].paid_at === desired.paidAt &&
        current[0].method === desired.method &&
        current[0].note === desired.note;
  if (!matches) {
    ledgerChanges.push({ key, billId: existing?.id ?? null, target, current, desired });
  }
}

const orphanLedger = ledger.filter(
  (entry) => !bills.some((bill) => bill.id === entry.bill_id),
);
if (orphanLedger.length > 0) {
  stop(`${orphanLedger.length} ledger row(s) point at no bill`);
}

// ------------------------------------------------------- adjustments diff --

for (const adjustment of adjustments) {
  if (!SCAFFOLDING_MONTHS.has(adjustment.month)) {
    stop(`adjustment ${adjustment.id} is for ${adjustment.month}, outside the scaffolding months`);
  }
  if (!SCAFFOLDING_LABELS.has(adjustment.label)) {
    stop(`adjustment ${adjustment.id} has label "${adjustment.label}", not import scaffolding`);
  }
}
if (adjustments.length !== 0 && adjustments.length !== SCAFFOLDING_COUNT) {
  stop(
    `expected 0 or ${SCAFFOLDING_COUNT} scaffolding adjustments, found ${adjustments.length}`,
  );
}

// ------------------------------------------------------------ projection --

const projectedCarry = new Map<string, number>();
for (const room of rooms) {
  const roomBills = targets.filter((target) => target.roomId === room.id);
  const billed = sum(roomBills.map((target) => target.total));
  const paid = sum(roomBills.map((target) => target.paidAmount));
  const transferred = sum(
    roomBills.map((target) =>
      sum(
        target.lines
          .filter((line) => line.kind === 'prev_due' && line.opening !== true)
          .map((line) => line.amount),
      ),
    ),
  );
  const carried = billed - paid - transferred;
  if (carried !== 0) projectedCarry.set(room.number, carried);
}

const carryMismatch = rooms
  .map((room) => room.number)
  .filter((number) => (projectedCarry.get(number) ?? 0) !== (EXPECTED_NOV_CARRY[number] ?? 0));

// ---------------------------------------------------------------- report --

const ledgerWrites =
  ledgerChanges.reduce(
    (total, change) => total + change.current.length + (change.desired ? 1 : 0),
    0,
  ) +
  extraBills.reduce(
    (total, bill) => total + (ledgerByBill.get(bill.id)?.length ?? 0),
    0,
  );

const changeCount =
  tenantChanges.length +
  meterChanges.length +
  meterInserts.length +
  billChanges.length +
  ledgerWrites +
  adjustments.length;

console.log(`RentFlow ledger import — ${apply ? 'APPLY' : 'DRY RUN (read-only)'}`);
console.log(`property: ${property.name}  (${propertyId})`);
console.log(
  `live: ${rooms.length} rooms, ${tenants.length} tenants, ${bills.length} bills, ${ledger.length} ledger rows, ${meters.length} meter rows, ${adjustments.length} adjustments`,
);
console.log(
  `paper: ${rows.length} rows, ${drafts.length} bills, ${ledgerTargets.size} collected rows, ${rows.length} electricity readings\n`,
);

console.log('month     bills  billed  paid(paper)  paid(stored)  ledger');
for (const total of monthTotals(rows)) {
  const stored = total.paidWithOverrides;
  console.log(
    `${total.month}  ${String(total.bills.length).padStart(4)}  ${String(total.billed).padStart(7)}  ${String(total.paid).padStart(11)}  ${String(stored).padStart(12)}  ${String(total.ledgerCount).padStart(6)}` +
      (total.billed === SHEET_TOTALS[total.month].billed ? '' : '   <- BILLED MISMATCH') +
      (stored === total.paid ? '' : `   (+${stored - total.paid} settled off-paper)`),
  );
}

console.log(`\ntenants: ${tenantChanges.length} change(s)`);
for (const change of tenantChanges) {
  console.log(`  r${change.roomNumber} ${change.name}  move_in ${change.from} -> ${change.to}`);
}

const meterChangesSorted = meterChanges
  .slice()
  .sort((left, right) => left.label.localeCompare(right.label));
const meterInsertsSorted = meterInserts
  .slice()
  .sort((left, right) =>
    `${left.month}|${left.roomNumber}`.localeCompare(`${right.month}|${right.roomNumber}`),
  );

console.log(
  `\nmeter readings: ${meterChanges.length} update(s), ${meterInsertsSorted.length} insert(s) -> ${electricityByMonthRoom.size + meterInserts.length} room rows + ${waterRows.length} water rows`,
);
for (const change of meterChangesSorted) {
  console.log(`  ${change.label}  previous ${change.from} -> ${change.to}`);
}
for (const insert of meterInsertsSorted) {
  console.log(
    `  INSERT ${insert.month} r${insert.roomNumber} electricity  current ${insert.current}  previous ${insert.previous}`,
  );
}
if (readingNotes.length > 0) {
  console.log(`  paper/live current drift (${readingNotes.length}, current left alone):`);
  for (const note of readingNotes) console.log(`    ${note}`);
}

console.log(`\nbills: ${targets.length} target | ${billChanges.length} change(s)`);
for (const change of billChanges) {
  if (change.kind === 'delete') {
    console.log(`  ${change.key} DELETE  ${change.fields.join('; ')}`);
  } else if (change.kind === 'create') {
    console.log(
      `  ${change.key} CREATE  tenant ${change.target!.tenantId.slice(0, 8)}  total ${change.target!.total}  paid ${change.target!.paidAmount}  ref ${change.target!.paperRef}`,
    );
  } else {
    console.log(`  ${change.key} UPDATE  ${change.fields.join('; ')}`);
  }
}

console.log(
  `\nledger: ${ledgerTargets.size} target row(s) | ${ledgerChanges.length} bill(s) to rewrite`,
);
for (const change of ledgerChanges) {
  const desired = change.desired;
  console.log(
    `  ${change.key}  ${change.current.length} existing -> ${desired ? `${desired.amount} on ${desired.paidAt}` : 'none'}`,
  );
}
for (const bill of extraBills) {
  const roomNumber = roomsById.get(bill.room_id)!.number;
  const cascaded = ledgerByBill.get(bill.id)?.length ?? 0;
  if (cascaded > 0) console.log(`  ${bill.month}|${roomNumber}  ${cascaded} row(s) removed with the bill`);
}

console.log(`\nadjustments: ${adjustments.length} row(s) to delete (import scaffolding)`);
for (const adjustment of adjustments) {
  const roomNumber = roomsById.get(adjustment.room_id)?.number ?? '??';
  console.log(
    `  ${adjustment.month}|${roomNumber}  ${adjustment.label}  ${money(adjustment.amount)}`,
  );
}

const carryLine = [...projectedCarry.entries()]
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([number, amount]) => `${number}:${amount}`)
  .join(' ');
console.log(`\nprojected 2026-11 carry: ${carryLine}`);
console.log(`  total ${sum([...projectedCarry.values()])}`);
if (carryMismatch.length > 0) {
  console.log(
    `  MISMATCH vs the brief for room(s) ${carryMismatch.join(', ')} — expected ${carryMismatch
      .map((number) => `${number}:${EXPECTED_NOV_CARRY[number] ?? 0}`)
      .join(' ')}`,
  );
} else {
  console.log('  MATCH — the brief\'s expected carry map');
}

console.log(`\n${changeCount === 0 ? '0 changes' : `${changeCount} change(s)`}`);

if (!apply) {
  console.log('DRY RUN — nothing written. Re-run with --apply to write.');
  process.exit(0);
}

if (carryMismatch.length > 0) {
  stop('refusing to apply: the projected carry does not match the brief');
}

// ---------------------------------------------------------------- backup --

const backupDir = path.join(os.tmpdir(), 'opencode');
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, `rentflow-backup-${stamp}.json`);

const backup: Record<string, unknown> = {};
for (const table of ['bills', 'ledger_entries', 'meter_readings', 'tenants', 'adjustments']) {
  const { data, error } = await admin.from(table).select('*');
  if (error) stop(`backup of ${table} failed: ${error.message} — nothing written`);
  if (!data) stop(`backup of ${table} returned no data — nothing written`);
  backup[table] = data;
}
try {
  fs.writeFileSync(backupPath, JSON.stringify({ takenAt: stamp, tables: backup }, null, 2));
} catch (error) {
  stop(`could not write the backup file: ${(error as Error).message} — nothing written`);
}
console.log(`\nbackup: ${backupPath}`);

// ----------------------------------------------------------------- apply --

for (const change of tenantChanges) {
  const { error } = await admin
    .from('tenants')
    .update({ move_in_date: change.to })
    .eq('id', change.id)
    .eq('property_id', propertyId);
  if (error) stop(`tenant ${change.roomNumber} update failed: ${error.message}`);
}

for (const change of meterChanges) {
  const { error } = await admin
    .from('meter_readings')
    .update({ previous: change.to })
    .eq('id', change.id)
    .eq('property_id', propertyId);
  if (error) stop(`meter ${change.label} update failed: ${error.message}`);
}

for (const insert of meterInserts) {
  const { error } = await admin.from('meter_readings').insert({
    property_id: propertyId,
    owner_id: ownerId,
    month: insert.month,
    room_id: insert.roomId,
    utility: 'electricity',
    previous: insert.previous,
    current: insert.current,
  });
  if (error) {
    stop(`creating the meter row for ${insert.month} room ${insert.roomNumber} failed: ${error.message}`);
  }
}

for (const adjustment of adjustments) {
  const { error } = await admin
    .from('adjustments')
    .delete()
    .eq('id', adjustment.id)
    .eq('property_id', propertyId);
  if (error) stop(`deleting adjustment ${adjustment.id} failed: ${error.message}`);
}

for (const bill of extraBills) {
  const { error } = await admin
    .from('bills')
    .delete()
    .eq('id', bill.id)
    .eq('property_id', propertyId);
  if (error) stop(`deleting ${bill.month} ${bill.room_id} failed: ${error.message}`);
}

const billIds = new Map<string, string>();
for (const change of billChanges) {
  if (change.kind !== 'create') continue;
  const target = change.target!;
  const { data, error } = await admin
    .from('bills')
    .insert({
      property_id: propertyId,
      owner_id: ownerId,
      month: target.month,
      room_id: target.roomId,
      tenant_id: target.tenantId,
      lines: target.lines,
      utilities_total: target.utilitiesTotal,
      total: target.total,
      paper_ref: target.paperRef,
      status: target.status,
      paid_amount: target.paidAmount,
    })
    .select('id')
    .single();
  if (error) stop(`creating ${change.key} failed: ${error.message}`);
  billIds.set(change.key, data.id as string);
}

for (const change of billChanges) {
  if (change.kind !== 'update') continue;
  const target = change.target!;
  const { error } = await admin
    .from('bills')
    .update({
      tenant_id: target.tenantId,
      lines: target.lines,
      utilities_total: target.utilitiesTotal,
      total: target.total,
      paper_ref: target.paperRef,
      status: target.status,
      paid_amount: target.paidAmount,
    })
    .eq('id', change.existing!.id)
    .eq('property_id', propertyId);
  if (error) stop(`updating ${change.key} failed: ${error.message}`);
}

for (const change of ledgerChanges) {
  const billId = change.billId ?? billIds.get(change.key) ?? null;
  if (!billId) stop(`ledger ${change.key}: the bill id is unknown`);
  const { error: deleteError } = await admin
    .from('ledger_entries')
    .delete()
    .eq('bill_id', billId)
    .eq('property_id', propertyId);
  if (deleteError) stop(`ledger ${change.key} delete failed: ${deleteError.message}`);
  if (!change.desired) continue;
  const { error: insertError } = await admin.from('ledger_entries').insert({
    property_id: propertyId,
    owner_id: ownerId,
    bill_id: billId,
    tenant_id: change.target.tenantId,
    month: change.target.month,
    amount: change.desired.amount,
    paid_at: change.desired.paidAt,
    method: change.desired.method,
    note: change.desired.note,
  });
  if (insertError) stop(`ledger ${change.key} insert failed: ${insertError.message}`);
}

console.log(`APPLIED — ${changeCount} change(s) written.`);
