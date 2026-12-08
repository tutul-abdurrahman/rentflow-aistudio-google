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
 * through PostgREST (`from().select().eq()…`) and RPCs (`rpc(fn, args)`).
 * This double supports both surfaces so the Supabase repository can be
 * exercised and compared with the in-memory repository without a database.
 */

type Row = Record<string, unknown>;

interface FakeResponse {
  data: unknown;
  error: { message: string; code?: string } | null;
  count?: number | null;
}

type Operation = 'insert' | 'update' | 'delete';

interface ScriptedFailure {
  operation: Operation;
  when: 'before' | 'after';
  message: string;
}

interface TableState {
  rows: Row[];
  counter: number;
  failures: ScriptedFailure[];
  pinnedId: string | null;
}

interface Filter {
  column: string;
  op: 'eq' | 'in' | 'is' | 'lt';
  value: unknown;
}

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

  lt(column: string, value: unknown): FakeQuery {
    this.filters.push({ column, op: 'lt', value });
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
      if (filter.op === 'lt') return String(value ?? '') < String(filter.value ?? '');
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
      if (this.table === 'properties') {
        if (row.approval_status === undefined) row.approval_status = 'pending';
        if (row.plan_name === undefined) row.plan_name = 'free';
        if (row.room_limit === undefined) row.room_limit = 5;
        if (row.subscription_status === undefined) row.subscription_status = 'trial';
      }
      state.rows.push(row);
      inserted.push(row);
      if (this.table === 'properties') {
        this.db.table('property_members').rows.push({
          id: `pm-${row.id}-${row.owner_id}`,
          property_id: row.id,
          user_id: row.owner_id,
          role: 'owner',
          status: 'active',
          created_at: row.created_at,
        });
      }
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
  readonly rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];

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

  executeRpc(fn: string, args: Record<string, unknown>): FakeResponse {
    this.rpcCalls.push({ fn, args });
    if (fn === 'rpc_record_payment') {
      const bills = this.table('bills').rows;
      const bill = bills.find(
        (b) => b.id === args.p_bill_id && b.property_id === args.p_property_id,
      );
      if (!bill) return { data: null, error: { message: 'BILL_NOT_FOUND' } };
      const ledState = this.table('ledger_entries');
      const entry: Row = {
        id: `ledger_entries-${(ledState.counter += 1)}`,
        property_id: args.p_property_id,
        owner_id: bill.owner_id,
        bill_id: bill.id,
        tenant_id: bill.tenant_id,
        month: bill.month,
        amount: args.p_amount,
        paid_at: args.p_paid_at,
        method: args.p_method ?? null,
        note: args.p_note ?? null,
        voided_at: null,
        voided_by: null,
        void_reason: null,
        created_at: new Date().toISOString(),
      };
      ledState.rows.push(entry);
      const paid = ledState.rows
        .filter((r) => r.bill_id === bill.id && !r.voided_at)
        .reduce((s, r) => s + Number(r.amount), 0);
      bill.paid_amount = paid;
      bill.status = paid >= Number(bill.total) ? 'paid' : paid > 0 ? 'partial' : 'due';
      this.table('audit_logs').rows.push({
        id: `audit-${this.table('audit_logs').rows.length + 1}`,
        property_id: args.p_property_id,
        actor_id: OWNER_ID,
        action: 'payment.record',
        entity_type: 'ledger_entry',
        entity_id: entry.id,
        detail: { amount: args.p_amount },
        created_at: new Date().toISOString(),
      });
      return { data: entry, error: null };
    }

    if (fn === 'rpc_void_payment') {
      const ledState = this.table('ledger_entries');
      const entry = ledState.rows.find(
        (r) => r.id === args.p_ledger_id && r.property_id === args.p_property_id,
      );
      if (!entry) return { data: null, error: { message: 'LEDGER_NOT_FOUND' } };
      entry.voided_at = new Date().toISOString();
      entry.voided_by = OWNER_ID;
      entry.void_reason = args.p_reason;
      const bill = this.table('bills').rows.find((b) => b.id === entry.bill_id);
      if (bill) {
        const paid = ledState.rows
          .filter((r) => r.bill_id === bill.id && !r.voided_at)
          .reduce((s, r) => s + Number(r.amount), 0);
        bill.paid_amount = paid;
        bill.status = paid >= Number(bill.total) ? 'paid' : paid > 0 ? 'partial' : 'due';
      }
      return { data: null, error: null };
    }

    if (fn === 'rpc_unlock_month_bills') {
      const bills = this.table('bills');
      const monthBills = bills.rows.filter(
        (b) => b.property_id === args.p_property_id && b.month === args.p_month,
      );
      const ids = new Set(monthBills.map((b) => b.id));
      const hasPayments =
        monthBills.some((b) => Number(b.paid_amount) > 0) ||
        this.table('ledger_entries').rows.some(
          (l) => ids.has(l.bill_id) && !l.voided_at,
        );
      if (hasPayments) return { data: null, error: { message: 'MONTH_HAS_PAYMENTS' } };
      bills.rows = bills.rows.filter(
        (b) => !(b.property_id === args.p_property_id && b.month === args.p_month),
      );
      return { data: null, error: null };
    }

    if (fn === 'rpc_delete_vacant_room') {
      const rooms = this.table('rooms');
      const room = rooms.rows.find(
        (r) => r.id === args.p_room_id && r.property_id === args.p_property_id,
      );
      if (!room) return { data: null, error: { message: 'ROOM_NOT_FOUND' } };
      const occupied = this.table('tenants').rows.some(
        (t) =>
          t.property_id === args.p_property_id &&
          t.room_id === args.p_room_id &&
          t.status === 'active',
      );
      if (occupied) return { data: null, error: { message: 'ROOM_OCCUPIED' } };
      const hasHist =
        this.table('bills').rows.some((b) => b.room_id === args.p_room_id) ||
        this.table('adjustments').rows.some((a) => a.room_id === args.p_room_id);
      if (hasHist) return { data: null, error: { message: 'ROOM_HAS_HISTORY' } };
      rooms.rows = rooms.rows.filter((r) => r.id !== args.p_room_id);
      return { data: null, error: null };
    }

    if (fn === 'rpc_accept_property_invite') {
      const inv = this.table('property_invites').rows.find(
        (i) => i.token === args.p_token,
      );
      if (!inv) return { data: null, error: { message: 'INVITE_NOT_FOUND' } };
      if (inv.status !== 'pending') return { data: null, error: { message: 'INVITE_NOT_PENDING' } };
      inv.status = 'accepted';
      this.table('property_members').rows.push({
        id: `pm-inv-${inv.id}`,
        property_id: inv.property_id,
        user_id: OWNER_ID,
        role: inv.role,
        status: 'active',
        created_at: new Date().toISOString(),
      });
      return { data: inv.property_id, error: null };
    }

    if (fn === 'rpc_admin_review_property') {
      const prop = this.table('properties').rows.find(
        (p) => p.id === args.p_property_id,
      );
      if (!prop) return { data: null, error: { message: 'PROPERTY_NOT_FOUND' } };
      prop.approval_status = args.p_approval_status;
      prop.plan_name = args.p_plan_name;
      prop.room_limit = args.p_room_limit;
      prop.subscription_status = args.p_subscription_status;
      prop.subscription_ends_at = args.p_subscription_ends_at ?? null;
      prop.rejection_reason = args.p_rejection_reason ?? null;
      return { data: prop, error: null };
    }

    if (fn === 'rpc_update_member') {
      const member = this.table('property_members').rows.find(
        (m) => m.id === args.p_member_id && m.property_id === args.p_property_id,
      );
      if (!member) return { data: null, error: { message: 'MEMBER_NOT_FOUND' } };
      const nextRole = args.p_role || member.role;
      if (member.role === 'owner' && nextRole !== 'owner') {
        const hasOtherOwner = this.table('property_members').rows.some(
          (m) =>
            m.property_id === args.p_property_id &&
            m.id !== member.id &&
            m.role === 'owner' &&
            m.status === 'active',
        );
        if (!hasOtherOwner) {
          return { data: null, error: { message: 'LAST_OWNER_REQUIRED' } };
        }
      }
      member.role = nextRole;
      if (args.p_name !== null && args.p_name !== undefined) {
        member.display_name = String(args.p_name).trim();
      }
      return { data: null, error: null };
    }

    if (fn === 'rpc_admin_list_users') {
      const profiles = this.table('profiles').rows;
      const admins = new Set(
        this.table('platform_admins').rows.map((r) => String(r.user_id)),
      );
      const props = this.table('properties').rows;
      const members = this.table('property_members').rows;
      const rows = profiles.map((p) => {
        const uid = String(p.id);
        const userMembers = members.filter((m) => m.user_id === uid);
        const memberships = userMembers.map((m) => {
          const prop = props.find((pr) => pr.id === m.property_id);
          return {
            member_id: m.id,
            property_id: m.property_id,
            property_name: prop?.name ?? '',
            role: m.role,
            status: m.status,
          };
        });
        const activePropIds = new Set<string>();
        for (const pr of props) {
          if (pr.owner_id === uid) activePropIds.add(String(pr.id));
        }
        for (const m of userMembers) {
          if (m.status === 'active') activePropIds.add(String(m.property_id));
        }
        return {
          id: uid,
          email: p.email ?? '',
          owner_name: p.owner_name ?? '',
          phone: p.phone ?? '',
          language: p.language ?? 'en',
          created_at: p.created_at,
          is_admin: admins.has(uid),
          property_count: activePropIds.size,
          memberships,
        };
      });
      return { data: rows, error: null };
    }

    if (fn === 'rpc_admin_update_user') {
      const uid = String(args.p_user_id);
      const profile = this.table('profiles').rows.find((p) => p.id === uid);
      if (!profile) return { data: null, error: { message: 'USER_NOT_FOUND' } };
      const admins = this.table('platform_admins');
      const currentlyAdmin = admins.rows.some((a) => a.user_id === uid);
      if (!args.p_is_admin && currentlyAdmin) {
        const otherAdmins = admins.rows.filter((a) => a.user_id !== uid);
        if (otherAdmins.length === 0) {
          return { data: null, error: { message: 'LAST_ADMIN_REQUIRED' } };
        }
      }
      profile.owner_name = String(args.p_owner_name ?? profile.owner_name);
      profile.phone = String(args.p_phone ?? profile.phone);
      profile.language = String(args.p_language ?? profile.language);
      if (args.p_is_admin) {
        if (!currentlyAdmin) {
          admins.rows.push({
            user_id: uid,
            email: profile.email,
            created_at: new Date().toISOString(),
          });
        }
      } else {
        admins.rows = admins.rows.filter((a) => a.user_id !== uid);
      }
      return { data: null, error: null };
    }

    if (fn === 'rpc_admin_manage_membership') {
      const uid = String(args.p_user_id);
      const pid = String(args.p_property_id);
      const role = String(args.p_role);
      const status = String(args.p_status);
      const remove = Boolean(args.p_remove);
      const prop = this.table('properties').rows.find((p) => p.id === pid);
      if (!prop) return { data: null, error: { message: 'PROPERTY_NOT_FOUND' } };
      const profile = this.table('profiles').rows.find((p) => p.id === uid);
      if (!profile) return { data: null, error: { message: 'USER_NOT_FOUND' } };

      const members = this.table('property_members');
      const existing = members.rows.find(
        (m) => m.property_id === pid && m.user_id === uid,
      );
      const losingOwner =
        ((existing && existing.role === 'owner' && existing.status === 'active') ||
          prop.owner_id === uid) &&
        (remove || role !== 'owner' || status !== 'active');

      if (losingOwner) {
        const otherOwner = members.rows.find(
          (m) =>
            m.property_id === pid &&
            m.user_id !== uid &&
            m.role === 'owner' &&
            m.status === 'active',
        );
        if (!otherOwner) {
          return { data: null, error: { message: 'LAST_OWNER_REQUIRED' } };
        }
        if (prop.owner_id === uid) {
          prop.owner_id = otherOwner.user_id;
        }
      }

      if (remove) {
        members.rows = members.rows.filter(
          (m) => !(m.property_id === pid && m.user_id === uid),
        );
      } else if (existing) {
        existing.role = role;
        existing.status = status;
      } else {
        members.rows.push({
          id: `pm-${pid}-${uid}`,
          property_id: pid,
          user_id: uid,
          role,
          display_name: profile.owner_name ?? '',
          status,
          created_at: new Date().toISOString(),
        });
      }
      return { data: null, error: null };
    }

    if (fn === 'rpc_admin_create_property') {
      const ownerId = String(args.p_owner_id);
      const profile = this.table('profiles').rows.find((p) => p.id === ownerId);
      if (!profile) return { data: null, error: { message: 'USER_NOT_FOUND' } };
      const propsState = this.table('properties');
      const createdAt = new Date().toISOString();
      const id = `properties-${(propsState.counter += 1)}`;
      const prop: Row = {
        id,
        owner_id: ownerId,
        name: args.p_name,
        address: args.p_address ?? '',
        owner_name: profile.owner_name ?? '',
        owner_phone: args.p_owner_phone || profile.phone || '',
        electricity_rate: 0,
        waste_fee: 0,
        water_split_rule: 'occupied_plus_one',
        water_fixed_fee: 0,
        extra_charges: [],
        payment_receipt_enabled: true,
        mid_month_rule: 'day_wise',
        plan_name: args.p_plan_name,
        room_limit: args.p_room_limit,
        approval_status: args.p_approval_status,
        subscription_status: args.p_subscription_status,
        subscription_ends_at: args.p_subscription_ends_at ?? null,
        created_at: createdAt,
      };
      propsState.rows.push(prop);
      this.table('property_members').rows.push({
        id: `pm-${id}-${ownerId}`,
        property_id: id,
        user_id: ownerId,
        role: 'owner',
        display_name: profile.owner_name ?? '',
        status: 'active',
        created_at: createdAt,
      });
      return { data: prop, error: null };
    }

    return { data: null, error: { message: `UNKNOWN_RPC:${fn}` } };
  }
}

