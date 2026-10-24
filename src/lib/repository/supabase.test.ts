import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseRepository } from './supabase';
import { createMemoryRepository } from './memory';
import { buildDemoState, DEMO_MONTH } from '../seed/demo';
import type { RentFlowRepository } from './types';

/**
 * RentFlow — Supabase repository tests.
 *
 * The production backend is Postgres, but the repository only talks to it
 * through a small PostgREST-shaped surface (`from().select().eq()…`). This
 * file is a double for that surface: an in-memory table store with the same
 * query builder, so the Supabase repository can be exercised — and compared
 * with the in-memory repository, which is the reference implementation —
 * without a database.
 *
 * A scripted failure (`failNext`) stands in for a dropped connection or a
 * rejected write.
 */

type Row = Record<string, unknown>;

interface FakeResponse {
  data: unknown;
  error: { message: string } | null;
  count?: number | null;
}

type Operation = 'insert' | 'update' | 'delete';

interface ScriptedFailure {
  operation: Operation;
  /** 'before' = nothing is written, 'after' = written but the call reports an error */
  when: 'before' | 'after';
  message: string;
}

interface TableState {
  rows: Row[];
  counter: number;
  failures: ScriptedFailure[];
  /** a pinned id for every insert into this table (a retried write that reused the id) */
  pinnedId: string | null;
}

interface Filter {
  column: string;
  op: 'eq' | 'in' | 'is';
  value: unknown;
}

/** Postgres would compare the values; a string and a number must still match. */
function valuesEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (left === null || left === undefined || right === null || right === undefined) {
    return false;
  }
  const a = Number(left);
  const b = Number(right);
  if (Number.isFinite(a) && Number.isFinite(b)) return a === b;
  return false;
}

class FakeQuery implements PromiseLike<FakeResponse> {
  private readonly db: FakeDatabase;
  private readonly table: string;
  private mode: 'select' | Operation = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Filter[] = [];
  private orderColumn: string | null = null;
  private orderAscending = true;
  private limitCount: number | null = null;
  private singleMode: 'one' | 'maybe' | null = null;
  private returnRows = false;
  private columns: string | null = null;
  private headOnly = false;

  constructor(db: FakeDatabase, table: string) {
    this.db = db;
    this.table = table;
  }