const OWNER_ID = 'owner-1';

/** The §9 demo dataset as Postgres rows (snake_case, one table per entry). */
function demoRows(): Record<string, Row[]> {
  const state = buildDemoState();
  const property = state.property;
  return {
    profiles: [
      {
        id: OWNER_ID,
        email: 'owner@rentflow.local',
        owner_name: property.ownerName,
        phone: property.ownerPhone,
        language: 'bn',
        created_at: property.createdAt,
      },
    ],
    platform_admins: [
      {
        user_id: OWNER_ID,
        email: 'owner@rentflow.local',
        created_at: property.createdAt,
      },
    ],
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
        water_fixed_fee: property.waterFixedFee,
        extra_charges: property.extraCharges,
        payment_receipt_enabled: property.paymentReceiptEnabled,
        mid_month_rule: property.midMonthRule,
        approval_status: property.approvalStatus,
        plan_name: property.planName,
        room_limit: property.roomLimit,
        subscription_status: property.subscriptionStatus,
        created_at: property.createdAt,
      },
    ],
    property_members: [
      {
        id: `pm-${property.id}-${OWNER_ID}`,
        property_id: property.id,
        user_id: OWNER_ID,
        role: 'owner',
        status: 'active',
        created_at: property.createdAt,
      },
    ],
    property_invites: [],
    audit_logs: [],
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
      deposit_amount: tenant.depositAmount,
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
      voided_at: null,
      voided_by: null,
      void_reason: null,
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
        is_reset: false,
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
        is_reset: false,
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
    async rpc(fn: string, args: Record<string, unknown>) {
      return db.executeRpc(fn, args);
    },
    auth: {
      async getUser() {
        return { data: { user: { id: OWNER_ID, email: 'owner@rentflow.local' } }, error: null };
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

describe('Supabase repository — the dashboard ledger filter', () => {
  it('counts a collection made in a later month than its bill, in the month it was made', async () => {
    const { repo } = fakeSupabase();
    const memory = await memoryRepository();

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

describe('Supabase repository — Enterprise RPCs, multi-property, RBAC & admin', () => {
  it('routes recordPayment, voidPayment, unlockMonthBills, deleteRoom, acceptInvite, and adminReviewProperty through RPCs', async () => {
    const { db, repo } = fakeSupabase();

    // 1. recordPayment & voidPayment via RPC
    const led = await repo.recordPayment({
      billId: '2026-08-105',
      amount: 14750,
      paidAt: '2026-08-22',
      method: 'cash',
    });
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_record_payment');
    expect((await repo.getBill('2026-08-105'))?.status).toBe('paid');

    // unlockMonthBills must fail with MONTH_HAS_PAYMENTS
    await expect(repo.unlockMonthBills(DEMO_MONTH)).rejects.toThrow('MONTH_HAS_PAYMENTS');

    await repo.voidPayment(led.id, 'ভুল এন্ট্রি');
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_void_payment');
    expect((await repo.getBill('2026-08-105'))?.paidAmount).toBe(0);

    // 2. deleteRoom via RPC rejects occupied rooms, rooms with history, and deletes clean rooms
    await expect(repo.deleteRoom('room-102')).rejects.toThrow('ROOM_OCCUPIED');
    await repo.moveOut('tenant-rahat', { date: '2026-09-30', resolution: 'hold' });
    await expect(repo.deleteRoom('room-102')).rejects.toThrow('ROOM_HAS_HISTORY');
    const newRoom = await repo.addRoom({ number: '108', rent: 7500 });
    await repo.deleteRoom(newRoom.id);
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_delete_vacant_room');

    // 3. multi-property & admin review
    const second = await repo.createProperty({ name: 'নতুন প্রোপার্টি', address: 'ধানমন্ডি' });
    expect(second.approvalStatus).toBe('pending');
    expect(repo.getActivePropertyId()).toBe(second.id);

    expect(await repo.isPlatformAdmin()).toBe(true);
    const reviewed = await repo.adminReviewProperty({
      propertyId: second.id,
      approvalStatus: 'approved',
      planName: 'pro',
      roomLimit: 20,
      subscriptionStatus: 'active',
    });
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_admin_review_property');
    expect(reviewed.approvalStatus).toBe('approved');
    expect(reviewed.roomLimit).toBe(20);

    // 4. invite & acceptInvite via RPC
    const invite = await repo.inviteMember({ email: 'care@example.com', role: 'caretaker' });
    const acceptedPropId = await repo.acceptInvite(invite.token);
    expect(acceptedPropId).toBe(second.id);
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_accept_property_invite');

    // 5. resetContext clears active property
    repo.resetContext();
    expect(repo.getActivePropertyId()).toBeNull();
  });

  it('supports profile language persistence and audit log reads', async () => {
    const { repo } = fakeSupabase();
    expect(await repo.getProfileLanguage()).toBe('bn');
    await repo.updateProfileLanguage('en');
    expect(await repo.getProfileLanguage()).toBe('en');

    await repo.recordPayment({
      billId: '2026-08-105',
      amount: 500,
      paidAt: '2026-08-25',
    });
    const logs = await repo.listAuditLogs(10);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].action).toBe('payment.record');
    expect((await repo.adminListAllProperties()).length).toBe(1);
    expect((await repo.adminListUsers()).length).toBe(1);

    const members = await repo.listMembers();
    expect(members.length).toBe(1);
    await expect(
      repo.updateMember(members[0].id, { name: 'রোকেয়া বেগম', role: 'manager' }),
    ).rejects.toThrow('LAST_OWNER_REQUIRED');
    await repo.updateMember(members[0].id, { name: 'রোকেয়া বেগম', role: 'owner' });
    expect((await repo.listMembers())[0].name).toBe('রোকেয়া বেগম');
  });

  it('routes admin user/membership/property RPCs, building plan, owner invites, and surfaces ADMIN_EDGE_FN_UNAVAILABLE', async () => {
    const { db, repo } = fakeSupabase();

    // Seed a second user profile in FakeDatabase
    db.table('profiles').rows.push({
      id: 'user-2',
      email: 'staff@example.com',
      owner_name: 'কামাল উদ্দিন',
      phone: '01712000111',
      language: 'en',
      created_at: '2026-08-01T00:00:00.000Z',
    });

    const listed = await repo.adminListUsers();
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_admin_list_users');
    expect(listed).toHaveLength(2);
    const ownerSummary = listed.find((u) => u.id === OWNER_ID)!;
    expect(ownerSummary.isAdmin).toBe(true);
    expect(ownerSummary.memberships).toHaveLength(1);
    expect(ownerSummary.memberships[0].role).toBe('owner');

    // LAST_ADMIN_REQUIRED when removing last admin
    await expect(
      repo.adminUpdateUser({
        userId: OWNER_ID,
        ownerName: ownerSummary.ownerName,
        phone: ownerSummary.phone,
        language: 'en',
        isAdmin: false,
      }),
    ).rejects.toThrow('LAST_ADMIN_REQUIRED');

    // Update second user and promote to admin
    await repo.adminUpdateUser({
      userId: 'user-2',
      ownerName: 'কামাল হোসেন',
      phone: '01712999888',
      language: 'bn',
      isAdmin: true,
    });
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_admin_update_user');

    // Create property for user-2 with building plan
    const createdProp = await repo.adminCreateProperty({
      ownerId: 'user-2',
      name: 'গুলশান ভবন',
      address: 'গুলশান-২',
      planName: 'building',
      roomLimit: 15,
      approvalStatus: 'approved',
      subscriptionStatus: 'active',
    });
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_admin_create_property');
    expect(createdProp.planName).toBe('building');

    // Manage membership: add OWNER_ID as manager, then remove
    await repo.adminManageMembership({
      userId: OWNER_ID,
      propertyId: createdProp.id,
      role: 'manager',
      status: 'active',
    });
    expect(db.rpcCalls.at(-1)?.fn).toBe('rpc_admin_manage_membership');

    await expect(
      repo.adminManageMembership({
        userId: 'user-2',
        propertyId: createdProp.id,
        role: 'manager',
        status: 'active',
      }),
    ).rejects.toThrow('LAST_OWNER_REQUIRED');

    // Invite with 'owner' role directly via property_invites without Edge Function
    const inviteRes = await repo.adminCreateOrInviteUser({
      mode: 'invite',
      email: 'new-owner@example.com',
      role: 'owner',
      newProperty: {
        name: 'উত্তরা অ্যাপার্টমেন্ট',
        planName: 'building',
        roomLimit: 10,
      },
    });
    expect(inviteRes.propertyId).toBeTruthy();
    expect(inviteRes.invite?.role).toBe('owner');
    expect(inviteRes.emailSent).toBe(false);

    // mode: 'create' without Edge Function surfaces ADMIN_EDGE_FN_UNAVAILABLE
    await expect(
      repo.adminCreateOrInviteUser({
        mode: 'create',
        email: 'direct@example.com',
        password: 'Password123!',
      }),
    ).rejects.toThrow('ADMIN_EDGE_FN_UNAVAILABLE');
  });
});