  select(
    columns?: string,
    options?: { count?: string; head?: boolean },
  ): FakeQuery {
    this.returnRows = true;
    if (typeof columns === 'string') this.columns = columns;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(payload: Row | Row[]): FakeQuery {
    this.mode = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): FakeQuery {
    this.mode = 'update';
    this.payload = payload;
    return this;
  }

  delete(): FakeQuery {
    this.mode = 'delete';
    return this;
  }

  eq(column: string, value: unknown): FakeQuery {
    this.filters.push({ column, op: 'eq', value });
    return this;
  }

  in(column: string, values: unknown[]): FakeQuery {
    this.filters.push({ column, op: 'in', value: values });
    return this;
  }

  is(column: string, value: unknown): FakeQuery {
    this.filters.push({ column, op: 'is', value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): FakeQuery {
    this.orderColumn = column;
    this.orderAscending = options?.ascending ?? true;
    return this;
  }

  limit(count: number): FakeQuery {
    this.limitCount = count;
    return this;
  }

  maybeSingle(): FakeQuery {
    this.singleMode = 'maybe';
    return this;
  }

  single(): FakeQuery {
    this.singleMode = 'one';
    return this;
  }

  then<T1 = FakeResponse, T2 = never>(
    onfulfilled?: ((value: FakeResponse) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve()
      .then(() => this.execute())
      .then(onfulfilled, onrejected);
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => {
      const value = row[filter.column];
      if (filter.op === 'eq') return valuesEqual(value, filter.value);
      if (filter.op === 'is') return (value ?? null) === (filter.value ?? null);
      return (
        Array.isArray(filter.value) &&
        filter.value.some((item) => valuesEqual(value, item))
      );
    });
  }

  private project(row: Row): Row {
    if (!this.columns || this.columns === '*') return row;
    const wanted = this.columns
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const out: Row = {};
    for (const column of wanted) out[column] = row[column];
    return out;
  }

  private takeFailure(operation: Operation): ScriptedFailure | undefined {
    const state = this.db.table(this.table);
    const index = state.failures.findIndex(
      (failure) => failure.operation === operation,
    );
    if (index === -1) return undefined;
    return state.failures.splice(index, 1)[0];
  }

  private execute(): FakeResponse {
    if (this.mode === 'insert') return this.executeInsert();
    if (this.mode === 'update') return this.executeUpdate();
    if (this.mode === 'delete') return this.executeDelete();
    return this.executeSelect();
  }

  private executeSelect(): FakeResponse {
    const state = this.db.table(this.table);
    let rows = state.rows.filter((row) => this.matches(row));
    if (this.orderColumn) {
      const column = this.orderColumn;
      const ascending = this.orderAscending;
      rows = rows.slice().sort((left, right) => {
        const a = left[column];
        const b = right[column];
        if (a === b) return 0;
        if (a === null || a === undefined) return 1;
        if (b === null || b === undefined) return -1;
        const result = String(a).localeCompare(String(b));
        return ascending ? result : -result;
      });
    }
    if (this.limitCount !== null) rows = rows.slice(0, this.limitCount);
    if (this.headOnly) return { data: null, error: null, count: rows.length };
    if (this.singleMode === 'one') {
      if (rows.length !== 1) {
        return { data: null, error: { message: 'expected exactly one row' } };
      }
      return { data: this.project(rows[0]), error: null };
    }
    if (this.singleMode === 'maybe') {
      if (rows.length > 1) {
        return { data: null, error: { message: 'expected at most one row' } };
      }
      return { data: rows.length ? this.project(rows[0]) : null, error: null };
    }
    return { data: rows.map((row) => this.project(row)), error: null };
  }

  private executeInsert(): FakeResponse {
    const state = this.db.table(this.table);
    const failure = this.takeFailure('insert');
    if (failure && failure.when === 'before') {
      return { data: null, error: { message: failure.message } };
    }
    const items = Array.isArray(this.payload)
      ? this.payload
      : [this.payload ?? {}];
    const inserted: Row[] = [];
    for (const item of items) {
      const row: Row = { ...item };
      if (row.id === undefined) {
        row.id = state.pinnedId ?? `${this.table}-${(state.counter += 1)}`;
      }
      if (row.created_at === undefined) {
        row.created_at = new Date().toISOString();
      }
      state.rows.push(row);
      inserted.push(row);
    }
    if (failure && failure.when === 'after') {
      return { data: null, error: { message: failure.message } };
    }
    const data = this.returnRows ? inserted.map((row) => this.project(row)) : null;
    if (this.singleMode) {
      return { data: data && data.length ? data[0] : null, error: null };
    }
    return { data, error: null };
  }

  private executeUpdate(): FakeResponse {
    const state = this.db.table(this.table);
    const failure = this.takeFailure('update');
    if (failure && failure.when === 'before') {
      return { data: null, error: { message: failure.message } };
    }
    const rows = state.rows.filter((row) => this.matches(row));
    for (const row of rows) Object.assign(row, this.payload ?? {});
    if (failure && failure.when === 'after') {
      return { data: null, error: { message: failure.message } };
    }
    const data = this.returnRows ? rows.map((row) => this.project(row)) : null;
    if (this.singleMode === 'one') {
      if (rows.length !== 1) {
        return { data: null, error: { message: 'expected exactly one row' } };
      }
      return { data: this.project(rows[0]), error: null };
    }
    if (this.singleMode === 'maybe') {
      return { data: rows.length ? this.project(rows[0]) : null, error: null };
    }
    return { data, error: null };
  }

  private executeDelete(): FakeResponse {
    const state = this.db.table(this.table);
    const failure = this.takeFailure('delete');
    if (failure && failure.when === 'before') {
      return { data: null, error: { message: failure.message } };
    }
    const keep: Row[] = [];
    const removed: Row[] = [];
    for (const row of state.rows) {
      if (this.matches(row)) removed.push(row);
      else keep.push(row);
    }
    state.rows = keep;
    if (failure && failure.when === 'after') {
      return { data: null, error: { message: failure.message } };
    }
    return {
      data: this.returnRows ? removed.map((row) => this.project(row)) : null,
      error: null,
    };
  }
}

class FakeDatabase {
  private readonly tables = new Map<string, TableState>();

  table(name: string): TableState {
    let state = this.tables.get(name);
    if (!state) {
      state = { rows: [], counter: 0, failures: [], pinnedId: null };
      this.tables.set(name, state);
    }
    return state;
  }

  seed(name: string, rows: Row[]): void {
    this.table(name).rows = rows.map((row) => ({ ...row }));
  }

  rows(name: string): Row[] {
    return this.table(name).rows;
  }

  failNext(
    name: string,
    operation: Operation,
    when: 'before' | 'after',
    message: string,
  ): void {
    this.table(name).failures.push({ operation, when, message });
  }

  pinId(name: string, id: string): void {
    this.table(name).pinnedId = id;
  }
}

const OWNER_ID = 'owner-1';

/** The §9 demo dataset as Postgres rows (snake_case, one table per entry). */
function demoRows(): Record<string, Row[]> {
  const state = buildDemoState();
  const property = state.property;
  return {
    properties: [
      {
        id: property.id,
        owner_id: OWNER_ID,
        name: property.name,
        address: property.address,
        owner_name: property.ownerName,
        owner_phone: property.ownerPhone,
        electricity_rate: property.electricityRate,
        waste_fee: property.wasteFee,
        water_split_rule: property.waterSplitRule,
        mid_month_rule: property.midMonthRule,
        created_at: property.createdAt,
      },
    ],
    rooms: state.rooms.map((room) => ({
      id: room.id,
      property_id: room.propertyId,
      owner_id: OWNER_ID,
      number: room.number,
      rent: room.rent,
      status: room.status,
      sort_order: room.sortOrder,
    })),
    tenants: state.tenants.map((tenant) => ({
      id: tenant.id,
      property_id: tenant.propertyId,
      owner_id: OWNER_ID,
      name: tenant.name,
      phone: tenant.phone,
      room_id: tenant.roomId,
      status: tenant.status,
      move_in_date: tenant.moveInDate,
      move_out_date: tenant.moveOutDate ?? null,
      move_out_resolution: tenant.moveOutResolution ?? null,
      move_out_note: tenant.moveOutNote ?? null,
      created_at: tenant.createdAt,
    })),
    bills: state.bills.map((bill) => ({
      id: bill.id,
      property_id: bill.propertyId,
      owner_id: OWNER_ID,
      month: bill.month,
      room_id: bill.roomId,
      tenant_id: bill.tenantId,
      lines: bill.lines,
      utilities_total: bill.utilitiesTotal,
      total: bill.total,
      paper_ref: bill.paperRef,
      status: bill.status,
      paid_amount: bill.paidAmount,
      created_at: bill.createdAt,
    })),
    ledger_entries: state.ledger.map((entry) => ({
      id: entry.id,
      property_id: entry.propertyId,
      owner_id: OWNER_ID,
      bill_id: entry.billId,
      tenant_id: entry.tenantId,
      month: entry.month,
      amount: entry.amount,
      paid_at: entry.paidAt,
      method: entry.method ?? null,
      note: entry.note ?? null,
      created_at: entry.createdAt,
    })),
    adjustments: state.adjustments.map((adjustment) => ({
      id: adjustment.id,
      property_id: adjustment.propertyId,
      owner_id: OWNER_ID,
      month: adjustment.month,
      room_id: adjustment.roomId,
      label: adjustment.label,
      amount: adjustment.amount,
      units: adjustment.units ?? null,
      note: adjustment.note ?? null,
      created_at: adjustment.createdAt,
    })),
    loans: state.loans.map((loan) => ({
      id: loan.id,
      property_id: loan.propertyId,
      owner_id: OWNER_ID,
      tenant_id: loan.tenantId,
      total_amount: loan.totalAmount,
      installment_count: loan.installmentCount,
      installment_amount: loan.installmentAmount,
      paid_installments: loan.paidInstallments,
      add_to_bill: loan.addToBill,
      status: loan.status,
      note: loan.note ?? null,
      created_at: loan.createdAt,
      cancelled_at: loan.cancelledAt ?? null,
    })),
    finance_entries: state.finance.map((entry) => ({
      id: entry.id,
      property_id: entry.propertyId,
      owner_id: OWNER_ID,
      kind: entry.kind,
      category: entry.category,
      amount: entry.amount,
      date: entry.date,
      note: entry.note ?? null,
      created_at: entry.createdAt,
    })),
    meter_readings: [...state.meterEntries.values()].flatMap((entry) => [
      ...entry.rooms.map((room) => ({
        id: `${entry.month}-${room.roomId}-electricity`,
        property_id: property.id,
        owner_id: OWNER_ID,
        month: entry.month,
        room_id: room.roomId,
        utility: 'electricity',
        previous: room.previous,
        current: room.current,
        recorded_at: `${entry.month}-01T00:00:00.000Z`,
      })),
      {
        id: `${entry.month}-building-water`,
        property_id: property.id,
        owner_id: OWNER_ID,
        month: entry.month,
        room_id: null,
        utility: 'water',
        previous: entry.water.previous,
        current: entry.water.current,
        recorded_at: `${entry.month}-01T00:00:00.000Z`,
      },
    ]),
  };
}

/** A Supabase repository backed by the fake database, seeded with §9. */
function fakeSupabase(): { db: FakeDatabase; repo: RentFlowRepository } {
  const db = new FakeDatabase();
  const rows = demoRows();
  for (const [table, tableRows] of Object.entries(rows)) db.seed(table, tableRows);
  const client = {
    from(table: string): FakeQuery {
      return new FakeQuery(db, table);
    },
    auth: {
      async getUser() {
        return { data: { user: { id: OWNER_ID } }, error: null };
      },
    },
  } as unknown as SupabaseClient;
  return { db, repo: createSupabaseRepository(client) };
}

/** The in-memory reference implementation, seeded with §9. */
async function memoryRepository(): Promise<RentFlowRepository> {
  const repo = createMemoryRepository();
  await repo.seedDemo();
  return repo;
}

const LOAN_INPUT = {
  tenantId: 'tenant-nafisa',
  totalAmount: 5000,
  installmentCount: 5,
  installmentAmount: 1000,
  addToBill: true,
};

describe('Supabase repository — the dashboard ledger filter', () => {
  it('counts a collection made in a later month than its bill, in the month it was made', async () => {
    const { repo } = fakeSupabase();
    const memory = await memoryRepository();

    // August's paper for room 105, collected in September.
    await memory.recordPayment({
      billId: '2026-08-105',
      amount: 5000,
      paidAt: '2026-09-05',
      method: 'cash',
    });
    await repo.recordPayment({
      billId: '2026-08-105',
      amount: 5000,
      paidAt: '2026-09-05',
      method: 'cash',
    });

    const september = await repo.getDashboard('2026-09');
    const memorySeptember = await memory.getDashboard('2026-09');
    expect(memorySeptember.collectedTotal).toBe(5000);
    expect(september).toEqual(memorySeptember);

    // The cash belongs to September, not to the bill's own month.
    expect((await repo.getDashboard(DEMO_MONTH)).collectedTotal).toBe(42200);
    expect((await memory.getDashboard(DEMO_MONTH)).collectedTotal).toBe(42200);
  });

  it('agrees with the in-memory backend on every dashboard number', async () => {
    const { repo } = fakeSupabase();
    const memory = await memoryRepository();

    for (const month of ['2026-07', DEMO_MONTH, '2026-09']) {
      expect(await repo.getDashboard(month)).toEqual(
        await memory.getDashboard(month),
      );
    }
  });
});

describe('Supabase repository — the loan auto rows', () => {
  it('posts one auto expense row for one loan', async () => {
    const { db, repo } = fakeSupabase();

    const loan = await repo.addLoan(LOAN_INPUT);

    const auto = db
      .rows('finance_entries')
      .filter((row) => row.note === `loan-auto:${loan.id}`);
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatchObject({ kind: 'expense', amount: 5000 });
  });

  it('does not post a second auto expense row when the same loan is written twice', async () => {
    const { db, repo } = fakeSupabase();
    // A retried write reuses the loan id — the note tag is the row's identity.
    db.pinId('loans', 'loan-pinned');

    await repo.addLoan(LOAN_INPUT);
    await repo.addLoan(LOAN_INPUT);

    const auto = db
      .rows('finance_entries')
      .filter((row) => row.note === 'loan-auto:loan-pinned');
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatchObject({ kind: 'expense', amount: 5000 });
  });

  it('throws when the auto expense row cannot be written — the error is not swallowed', async () => {
    const { db, repo } = fakeSupabase();
    db.failNext('finance_entries', 'insert', 'before', 'connection lost');

    await expect(repo.addLoan(LOAN_INPUT)).rejects.toThrow('connection lost');
    expect(
      db.rows('finance_entries').filter((row) => String(row.note).startsWith('loan-auto:')),
    ).toHaveLength(0);
  });

  it('does not post a second auto income row when an installment write is retried', async () => {
    const { db, repo } = fakeSupabase();
    // The cash row was written, but the loan update failed → the owner retries.
    db.failNext('loans', 'update', 'before', 'connection lost');

    await expect(repo.payLoanInstallment('loan-nafisa')).rejects.toThrow(
      'connection lost',
    );
    const tag = 'loan-installment-auto:loan-nafisa:3';
    expect(db.rows('finance_entries').filter((row) => row.note === tag)).toHaveLength(1);

    // The retry must not post a second ৳1,000 for the same installment.
    const paid = await repo.payLoanInstallment('loan-nafisa');
    expect(paid.paidInstallments).toBe(3);
    expect(db.rows('finance_entries').filter((row) => row.note === tag)).toHaveLength(1);
  });

  it('throws when the auto income row cannot be written, and the loan does not advance', async () => {
    const { db, repo } = fakeSupabase();
    db.failNext('finance_entries', 'insert', 'before', 'connection lost');

    await expect(repo.payLoanInstallment('loan-nafisa')).rejects.toThrow(
      'connection lost',
    );
    const loan = await repo.getLoan('loan-nafisa');
    expect(loan?.paidInstallments).toBe(2);
  });

  it('posts the same loan cash rows as the in-memory backend', async () => {
    const { repo } = fakeSupabase();
    const memory = await memoryRepository();

    await memory.addLoan(LOAN_INPUT);
    await repo.addLoan(LOAN_INPUT);
    await memory.payLoanInstallment('loan-nafisa');
    await repo.payLoanInstallment('loan-nafisa');

    const shape = (entries: { kind: string; category: string; amount: number; note?: string }[]) =>
      entries
        .filter((entry) => (entry.note ?? '').startsWith('loan'))
        .map((entry) => ({
          kind: entry.kind,
          category: entry.category,
          amount: entry.amount,
          note: (entry.note ?? '').replace(
            /(loan-auto:|loan-installment-auto:)([^:]+)/,
            '$1<loan-id>',
          ),
        }));

    expect(shape(await repo.listFinance())).toEqual(shape(await memory.listFinance()));
    expect(shape(await repo.listFinance())).toEqual([
      { kind: 'expense', category: 'লোন', amount: 5000, note: 'loan-auto:<loan-id>' },
      {
        kind: 'income',
        category: 'লোন কিস্তি',
        amount: 1000,
        // The §9 loan stands at 2 paid installments → this is number 3.
        note: 'loan-installment-auto:<loan-id>:3',
      },
    ]);

    const memoryLoan = (await memory.listLoans()).find((loan) => loan.id !== 'loan-nafisa')!;
    const supabaseLoan = (await repo.listLoans()).find((loan) => loan.id !== 'loan-nafisa')!;
    expect(supabaseLoan).toMatchObject({
      tenantId: memoryLoan.tenantId,
      totalAmount: memoryLoan.totalAmount,
      installmentCount: memoryLoan.installmentCount,
      installmentAmount: memoryLoan.installmentAmount,
      paidInstallments: memoryLoan.paidInstallments,
      status: memoryLoan.status,
    });
  });
});

describe('Supabase repository — a units adjustment', () => {
  it('stores the unit count and carries it into the bill line detail', async () => {
    const { repo } = fakeSupabase();

    const bill = await repo.adjustBill(DEMO_MONTH, 'room-102', {
      label: 'অতিরিক্ত ইউনিট',
      amount: 75,
      units: 10,
    });

    expect(bill.lines.at(-1)).toMatchObject({
      kind: 'adjustment',
      amount: 75,
      detail: 'অতিরিক্ত ইউনিট · 10 × 7.5',
    });

    const adjustments = await repo.listAdjustments(DEMO_MONTH);
    expect(adjustments.at(-1)).toMatchObject({ label: 'অতিরিক্ত ইউনিট', units: 10 });
  });

  it('stores a non-units adjustment exactly as before', async () => {
    const { repo } = fakeSupabase();

    const bill = await repo.adjustBill(DEMO_MONTH, 'room-104', {
      label: 'নতুন কল',
      amount: 500,
    });

    expect(bill.lines.at(-1)).toMatchObject({
      kind: 'adjustment',
      amount: 500,
      detail: 'নতুন কল',
    });
    const adjustments = await repo.listAdjustments(DEMO_MONTH);
    expect(adjustments.at(-1)?.units).toBeUndefined();
  });

  it('agrees with the in-memory backend on the stored detail', async () => {
    const { repo } = fakeSupabase();
    const memory = await memoryRepository();

    const supabaseBill = await repo.adjustBill(DEMO_MONTH, 'room-102', {
      label: 'অতিরিক্ত ইউনিট',
      amount: 75,
      units: 10,
    });
    const memoryBill = await memory.adjustBill(DEMO_MONTH, 'room-102', {
      label: 'অতিরিক্ত ইউনিট',
      amount: 75,
      units: 10,
    });

    expect(supabaseBill.lines.at(-1)).toEqual(memoryBill.lines.at(-1));
    expect((await repo.listAdjustments(DEMO_MONTH)).at(-1)?.units).toBe(
      (await memory.listAdjustments(DEMO_MONTH)).at(-1)?.units,
    );
  });
});
