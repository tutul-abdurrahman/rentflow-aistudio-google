/**
 * RentFlow — Supabase repository (production).
 *
 * A RentFlowRepository over a Supabase client. Multi-property & RBAC aware:
 * - Active property context comes from `setActivePropertyId`, `localStorage`,
 *   or falls back to the first active membership / owned property.
 * - `resetContext()` clears cached state on auth change.
 * - Postgres `numeric` arrives as a STRING — every money/quantity is Number()'d.
 * - snake_case rows are mapped to camelCase domain types here and nowhere else.
 * - Critical multi-step mutations (`recordPayment`, `voidPayment`,
 *   `unlockMonthBills`, `deleteRoom`, `acceptInvite`, `adminReviewProperty`)
 *   execute through atomic Postgres RPCs (`client.rpc(...)`).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  Adjustment,
  AdminUserMembership,
  AdminUserSummary,
  AuditLogEntry,
  Bill,
  BillId,
  BillLine,
  BillLineKind,
  CashflowRow,
  DashboardSnapshot,
  ExtraCharge,
  FinanceEntry,
  HistoryEvent,
  LedgerEntry,
  MeterEntry,
  MonthlyLedgerRow,
  MonthKey,
  Property,
  PropertyApprovalStatus,
  PropertyInvite,
  PropertyMember,
  PropertyPlanName,
  PropertyRole,
  Room,
  RoomId,
  SubscriptionStatus,
  Tenant,
  TenantId,
  WaterSplitRule,
} from '../types'
import type {
  AddFinanceInput,
  AddTenantInput,
  AdminCreateOrInviteUserInput,
  AdminCreateOrInviteUserResult,
  AdminCreatePropertyInput,
  AdminManageMembershipInput,
  AdminReviewPropertyInput,
  AdminUpdateUserInput,
  CreatePropertyInput,
  MoveOutInput,
  PaymentInput,
  RentFlowRepository,
} from './types'
import {
  BILL_LABELS,
  adjustmentDetail,
  buildMonthBills,
  cashflowSummary,
  dashboardSnapshot,
  toTenancies,
  type Tenancy,
} from '../engine'
import { addMonths, currentMonth } from '../view'

type Num = number | string | null | undefined

const MAX_ORDER = Number.MAX_SAFE_INTEGER
const ACTIVE_PROPERTY_KEY = 'rentflow.activePropertyId'

function num(value: Num): number {
  return value == null ? 0 : Number(value)
}

function readStoredActivePropertyId(): string | null {
  try {
    return typeof localStorage !== 'undefined'
      ? localStorage.getItem(ACTIVE_PROPERTY_KEY)
      : null
  } catch {
    return null
  }
}

function writeStoredActivePropertyId(id: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    if (id) localStorage.setItem(ACTIVE_PROPERTY_KEY, id)
    else localStorage.removeItem(ACTIVE_PROPERTY_KEY)
  } catch {
    // ignore storage errors
  }
}

function mapRpcError(error: { code?: string; message?: string }): Error {
  const msg = error.message ?? 'RPC_ERROR'
  for (const code of [
    'MONTH_HAS_PAYMENTS',
    'ROOM_LIMIT_REACHED',
    'ROOM_HAS_HISTORY',
    'ROOM_OCCUPIED',
    'ROOM_NOT_FOUND',
    'BILL_NOT_FOUND',
    'LEDGER_NOT_FOUND',
    'INVITE_NOT_FOUND',
    'INVITE_NOT_PENDING',
    'INVITE_EXPIRED',
    'EMAIL_MISMATCH',
    'FORBIDDEN',
    'PROPERTY_NOT_FOUND',
    'PROPERTY_NOT_APPROVED',
    'LAST_OWNER_REQUIRED',
    'LAST_ADMIN_REQUIRED',
    'INVALID_ROLE',
    'INVALID_STATUS',
    'INVALID_LANGUAGE',
    'MEMBER_NOT_FOUND',
    'USER_NOT_FOUND',
    'USER_EXISTS',
    'WEAK_PASSWORD',
    'EMAIL_REQUIRED',
    'ADMIN_EDGE_FN_UNAVAILABLE',
  ]) {
    if (msg.includes(code)) return new Error(code)
  }
  return error instanceof Error ? error : new Error(msg)
}

interface PropertyRow {
  id: string
  owner_id: string
  name: string
  address: string
  owner_name: string
  owner_phone: string
  electricity_rate: Num
  waste_fee: Num
  water_split_rule: string
  water_fixed_fee?: Num
  extra_charges?: unknown
  payment_receipt_enabled?: boolean
  mid_month_rule: string
  approval_status?: string
  rejection_reason?: string | null
  plan_name?: string
  room_limit?: Num
  subscription_status?: string
  subscription_ends_at?: string | null
  created_at: string
}

interface PropertyMemberRow {
  id: string
  property_id: string
  user_id: string
  role: string
  display_name?: string | null
  status: string
  created_at: string
}

interface PropertyInviteRow {
  id: string
  property_id: string
  email: string
  role: string
  token: string
  invited_by: string
  status: string
  created_at: string
  expires_at: string
}

interface AuditLogRow {
  id: string
  property_id: string | null
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  detail: unknown
  created_at: string
}

interface ProfileRow {
  id: string
  email?: string
  owner_name: string
  phone: string
  language: string
  created_at: string
}

interface RoomRow {
  id: string
  property_id: string
  number: string
  rent: Num
  status: string
  sort_order: Num
}

interface TenantRow {
  id: string
  property_id: string
  name: string
  phone: string
  room_id: string | null
  status: string
  move_in_date: string | null
  move_out_date: string | null
  move_out_resolution: string | null
  move_out_note: string | null
  deposit_amount?: Num
  nid_number?: string | null
  emergency_contact?: string | null
  created_at: string
}

interface MeterRow {
  id: string
  month: string
  room_id: string | null
  utility: string
  previous: Num
  current: Num
  is_reset?: boolean
}

interface BillRow {
  id: string
  property_id: string
  month: string
  room_id: string
  tenant_id: string
  lines: unknown
  utilities_total: Num
  total: Num
  paper_ref: string
  status: string
  paid_amount: Num
  created_at: string
}

interface LedgerRow {
  id: string
  property_id: string
  bill_id: string
  tenant_id: string
  month: string
  amount: Num
  paid_at: string
  method: string | null
  note: string | null
  voided_at?: string | null
  voided_by?: string | null
  void_reason?: string | null
  created_at: string
}

interface AdjustmentRow {
  id: string
  property_id: string
  month: string
  room_id: string
  label: string
  amount: Num
  units: Num
  note: string | null
  created_at: string
}

interface FinanceRow {
  id: string
  property_id: string
  kind: string
  category: string
  amount: Num
  date: string
  note: string | null
  created_at: string
}

interface TenantEventRow {
  id: string
  date: string
  label: string
  detail: string
  amount: Num
}

function mapLines(value: unknown): BillLine[] {
  if (!Array.isArray(value)) return []
  return value.map((raw) => {
    const line = (raw ?? {}) as Partial<BillLine>
    const mapped: BillLine = {
      kind: line.kind as BillLineKind,
      label: String(line.label ?? ''),
      amount: Number(line.amount ?? 0),
    }
    if (line.detail !== undefined) mapped.detail = String(line.detail)
    if (line.opening === true) mapped.opening = true
    return mapped
  })
}

function mapExtraCharges(value: unknown): ExtraCharge[] {
  if (!Array.isArray(value)) return []
  return value.map((raw, idx) => {
    const item = (raw ?? {}) as Partial<ExtraCharge>
    return {
      id: String(item.id ?? `extra-${idx}`),
      label: String(item.label ?? ''),
      amount: Number(item.amount ?? 0),
    }
  })
}

function mapWaterSplitRule(value: string | undefined): WaterSplitRule {
  if (
    value === 'occupied_only' ||
    value === 'fixed_per_room' ||
    value === 'none'
  ) {
    return value
  }
  return 'occupied_plus_one'
}

function mapApprovalStatus(value: string | undefined): PropertyApprovalStatus {
  if (value === 'approved' || value === 'rejected' || value === 'suspended') {
    return value
  }
  return 'pending'
}

function mapPlanName(value: string | undefined): PropertyPlanName {
  if (
    value === 'building' ||
    value === 'starter' ||
    value === 'pro' ||
    value === 'enterprise'
  ) {
    return value
  }
  return 'free'
}

function mapSubscriptionStatus(value: string | undefined): SubscriptionStatus {
  if (value === 'active' || value === 'expired' || value === 'suspended') {
    return value
  }
  return 'trial'
}

function mapProperty(row: PropertyRow): Property {
  const prop: Property = {
    id: row.id,
    name: row.name,
    address: row.address,
    ownerName: row.owner_name,
    ownerPhone: row.owner_phone,
    electricityRate: num(row.electricity_rate),
    wasteFee: num(row.waste_fee),
    waterSplitRule: mapWaterSplitRule(row.water_split_rule),
    waterFixedFee: num(row.water_fixed_fee),
    extraCharges: mapExtraCharges(row.extra_charges),
    paymentReceiptEnabled: row.payment_receipt_enabled ?? true,
    midMonthRule:
      row.mid_month_rule === 'full_month' ? 'full_month' : 'day_wise',
    approvalStatus: mapApprovalStatus(row.approval_status),
    planName: mapPlanName(row.plan_name),
    roomLimit: row.room_limit != null ? num(row.room_limit) : 5,
    subscriptionStatus: mapSubscriptionStatus(row.subscription_status),
    createdAt: row.created_at,
  }
  if (row.rejection_reason) prop.rejectionReason = row.rejection_reason
  if (row.subscription_ends_at) prop.subscriptionEndsAt = row.subscription_ends_at
  return prop
}

function mapMember(row: PropertyMemberRow): PropertyMember {
  const role: PropertyRole =
    row.role === 'manager' || row.role === 'caretaker' ? row.role : 'owner'
  const member: PropertyMember = {
    id: row.id,
    propertyId: row.property_id,
    userId: row.user_id,
    role,
    status: row.status === 'disabled' ? 'disabled' : 'active',
    createdAt: row.created_at,
  }
  if (row.display_name) member.name = row.display_name
  return member
}

function mapInvite(row: PropertyInviteRow): PropertyInvite {
  const role: PropertyRole =
    row.role === 'owner' || row.role === 'caretaker' ? row.role : 'manager'
  return {
    id: row.id,
    propertyId: row.property_id,
    email: row.email,
    role,
    token: row.token,
    invitedBy: row.invited_by,
    status:
      row.status === 'accepted' || row.status === 'revoked'
        ? row.status
        : 'pending',
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }
}

interface AdminListUserRow {
  id: string
  email: string | null
  owner_name: string | null
  phone: string | null
  language: string | null
  created_at: string
  is_admin: boolean
  property_count: Num
  memberships: unknown
}

function mapAdminMemberships(value: unknown): AdminUserMembership[] {
  if (!Array.isArray(value)) return []
  return value.map((raw) => {
    const item = (raw ?? {}) as {
      member_id?: unknown
      property_id?: unknown
      property_name?: unknown
      role?: unknown
      status?: unknown
    }
    const role: PropertyRole =
      item.role === 'owner' || item.role === 'caretaker'
        ? item.role
        : 'manager'
    return {
      memberId: String(item.member_id ?? ''),
      propertyId: String(item.property_id ?? ''),
      propertyName: String(item.property_name ?? ''),
      role,
      status: item.status === 'disabled' ? 'disabled' : 'active',
    }
  })
}

async function invokeAdminCreateUser(
  client: SupabaseClient,
  input: AdminCreateOrInviteUserInput,
): Promise<AdminCreateOrInviteUserResult> {
  const fnApi = (
    client as unknown as {
      functions?: {
        invoke: (
          name: string,
          opts: { body: unknown },
        ) => Promise<{ data: unknown; error: unknown }>
      }
    }
  ).functions
  if (!fnApi || typeof fnApi.invoke !== 'function') {
    throw new Error('ADMIN_EDGE_FN_UNAVAILABLE')
  }

  let data: unknown
  let error: unknown
  try {
    const res = await fnApi.invoke('admin-create-user', { body: input })
    data = res.data
    error = res.error
  } catch {
    throw new Error('ADMIN_EDGE_FN_UNAVAILABLE')
  }

  if (error) {
    const errObj = error as {
      message?: string
      context?: { json?: () => Promise<unknown> }
    }
    if (errObj.context && typeof errObj.context.json === 'function') {
      try {
        const body = (await errObj.context.json()) as { error?: string } | null
        if (body?.error) throw mapRpcError({ message: body.error })
      } catch (inner) {
        if (
          inner instanceof Error &&
          [
            'FORBIDDEN',
            'USER_EXISTS',
            'WEAK_PASSWORD',
            'EMAIL_REQUIRED',
            'INVALID_ROLE',
            'PROPERTY_NOT_FOUND',
          ].includes(inner.message)
        ) {
          throw inner
        }
      }
    }
    const msg = errObj.message ?? ''
    if (
      msg.includes('USER_EXISTS') ||
      msg.includes('WEAK_PASSWORD') ||
      msg.includes('FORBIDDEN') ||
      msg.includes('EMAIL_REQUIRED')
    ) {
      throw mapRpcError({ message: msg })
    }
    throw new Error('ADMIN_EDGE_FN_UNAVAILABLE')
  }

  const payload = (data ?? {}) as {
    userId?: string
    propertyId?: string
    invite?: PropertyInviteRow
    emailSent?: boolean
    error?: string
  }
  if (payload.error) throw mapRpcError({ message: payload.error })
  return {
    ...(payload.userId ? { userId: payload.userId } : {}),
    ...(payload.propertyId ? { propertyId: payload.propertyId } : {}),
    ...(payload.invite ? { invite: mapInvite(payload.invite) } : {}),
    ...(payload.emailSent !== undefined ? { emailSent: payload.emailSent } : {}),
  }
}

function mapAuditLog(row: AuditLogRow): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: row.id,
    propertyId: row.property_id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    detail:
      row.detail && typeof row.detail === 'object'
        ? (row.detail as Record<string, unknown>)
        : {},
    createdAt: row.created_at,
  }
  if (row.entity_id != null) entry.entityId = row.entity_id
  return entry
}

function mapRoom(row: RoomRow): Room {
  return {
    id: row.id,
    propertyId: row.property_id,
    number: row.number,
    rent: num(row.rent),
    status: row.status === 'occupied' ? 'occupied' : 'vacant',
    sortOrder: num(row.sort_order),
  }
}

function mapTenant(row: TenantRow): Tenant {
  const tenant: Tenant = {
    id: row.id,
    propertyId: row.property_id,
    name: row.name,
    phone: row.phone,
    roomId: row.room_id ?? null,
    status: row.status === 'archived' ? 'archived' : 'active',
    moveInDate: row.move_in_date ?? '',
    depositAmount: num(row.deposit_amount),
    createdAt: row.created_at,
  }
  if (row.move_out_date) tenant.moveOutDate = row.move_out_date
  if (row.move_out_resolution) {
    tenant.moveOutResolution = row.move_out_resolution as NonNullable<
      Tenant['moveOutResolution']
    >
  }
  if (row.move_out_note) tenant.moveOutNote = row.move_out_note
  if (row.nid_number) tenant.nidNumber = row.nid_number
  if (row.emergency_contact) tenant.emergencyContact = row.emergency_contact
  return tenant
}

function mapBill(row: BillRow): Bill {
  return {
    id: row.id,
    propertyId: row.property_id,
    month: row.month,
    roomId: row.room_id,
    tenantId: row.tenant_id,
    lines: mapLines(row.lines),
    utilitiesTotal: num(row.utilities_total),
    total: num(row.total),
    paperRef: row.paper_ref,
    status:
      row.status === 'paid'
        ? 'paid'
        : row.status === 'partial'
          ? 'partial'
          : 'due',
    paidAmount: num(row.paid_amount),
    createdAt: row.created_at,
  }
}

function mapLedger(row: LedgerRow): LedgerEntry {
  const entry: LedgerEntry = {
    id: row.id,
    propertyId: row.property_id,
    billId: row.bill_id,
    tenantId: row.tenant_id,
    month: row.month,
    amount: num(row.amount),
    paidAt: row.paid_at,
    createdAt: row.created_at,
  }
  if (row.method != null) entry.method = row.method
  if (row.note != null) entry.note = row.note
  if (row.voided_at != null) entry.voidedAt = row.voided_at
  if (row.voided_by != null) entry.voidedBy = row.voided_by
  if (row.void_reason != null) entry.voidReason = row.void_reason
  return entry
}

function mapAdjustment(row: AdjustmentRow): Adjustment {
  const adjustment: Adjustment = {
    id: row.id,
    propertyId: row.property_id,
    month: row.month,
    roomId: row.room_id,
    label: row.label,
    amount: num(row.amount),
    createdAt: row.created_at,
  }
  if (row.units != null) adjustment.units = num(row.units)
  if (row.note != null) adjustment.note = row.note
  return adjustment
}

function mapFinance(row: FinanceRow): FinanceEntry {
  const entry: FinanceEntry = {
    id: row.id,
    propertyId: row.property_id,
    kind: row.kind === 'income' ? 'income' : 'expense',
    category: row.category,
    amount: num(row.amount),
    date: row.date,
    createdAt: row.created_at,
  }
  if (row.note != null) entry.note = row.note
  return entry
}

function sortRooms(rooms: Room[]): Room[] {
  return rooms
    .slice()
    .sort(
      (a, b) => a.sortOrder - b.sortOrder || a.number.localeCompare(b.number),
    )
}

function billStatus(paid: number, total: number): 'due' | 'partial' | 'paid' {
  return paid >= total ? 'paid' : paid > 0 ? 'partial' : 'due'
}

export function createSupabaseRepository(
  client: SupabaseClient,
): RentFlowRepository {
  interface PropertyContext {
    id: string
    ownerId: string
  }

  let selectedPropertyId: string | null = readStoredActivePropertyId()
  let cachedContext: PropertyContext | null = null

  async function maybeAuthUserId(): Promise<string | null> {
    const { data, error } = await client.auth.getUser()
    if (error || !data.user) return null
    return data.user.id
  }

  async function maybePropertyContext(): Promise<PropertyContext | null> {
    if (cachedContext && (!selectedPropertyId || cachedContext.id === selectedPropertyId)) {
      return cachedContext
    }

    const userId = await maybeAuthUserId()
    if (!userId) return null

    const [propsRes, memRes] = await Promise.all([
      client
        .from('properties')
        .select('id, owner_id')
        .order('created_at', { ascending: true }),
      client
        .from('property_members')
        .select('property_id')
        .eq('user_id', userId)
        .eq('status', 'active'),
    ])
    if (propsRes.error) throw propsRes.error
    if (memRes.error) throw memRes.error

    const memberPropIds = new Set(
      ((memRes.data ?? []) as { property_id: string }[]).map((r) => r.property_id),
    )
    const myProps = ((propsRes.data ?? []) as { id: string; owner_id: string }[]).filter(
      (r) => r.owner_id === userId || memberPropIds.has(r.id),
    )

    if (myProps.length === 0) {
      if (selectedPropertyId) {
        selectedPropertyId = null
        writeStoredActivePropertyId(null)
      }
      return null
    }

    if (selectedPropertyId) {
      const matched = myProps.find((r) => r.id === selectedPropertyId)
      if (matched) {
        cachedContext = { id: matched.id, ownerId: matched.owner_id }
        return cachedContext
      }
      selectedPropertyId = null
      writeStoredActivePropertyId(null)
    }

    const first = myProps[0]
    cachedContext = { id: first.id, ownerId: first.owner_id }
    selectedPropertyId = cachedContext.id
    return cachedContext
  }

  async function propertyContext(): Promise<PropertyContext> {
    const context = await maybePropertyContext()
    if (!context) throw new Error('PROPERTY_NOT_FOUND')
    return context
  }

  async function authUserId(): Promise<string> {
    const { data, error } = await client.auth.getUser()
    if (error) throw error
    if (!data.user) throw new Error('NOT_AUTHENTICATED')
    return data.user.id
  }

  async function fetchProperty(): Promise<Property> {
    const existing = await maybePropertyContext()
    if (existing) {
      const { data, error } = await client
        .from('properties')
        .select('*')
        .eq('id', existing.id)
        .maybeSingle()
      if (error) throw error
      if (data) return mapProperty(data as PropertyRow)
    }
    return {
      id: '',
      createdAt: new Date().toISOString(),
      name: '',
      address: '',
      ownerName: '',
      ownerPhone: '',
      electricityRate: 0,
      wasteFee: 0,
      waterSplitRule: 'occupied_plus_one',
      waterFixedFee: 0,
      extraCharges: [],
      paymentReceiptEnabled: true,
      midMonthRule: 'day_wise',
      approvalStatus: 'pending',
      planName: 'free',
      roomLimit: 5,
      subscriptionStatus: 'trial',
    }
  }

  async function fetchRooms(): Promise<Room[]> {
    const context = await propertyContext()
    const { data, error } = await client
      .from('rooms')
      .select('*')
      .eq('property_id', context.id)
    if (error) throw error
    return sortRooms((data ?? []).map((row) => mapRoom(row as RoomRow)))
  }

  async function allPaperRefs(): Promise<string[]> {
    const context = await propertyContext()
    const { data, error } = await client
      .from('bills')
      .select('paper_ref')
      .eq('property_id', context.id)
    if (error) throw error
    return (data ?? []).map((row) => row.paper_ref as string)
  }

  /** previous ← current for every meter row of the month (engine shiftReadings). */
  async function shiftMonthReadings(month: MonthKey): Promise<void> {
    const context = await propertyContext()
    const { data, error } = await client
      .from('meter_readings')
      .select('id, current')
      .eq('property_id', context.id)
      .eq('month', month)
    if (error) throw error
    for (const row of (data ?? []) as Pick<MeterRow, 'id' | 'current'>[]) {
      const { error: updateError } = await client
        .from('meter_readings')
        .update({ previous: num(row.current), is_reset: false })
        .eq('id', row.id)
        .eq('property_id', context.id)
      if (updateError) throw updateError
    }
  }

  return {
    // ---- multi-property context & lifecycle ----
    async listMyProperties(): Promise<(Property & { role: PropertyRole })[]> {
      const userId = await maybeAuthUserId()
      if (!userId) return []
      const [propsRes, memRes] = await Promise.all([
        client
          .from('properties')
          .select('*')
          .order('created_at', { ascending: true }),
        client
          .from('property_members')
          .select('property_id, role, status')
          .eq('user_id', userId)
          .eq('status', 'active'),
      ])
      if (propsRes.error) throw propsRes.error
      if (memRes.error) throw memRes.error

      const roleByProp = new Map<string, PropertyRole>()
      for (const row of (memRes.data ?? []) as Pick<
        PropertyMemberRow,
        'property_id' | 'role'
      >[]) {
        const role: PropertyRole =
          row.role === 'manager' || row.role === 'caretaker'
            ? row.role
            : 'owner'
        roleByProp.set(row.property_id, role)
      }

      return ((propsRes.data ?? []) as PropertyRow[])
        .filter((row) => roleByProp.has(row.id) || row.owner_id === userId)
        .map((row) => ({
          ...mapProperty(row),
          role:
            roleByProp.get(row.id) ??
            (row.owner_id === userId ? 'owner' : 'caretaker'),
        }))
    },

    getActivePropertyId(): string | null {
      return selectedPropertyId
    },

    setActivePropertyId(id: string | null): void {
      selectedPropertyId = id
      cachedContext = null
      writeStoredActivePropertyId(id)
    },

    async createProperty(input: CreatePropertyInput): Promise<Property> {
      const ownerId = await authUserId()
      const { data, error } = await client
        .from('properties')
        .insert({
          owner_id: ownerId,
          name: input.name,
          address: input.address ?? '',
          owner_name: input.ownerName ?? '',
          owner_phone: input.ownerPhone ?? '',
          electricity_rate: input.electricityRate ?? 0,
          waste_fee: input.wasteFee ?? 0,
          water_split_rule: input.waterSplitRule ?? 'occupied_plus_one',
          water_fixed_fee: input.waterFixedFee ?? 0,
          mid_month_rule: input.midMonthRule ?? 'day_wise',
          approval_status: 'pending',
        })
        .select()
        .single()
      if (error) throw error
      const prop = mapProperty(data as PropertyRow)
      selectedPropertyId = prop.id
      cachedContext = { id: prop.id, ownerId }
      writeStoredActivePropertyId(prop.id)
      return prop
    },

    resetContext(): void {
      cachedContext = null
      selectedPropertyId = null
      writeStoredActivePropertyId(null)
    },

    // ---- property / settings ----
    async getProperty(): Promise<Property> {
      return fetchProperty()
    },

    async updateProperty(patch): Promise<Property> {
      const context = await maybePropertyContext()
      const values: Record<string, unknown> = {}
      if (patch.name !== undefined) values.name = patch.name
      if (patch.address !== undefined) values.address = patch.address
      if (patch.ownerName !== undefined) values.owner_name = patch.ownerName
      if (patch.ownerPhone !== undefined) values.owner_phone = patch.ownerPhone
      if (patch.electricityRate !== undefined)
        values.electricity_rate = patch.electricityRate
      if (patch.wasteFee !== undefined) values.waste_fee = patch.wasteFee
      if (patch.waterSplitRule !== undefined)
        values.water_split_rule = patch.waterSplitRule
      if (patch.waterFixedFee !== undefined)
        values.water_fixed_fee = patch.waterFixedFee
      if (patch.extraCharges !== undefined)
        values.extra_charges = patch.extraCharges
      if (patch.paymentReceiptEnabled !== undefined)
        values.payment_receipt_enabled = patch.paymentReceiptEnabled
      if (patch.midMonthRule !== undefined)
        values.mid_month_rule = patch.midMonthRule

      if (!context) {
        const ownerId = await authUserId()
        const { data, error } = await client
          .from('properties')
          .insert({ owner_id: ownerId, ...values })
          .select()
          .single()
        if (error) throw error
        const id = (data as PropertyRow).id
        cachedContext = { id, ownerId }
        selectedPropertyId = id
        writeStoredActivePropertyId(id)
        return mapProperty(data as PropertyRow)
      }

      const { data, error } = await client
        .from('properties')
        .update(values)
        .eq('id', context.id)
        .select()
        .single()
      if (error) throw error

      // Keep current user's profile & owner membership display name in sync
      if (patch.ownerName !== undefined || patch.ownerPhone !== undefined) {
        const uid = await maybeAuthUserId()
        if (uid && uid === context.ownerId) {
          const profPatch: Record<string, unknown> = {}
          if (patch.ownerName !== undefined) profPatch.owner_name = patch.ownerName
          if (patch.ownerPhone !== undefined) profPatch.phone = patch.ownerPhone
          await client.from('profiles').update(profPatch).eq('id', uid)
          if (patch.ownerName !== undefined) {
            await client
              .from('property_members')
              .update({ display_name: patch.ownerName })
              .eq('property_id', context.id)
              .eq('user_id', uid)
          }
        }
      }

      return mapProperty(data as PropertyRow)
    },

    // ---- RBAC & team ----
    async getMyRole(): Promise<PropertyRole | null> {
      const context = await maybePropertyContext()
      if (!context) return null
      const userId = await authUserId()
      const { data, error } = await client
        .from('property_members')
        .select('role, status')
        .eq('property_id', context.id)
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      if (!data) {
        return context.ownerId === userId ? 'owner' : null
      }
      if ((data as { status: string }).status !== 'active') return null
      const r = (data as { role: string }).role
      return r === 'manager' || r === 'caretaker' ? r : 'owner'
    },

    async listMembers(): Promise<PropertyMember[]> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('property_members')
        .select('*')
        .eq('property_id', context.id)
        .order('created_at', { ascending: true })
      if (error) throw error
      const rows = (data ?? []) as PropertyMemberRow[]
      const userIds = rows.map((r) => r.user_id)
      const profileById = new Map<string, ProfileRow>()
      if (userIds.length > 0) {
        const { data: profiles } = await client
          .from('profiles')
          .select('id, email, owner_name')
          .in('id', userIds)
        for (const p of (profiles ?? []) as ProfileRow[]) {
          profileById.set(p.id, p)
        }
      }
      return rows.map((row) => {
        const m = mapMember(row)
        const p = profileById.get(row.user_id)
        if (p?.email) m.email = p.email
        if (!m.name && p?.owner_name) m.name = p.owner_name
        return m
      })
    },

    async inviteMember(input): Promise<PropertyInvite> {
      const context = await propertyContext()
      const userId = await authUserId()
      const token =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const { data, error } = await client
        .from('property_invites')
        .insert({
          property_id: context.id,
          email: input.email.trim().toLowerCase(),
          role: input.role,
          token,
          invited_by: userId,
          status: 'pending',
        })
        .select()
        .single()
      if (error) throw error
      return mapInvite(data as PropertyInviteRow)
    },

    async listInvites(): Promise<PropertyInvite[]> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('property_invites')
        .select('*')
        .eq('property_id', context.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []).map((row) => mapInvite(row as PropertyInviteRow))
    },

    async revokeInvite(inviteId: string): Promise<void> {
      const context = await propertyContext()
      const { error } = await client
        .from('property_invites')
        .update({ status: 'revoked' })
        .eq('id', inviteId)
        .eq('property_id', context.id)
      if (error) throw error
    },

    async acceptInvite(token: string): Promise<string> {
      const { data, error } = await client.rpc('rpc_accept_property_invite', {
        p_token: token,
      })
      if (error) throw mapRpcError(error)
      const propertyId = String(data)
      selectedPropertyId = propertyId
      cachedContext = null
      writeStoredActivePropertyId(propertyId)
      return propertyId
    },

    async updateMemberRole(memberId: string, role: PropertyRole): Promise<void> {
      return this.updateMember(memberId, { role })
    },

    async updateMember(
      memberId: string,
      patch: { name?: string; role?: PropertyRole },
    ): Promise<void> {
      const context = await propertyContext()
      const { error } = await client.rpc('rpc_update_member', {
        p_property_id: context.id,
        p_member_id: memberId,
        p_name: patch.name ?? null,
        p_role: patch.role ?? null,
      })
      if (error) throw mapRpcError(error)
    },

    async toggleMemberStatus(
      memberId: string,
      status: 'active' | 'disabled',
    ): Promise<void> {
      const context = await propertyContext()
      const { error } = await client
        .from('property_members')
        .update({ status })
        .eq('id', memberId)
        .eq('property_id', context.id)
      if (error) throw error
    },

    // ---- rooms ----
    async listRooms(): Promise<Room[]> {
      return fetchRooms()
    },

    async addRoom(input): Promise<Room> {
      const context = await propertyContext()
      const rooms = await fetchRooms()
      if (rooms.some((room) => room.number === input.number))
        throw new Error('ROOM_EXISTS')
      const sortOrder =
        rooms.reduce((max, room) => Math.max(max, room.sortOrder), 0) + 1
      const { data, error } = await client
        .from('rooms')
        .insert({
          property_id: context.id,
          owner_id: context.ownerId,
          number: input.number,
          rent: input.rent,
          status: 'vacant',
          sort_order: sortOrder,
        })
        .select()
        .single()
      if (error) {
        if ((error as { code?: string }).code === '23505')
          throw new Error('ROOM_EXISTS')
        throw mapRpcError(error)
      }
      return mapRoom(data as RoomRow)
    },

    async updateRoom(id, patch): Promise<Room> {
      const context = await propertyContext()
      const values: Record<string, unknown> = {}
      if (patch.number !== undefined) values.number = patch.number
      if (patch.rent !== undefined) values.rent = patch.rent
      if (patch.status !== undefined) values.status = patch.status
      if (patch.sortOrder !== undefined) values.sort_order = patch.sortOrder
      const { data, error } = await client
        .from('rooms')
        .update(values)
        .eq('id', id)
        .eq('property_id', context.id)
        .select()
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('ROOM_NOT_FOUND')
      return mapRoom(data as RoomRow)
    },

    async deleteRoom(roomId: RoomId): Promise<void> {
      const context = await propertyContext()
      const { error } = await client.rpc('rpc_delete_vacant_room', {
        p_property_id: context.id,
        p_room_id: roomId,
      })
      if (error) throw mapRpcError(error)
    },

    // ---- tenants ----
    async listTenants(status?): Promise<Tenant[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      let query = client
        .from('tenants')
        .select('*')
        .eq('property_id', context.id)
      if (status) query = query.eq('status', status)
      const { data, error } = await query
      if (error) throw error
      return (data ?? [])
        .map((row) => mapTenant(row as TenantRow))
        .sort((a, b) => a.name.localeCompare(b.name))
    },

    async getTenant(id): Promise<Tenant | null> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('tenants')
        .select('*')
        .eq('id', id)
        .eq('property_id', context.id)
        .maybeSingle()
      if (error) throw error
      return data ? mapTenant(data as TenantRow) : null
    },

    async addTenant(input: AddTenantInput): Promise<Tenant> {
      const context = await propertyContext()
      const rooms = await fetchRooms()
      const room = rooms.find((item) => item.id === input.roomId)
      if (!room) throw new Error('ROOM_NOT_FOUND')
      const tenants = await this.listTenants('active')
      if (tenants.some((tenant) => tenant.roomId === input.roomId)) {
        throw new Error('ROOM_OCCUPIED')
      }
      const { data, error } = await client
        .from('tenants')
        .insert({
          property_id: context.id,
          owner_id: context.ownerId,
          name: input.name,
          phone: input.phone,
          room_id: input.roomId,
          status: 'active',
          move_in_date: input.moveInDate,
          deposit_amount: input.depositAmount ?? 0,
          nid_number: input.nidNumber ?? '',
          emergency_contact: input.emergencyContact ?? '',
        })
        .select()
        .single()
      if (error) throw error
      const { error: roomError } = await client
        .from('rooms')
        .update({ status: 'occupied' })
        .eq('id', input.roomId)
        .eq('property_id', context.id)
      if (roomError) throw roomError
      return mapTenant(data as TenantRow)
    },

    async updateTenant(id, patch): Promise<Tenant> {
      const context = await propertyContext()
      const values: Record<string, unknown> = {}
      if (patch.name !== undefined) values.name = patch.name
      if (patch.phone !== undefined) values.phone = patch.phone
      if (patch.depositAmount !== undefined)
        values.deposit_amount = patch.depositAmount
      if (patch.nidNumber !== undefined) values.nid_number = patch.nidNumber
      if (patch.emergencyContact !== undefined)
        values.emergency_contact = patch.emergencyContact
      const { data, error } = await client
        .from('tenants')
        .update(values)
        .eq('id', id)
        .eq('property_id', context.id)
        .select()
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('TENANT_NOT_FOUND')
      return mapTenant(data as TenantRow)
    },

    async shiftRoom(tenantId, newRoomId, effectiveDate): Promise<Tenant> {
      const context = await propertyContext()
      const tenant = await this.getTenant(tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'active') throw new Error('TENANT_ARCHIVED')
      const rooms = await fetchRooms()
      const newRoom = rooms.find((item) => item.id === newRoomId)
      if (!newRoom) throw new Error('ROOM_NOT_FOUND')
      const tenants = await this.listTenants('active')
      const holder = tenants.find((item) => item.roomId === newRoomId)
      if (holder && holder.id !== tenantId) throw new Error('ROOM_OCCUPIED')

      const fromRoomId = tenant.roomId
      if (fromRoomId) {
        const { error } = await client
          .from('rooms')
          .update({ status: 'vacant' })
          .eq('id', fromRoomId)
          .eq('property_id', context.id)
        if (error) throw error
      }
      const { error: occupyError } = await client
        .from('rooms')
        .update({ status: 'occupied' })
        .eq('id', newRoomId)
        .eq('property_id', context.id)
      if (occupyError) throw occupyError

      const { data, error } = await client
        .from('tenants')
        .update({ room_id: newRoomId })
        .eq('id', tenantId)
        .eq('property_id', context.id)
        .select()
        .single()
      if (error) throw error

      const fromLabel = fromRoomId
        ? (rooms.find((room) => room.id === fromRoomId)?.number ?? '')
        : ''
      const { error: eventError } = await client.from('tenant_events').insert({
        property_id: context.id,
        owner_id: context.ownerId,
        tenant_id: tenantId,
        date: effectiveDate,
        label: 'রুম বদল',
        detail: `রুম ${fromLabel} → রুম ${newRoom.number}`,
      })
      if (eventError) throw eventError

      return mapTenant(data as TenantRow)
    },

    async moveOut(tenantId, input: MoveOutInput): Promise<Tenant> {
      const context = await propertyContext()
      const tenant = await this.getTenant(tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'active') throw new Error('TENANT_ARCHIVED')
      if (tenant.roomId) {
        const { error } = await client
          .from('rooms')
          .update({ status: 'vacant' })
          .eq('id', tenant.roomId)
          .eq('property_id', context.id)
        if (error) throw error
      }
      const { data, error } = await client
        .from('tenants')
        .update({
          status: 'archived',
          move_out_date: input.date,
          move_out_resolution: input.resolution,
          move_out_note: input.note ?? null,
        })
        .eq('id', tenantId)
        .eq('property_id', context.id)
        .select()
        .single()
      if (error) throw error
      return mapTenant(data as TenantRow)
    },

    async deleteArchivedTenant(tenantId: TenantId): Promise<void> {
      const context = await propertyContext()
      const tenant = await this.getTenant(tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'archived') throw new Error('TENANT_ACTIVE')

      const [bills, ledger] = await Promise.all([
        client
          .from('bills')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', tenantId)
          .eq('property_id', context.id),
        client
          .from('ledger_entries')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', tenantId)
          .eq('property_id', context.id),
      ])
      if (bills.error) throw bills.error
      if (ledger.error) throw ledger.error
      if ((bills.count ?? 0) > 0 || (ledger.count ?? 0) > 0) {
        throw new Error('TENANT_HAS_HISTORY')
      }

      const { error } = await client
        .from('tenants')
        .delete()
        .eq('id', tenantId)
        .eq('property_id', context.id)
      if (error) {
        if ((error as { code?: string }).code === '23503')
          throw new Error('TENANT_HAS_HISTORY')
        throw error
      }
    },

    async getTenantHistory(tenantId): Promise<HistoryEvent[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      const tenant = await this.getTenant(tenantId)
      if (!tenant) return []

      const [rooms, billsResult, ledgerResult, eventsResult] =
        await Promise.all([
          fetchRooms(),
          client
            .from('bills')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('property_id', context.id),
          client
            .from('ledger_entries')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('property_id', context.id),
          client
            .from('tenant_events')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('property_id', context.id),
        ])
      if (billsResult.error) throw billsResult.error
      if (ledgerResult.error) throw ledgerResult.error
      if (eventsResult.error) throw eventsResult.error

      const roomNumber = (id: RoomId | null): string =>
        id ? (rooms.find((room) => room.id === id)?.number ?? '') : ''

      const events: HistoryEvent[] = [
        {
          id: `hist-movein-${tenant.id}`,
          date: tenant.moveInDate,
          label: 'রুম যোগদান',
          detail: tenant.roomId
            ? `রুম ${roomNumber(tenant.roomId)}`
            : 'ভাড়াটে যোগ হয়েছে',
        },
      ]

      for (const row of (billsResult.data ?? []) as BillRow[]) {
        const bill = mapBill(row)
        events.push({
          id: `hist-bill-${bill.id}`,
          date: bill.createdAt.slice(0, 10),
          label: 'মাসিক বিল',
          detail: `${bill.paperRef} · রুম ${roomNumber(bill.roomId)}`,
          amount: bill.total,
        })
      }
      for (const row of (ledgerResult.data ?? []) as LedgerRow[]) {
        const entry = mapLedger(row)
        if (entry.voidedAt) continue
        events.push({
          id: `hist-pay-${entry.id}`,
          date: entry.paidAt,
          label: 'পেমেন্ট',
          detail: entry.method ?? '',
          amount: entry.amount,
        })
      }
      for (const row of (eventsResult.data ?? []) as TenantEventRow[]) {
        const event: HistoryEvent = {
          id: `hist-ev-${row.id}`,
          date: row.date,
          label: row.label,
          detail: row.detail ?? '',
        }
        if (row.amount != null) event.amount = num(row.amount)
        events.push(event)
      }
      if (tenant.moveOutDate) {
        events.push({
          id: `hist-moveout-${tenant.id}`,
          date: tenant.moveOutDate,
          label: 'মুভ-আউট',
          detail: tenant.moveOutNote ?? tenant.moveOutResolution ?? '',
        })
      }

      return events.sort(
        (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
      )
    },

    async getTenantTotalDue(
      tenantId,
    ): Promise<{ totalDue: number; openBills: Bill[] }> {
      const context = await maybePropertyContext()
      if (!context) return { totalDue: 0, openBills: [] }
      const { data, error } = await client
        .from('bills')
        .select('*')
        .eq('property_id', context.id)
        .eq('tenant_id', tenantId)
        .order('month', { ascending: true })
      if (error) throw error
      const openBills = (data ?? [])
        .map((row) => mapBill(row as BillRow))
        .filter((bill) => bill.total > bill.paidAmount)
      const totalDue = openBills.reduce(
        (sum, bill) => sum + (bill.total - bill.paidAmount),
        0,
      )
      return { totalDue, openBills }
    },

    // ---- meters ----
    async getMeterEntry(month: MonthKey): Promise<MeterEntry | null> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('meter_readings')
        .select('*')
        .eq('property_id', context.id)
        .eq('month', month)
      if (error) throw error
      const rows = (data ?? []) as MeterRow[]
      if (rows.length === 0) return null

      const [rooms, tenants] = await Promise.all([
        fetchRooms(),
        this.listTenants('active'),
      ])
      const roomById = new Map(rooms.map((room) => [room.id, room]))
      const tenantByRoom = new Map(
        tenants
          .filter((tenant) => tenant.roomId)
          .map((tenant) => [tenant.roomId as string, tenant.name]),
      )

      const electricity = rows
        .filter((row) => row.utility === 'electricity' && row.room_id)
        .map((row) => ({
          roomId: row.room_id as string,
          roomNumber: roomById.get(row.room_id as string)?.number ?? '',
          tenantName: tenantByRoom.get(row.room_id as string),
          previous: num(row.previous),
          current: num(row.current),
          ...(row.is_reset ? { isReset: true } : {}),
        }))
        .sort(
          (a, b) =>
            (roomById.get(a.roomId)?.sortOrder ?? MAX_ORDER) -
            (roomById.get(b.roomId)?.sortOrder ?? MAX_ORDER),
        )

      const waterRow = rows.find(
        (row) => row.utility === 'water' && row.room_id === null,
      )

      return {
        month,
        rooms: electricity,
        water: {
          previous: num(waterRow?.previous),
          current: num(waterRow?.current),
        },
      }
    },

    async saveMeterEntry(
      month: MonthKey,
      entry: MeterEntry,
    ): Promise<MeterEntry> {
      const context = await propertyContext()
      const recordedAt = new Date().toISOString()

      async function upsertRow(
        utility: 'electricity' | 'water',
        roomId: string | null,
        previous: number,
        current: number,
        isReset = false,
      ): Promise<void> {
        let lookup = client
          .from('meter_readings')
          .select('id')
          .eq('property_id', context.id)
          .eq('month', month)
          .eq('utility', utility)
        lookup =
          roomId === null
            ? lookup.is('room_id', null)
            : lookup.eq('room_id', roomId)
        const { data, error } = await lookup.maybeSingle()
        if (error) throw error
        if (data) {
          const { error: updateError } = await client
            .from('meter_readings')
            .update({
              previous,
              current,
              is_reset: isReset,
              recorded_at: recordedAt,
            })
            .eq('id', data.id)
            .eq('property_id', context.id)
          if (updateError) throw updateError
        } else {
          const { error: insertError } = await client
            .from('meter_readings')
            .insert({
              property_id: context.id,
              owner_id: context.ownerId,
              month,
              room_id: roomId,
              utility,
              previous,
              current,
              is_reset: isReset,
              recorded_at: recordedAt,
            })
          if (insertError) throw insertError
        }
      }

      for (const room of entry.rooms) {
        await upsertRow(
          'electricity',
          room.roomId,
          room.previous,
          room.current,
          room.isReset ?? false,
        )
      }
      await upsertRow('water', null, entry.water.previous, entry.water.current)

      return {
        month,
        rooms: entry.rooms.map((room) => ({ ...room })),
        water: { ...entry.water },
      }
    },

    async getLastKnownReadings(
      month: MonthKey,
    ): Promise<{ rooms: Map<RoomId, number>; water: number }> {
      const rooms = new Map<RoomId, number>()
      const context = await maybePropertyContext()
      if (!context) return { rooms, water: 0 }

      const { data, error } = await client
        .from('meter_readings')
        .select('month, room_id, utility, current')
        .eq('property_id', context.id)
        .lt('month', month)
      if (error) throw error

      const rows = (
        (data ?? []) as Pick<
          MeterRow,
          'month' | 'room_id' | 'utility' | 'current'
        >[]
      )
        .slice()
        .sort((a, b) => a.month.localeCompare(b.month))
      let water = 0
      for (const row of rows) {
        if (row.utility === 'water' && row.room_id === null) {
          water = num(row.current)
        } else if (row.utility === 'electricity' && row.room_id) {
          rooms.set(row.room_id, num(row.current))
        }
      }
      return { rooms, water }
    },

    // ---- bills / monthly cycle ----
    async getActiveMonth(): Promise<MonthKey> {
      const current = currentMonth()
      const context = await maybePropertyContext()
      if (context) {
        const [meterResult, billResult] = await Promise.all([
          client
            .from('meter_readings')
            .select('month')
            .eq('property_id', context.id),
          client.from('bills').select('month').eq('property_id', context.id),
        ])
        if (meterResult.error) throw meterResult.error
        if (billResult.error) throw billResult.error

        const billed = new Set(
          (billResult.data ?? []).map((row) => row.month as string),
        )
        const unfinished = [
          ...new Set(
            (meterResult.data ?? []).map((row) => row.month as string),
          ),
        ]
          .filter((month) => !billed.has(month))
          .sort()
        if (unfinished.length > 0) return unfinished[0]

        const billedMonths = [...billed].sort()
        if (billedMonths.length > 0) {
          const next = addMonths(billedMonths[billedMonths.length - 1], 1)
          return next > current ? current : next
        }
      }
      return current
    },

    async getLatestBilledMonth(): Promise<MonthKey | null> {
      const context = await maybePropertyContext()
      if (!context) return null
      const { data, error } = await client
        .from('bills')
        .select('month')
        .eq('property_id', context.id)
        .order('month', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data ? (data.month as string) : null
    },

    async listDataMonths(): Promise<MonthKey[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      const [meterResult, billResult] = await Promise.all([
        client
          .from('meter_readings')
          .select('month')
          .eq('property_id', context.id),
        client.from('bills').select('month').eq('property_id', context.id),
      ])
      if (meterResult.error) throw meterResult.error
      if (billResult.error) throw billResult.error
      return [
        ...new Set([
          ...(billResult.data ?? []).map((row) => row.month as string),
          ...(meterResult.data ?? []).map((row) => row.month as string),
        ]),
      ].sort()
    },

    async listBills(month: MonthKey): Promise<Bill[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      const { data, error } = await client
        .from('bills')
        .select('*')
        .eq('property_id', context.id)
        .eq('month', month)
      if (error) throw error
      const rooms = await fetchRooms()
      const order = new Map(rooms.map((room) => [room.id, room.sortOrder]))
      return (data ?? [])
        .map((row) => mapBill(row as BillRow))
        .sort(
          (a, b) =>
            (order.get(a.roomId) ?? MAX_ORDER) -
              (order.get(b.roomId) ?? MAX_ORDER) ||
            a.roomId.localeCompare(b.roomId),
        )
    },

    async getBill(id: BillId): Promise<Bill | null> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('bills')
        .select('*')
        .eq('id', id)
        .eq('property_id', context.id)
        .maybeSingle()
      if (error) throw error
      return data ? mapBill(data as BillRow) : null
    },

    async calculatePapers(month: MonthKey): Promise<Bill[]> {
      const stored = await this.listBills(month)
      if (stored.length > 0) return stored

      const meterEntry = await this.getMeterEntry(month)
      if (!meterEntry) throw new Error('NO_METER_ENTRY')

      const context = await propertyContext()
      const [property, rooms, tenants, adjustments] = await Promise.all([
        this.getProperty(),
        fetchRooms(),
        this.listTenants(),
        this.listAdjustments(month),
      ])

      const tenancies: Tenancy[] = toTenancies(tenants)

      const adjustmentsByRoom = new Map<
        string,
        { label: string; amount: number; units?: number }[]
      >()
      for (const adjustment of adjustments) {
        const list = adjustmentsByRoom.get(adjustment.roomId) ?? []
        list.push({
          label: adjustment.label,
          amount: adjustment.amount,
          units: adjustment.units,
        })
        adjustmentsByRoom.set(adjustment.roomId, list)
      }

      const prevDueByRoom = await this.getPrevDueByRoom(month)
      const existingRefs = await allPaperRefs()

      const built = buildMonthBills({
        month,
        property,
        rooms,
        tenancies,
        meterEntry,
        adjustmentsByRoom,
        prevDueByRoom,
        existingRefs,
      })

      if (built.length > 0) {
        const rows = built.map((bill) => ({
          property_id: context.id,
          owner_id: context.ownerId,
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
        }))
        const { error } = await client.from('bills').insert(rows)
        if (error && (error as { code?: string }).code !== '23505') throw error
      }

      await shiftMonthReadings(month)
      return this.listBills(month)
    },

    async unlockMonthBills(month: MonthKey): Promise<void> {
      const context = await propertyContext()
      const { error } = await client.rpc('rpc_unlock_month_bills', {
        p_property_id: context.id,
        p_month: month,
      })
      if (error) throw mapRpcError(error)
    },

    async adjustBill(
      month,
      roomId,
      adjustment,
      kind = 'adjustment',
    ): Promise<Bill> {
      const context = await propertyContext()
      const { data: row, error } = await client
        .from('bills')
        .select('*')
        .eq('property_id', context.id)
        .eq('month', month)
        .eq('room_id', roomId)
        .maybeSingle()
      if (error) throw error
      if (!row) throw new Error('BILL_NOT_FOUND')

      const { error: adjustmentError } = await client
        .from('adjustments')
        .insert({
          property_id: context.id,
          owner_id: context.ownerId,
          month,
          room_id: roomId,
          label: adjustment.label,
          amount: adjustment.amount,
          units: adjustment.units ?? null,
          note: adjustment.note ?? null,
        })
      if (adjustmentError) throw adjustmentError

      const bill = mapBill(row as BillRow)
      const lines: BillLine[] = [
        ...bill.lines,
        kind === 'prev_due'
          ? {
              kind: 'prev_due',
              label: BILL_LABELS.prev_due,
              amount: adjustment.amount,
              opening: true,
            }
          : {
              kind: 'adjustment',
              label: BILL_LABELS.adjustment,
              amount: adjustment.amount,
              detail: adjustmentDetail(
                adjustment.label,
                adjustment.amount,
                adjustment.units,
              ),
            },
      ]
      const total = lines.reduce((sum, line) => sum + line.amount, 0)
      const { data: updated, error: updateError } = await client
        .from('bills')
        .update({ lines, total, status: billStatus(bill.paidAmount, total) })
        .eq('id', bill.id)
        .eq('property_id', context.id)
        .select()
        .single()
      if (updateError) throw updateError
      return mapBill(updated as BillRow)
    },

    async getPrevDueByRoom(month: MonthKey): Promise<Map<RoomId, number>> {
      const context = await propertyContext()
      const rooms = await fetchRooms()
      const { data, error } = await client
        .from('bills')
        .select('id, room_id, total, lines')
        .eq('property_id', context.id)
        .lt('month', month)
      if (error) throw error
      const priorBills = (data ?? []) as Pick<
        BillRow,
        'id' | 'room_id' | 'total' | 'lines'
      >[]
      const billIds = priorBills.map((bill) => bill.id)

      const paidByBill = new Map<string, number>()
      if (billIds.length > 0) {
        const { data: ledgerRows, error: ledgerError } = await client
          .from('ledger_entries')
          .select('bill_id, amount, voided_at')
          .in('bill_id', billIds)
          .eq('property_id', context.id)
        if (ledgerError) throw ledgerError
        for (const entry of (ledgerRows ?? []) as Pick<
          LedgerRow,
          'bill_id' | 'amount' | 'voided_at'
        >[]) {
          if (entry.voided_at) continue
          paidByBill.set(
            entry.bill_id,
            (paidByBill.get(entry.bill_id) ?? 0) + num(entry.amount),
          )
        }
      }

      const map = new Map<RoomId, number>()
      for (const room of rooms) {
        const roomBills = priorBills.filter((bill) => bill.room_id === room.id)
        const billed = roomBills.reduce((sum, bill) => sum + num(bill.total), 0)
        const transferred = roomBills.reduce(
          (sum, bill) =>
            sum +
            mapLines(bill.lines)
              .filter(
                (line) => line.kind === 'prev_due' && line.opening !== true,
              )
              .reduce((inner, line) => inner + line.amount, 0),
          0,
        )
        const paid = roomBills.reduce(
          (sum, bill) => sum + (paidByBill.get(bill.id) ?? 0),
          0,
        )
        const carried = billed - paid - transferred
        if (carried !== 0) map.set(room.id, carried)
      }
      return map
    },

    // ---- ledger / collection ----
    async listLedger(month?): Promise<LedgerEntry[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      let query = client
        .from('ledger_entries')
        .select('*')
        .eq('property_id', context.id)
      if (month) query = query.eq('month', month)
      const { data, error } = await query
      if (error) throw error
      return (data ?? [])
        .map((row) => mapLedger(row as LedgerRow))
        .filter((entry) => !entry.voidedAt)
        .sort(
          (a, b) =>
            a.paidAt.localeCompare(b.paidAt) || a.id.localeCompare(b.id),
        )
    },

    async recordPayment(input: PaymentInput): Promise<LedgerEntry> {
      const context = await propertyContext()
      const { data, error } = await client.rpc('rpc_record_payment', {
        p_property_id: context.id,
        p_bill_id: input.billId,
        p_amount: input.amount,
        p_paid_at: input.paidAt,
        p_method: input.method ?? null,
        p_note: input.note ?? null,
      })
      if (error) throw mapRpcError(error)
      return mapLedger(data as LedgerRow)
    },

    async voidPayment(ledgerId: string, reason: string): Promise<void> {
      const context = await propertyContext()
      const { error } = await client.rpc('rpc_void_payment', {
        p_property_id: context.id,
        p_ledger_id: ledgerId,
        p_reason: reason,
      })
      if (error) throw mapRpcError(error)
    },

    // ---- adjustments history ----
    async listAdjustments(month?): Promise<Adjustment[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      let query = client
        .from('adjustments')
        .select('*')
        .eq('property_id', context.id)
      if (month) query = query.eq('month', month)
      const { data, error } = await query
      if (error) throw error
      return (data ?? [])
        .map((row) => mapAdjustment(row as AdjustmentRow))
        .sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        )
    },

    // ---- finance ----
    async listFinance(month?): Promise<FinanceEntry[]> {
      const context = await maybePropertyContext()
      if (!context) return []
      const { data, error } = await client
        .from('finance_entries')
        .select('*')
        .eq('property_id', context.id)
      if (error) throw error
      return (data ?? [])
        .map((row) => mapFinance(row as FinanceRow))
        .filter((entry) => (month ? entry.date.slice(0, 7) === month : true))
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        )
    },

    async addFinanceEntry(input: AddFinanceInput): Promise<FinanceEntry> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('finance_entries')
        .insert({
          property_id: context.id,
          owner_id: context.ownerId,
          kind: input.kind,
          category: input.category,
          amount: input.amount,
          date: input.date,
          note: input.note ?? null,
        })
        .select()
        .single()
      if (error) throw error
      return mapFinance(data as FinanceRow)
    },

    async deleteFinanceEntry(id): Promise<void> {
      const context = await propertyContext()
      const { error } = await client
        .from('finance_entries')
        .delete()
        .eq('id', id)
        .eq('property_id', context.id)
      if (error) throw error
    },

    // ---- derived views ----
    async getDashboard(month: MonthKey): Promise<DashboardSnapshot> {
      const context = await propertyContext()
      const [billsResult, ledgerResult, financeResult, rooms, tenants] =
        await Promise.all([
          client
            .from('bills')
            .select('*')
            .eq('property_id', context.id)
            .eq('month', month),
          client
            .from('ledger_entries')
            .select('*')
            .eq('property_id', context.id),
          client
            .from('finance_entries')
            .select('*')
            .eq('property_id', context.id),
          fetchRooms(),
          this.listTenants(),
        ])
      if (billsResult.error) throw billsResult.error
      if (ledgerResult.error) throw ledgerResult.error
      if (financeResult.error) throw financeResult.error

      return dashboardSnapshot({
        bills: (billsResult.data ?? []).map((row) => mapBill(row as BillRow)),
        ledger: (ledgerResult.data ?? []).map((row) =>
          mapLedger(row as LedgerRow),
        ),
        expenses: (financeResult.data ?? []).map((row) =>
          mapFinance(row as FinanceRow),
        ),
        rooms,
        month,
        tenants: tenants.map((tenant) => ({
          id: tenant.id,
          name: tenant.name,
        })),
      })
    },

    async getMonthlyLedger(month: MonthKey): Promise<MonthlyLedgerRow[]> {
      const [bills, rooms, tenants] = await Promise.all([
        this.listBills(month),
        fetchRooms(),
        this.listTenants(),
      ])
      const roomById = new Map(rooms.map((room) => [room.id, room]))
      const tenantById = new Map(tenants.map((tenant) => [tenant.id, tenant]))
      return bills.map((bill) => {
        const sumKind = (kind: string): number =>
          bill.lines
            .filter((line) => line.kind === kind)
            .reduce((sum, line) => sum + line.amount, 0)
        return {
          roomNumber: roomById.get(bill.roomId)?.number ?? '',
          tenantName: tenantById.get(bill.tenantId)?.name ?? '',
          rent: sumKind('rent'),
          utilitiesTotal: bill.utilitiesTotal,
          wasteFee: sumKind('waste'),
          adjustments: sumKind('adjustment'),
          prevDue: sumKind('prev_due'),
          total: bill.total,
          paid: bill.paidAmount,
          status: bill.status,
          paperRef: bill.paperRef,
        }
      })
    },

    async getCashflow(months: MonthKey[]): Promise<CashflowRow[]> {
      const context = await propertyContext()
      const [billsResult, ledgerResult, financeResult] = await Promise.all([
        client
          .from('bills')
          .select('*')
          .eq('property_id', context.id)
          .in('month', months),
        client
          .from('ledger_entries')
          .select('*')
          .eq('property_id', context.id),
        client
          .from('finance_entries')
          .select('*')
          .eq('property_id', context.id),
      ])
      if (billsResult.error) throw billsResult.error
      if (ledgerResult.error) throw ledgerResult.error
      if (financeResult.error) throw financeResult.error

      return cashflowSummary({
        bills: (billsResult.data ?? []).map((row) => mapBill(row as BillRow)),
        ledger: (ledgerResult.data ?? []).map((row) =>
          mapLedger(row as LedgerRow),
        ),
        finance: (financeResult.data ?? []).map((row) =>
          mapFinance(row as FinanceRow),
        ),
        months,
      })
    },

    // ---- audit & profile ----
    async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
      const context = await propertyContext()
      const { data, error } = await client
        .from('audit_logs')
        .select('*')
        .eq('property_id', context.id)
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return (data ?? []).map((row) => mapAuditLog(row as AuditLogRow))
    },

    async getProfileLanguage(): Promise<'bn' | 'en'> {
      const userId = await authUserId()
      const { data, error } = await client
        .from('profiles')
        .select('language')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      return (data as { language?: string } | null)?.language === 'bn'
        ? 'bn'
        : 'en'
    },

    async updateProfileLanguage(lang: 'bn' | 'en'): Promise<void> {
      const userId = await authUserId()
      const { error } = await client
        .from('profiles')
        .update({ language: lang, updated_at: new Date().toISOString() })
        .eq('id', userId)
      if (error) throw error
    },

    // ---- super-admin (/admin) ----
    async isPlatformAdmin(): Promise<boolean> {
      const userId = await authUserId().catch(() => null)
      if (!userId) return false
      const { data, error } = await client
        .from('platform_admins')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) return false
      return Boolean(data)
    },

    async adminListAllProperties(): Promise<
      (Property & { ownerEmail?: string; roomCount?: number })[]
    > {
      const [propsRes, profilesRes, roomsRes] = await Promise.all([
        client
          .from('properties')
          .select('*')
          .order('created_at', { ascending: false }),
        client.from('profiles').select('id, email'),
        client.from('rooms').select('property_id'),
      ])
      if (propsRes.error) throw propsRes.error
      if (profilesRes.error) throw profilesRes.error
      if (roomsRes.error) throw roomsRes.error

      const emailByOwner = new Map<string, string>()
      for (const p of (profilesRes.data ?? []) as Pick<
        ProfileRow,
        'id' | 'email'
      >[]) {
        if (p.email) emailByOwner.set(p.id, p.email)
      }
      const roomCountByProp = new Map<string, number>()
      for (const r of (roomsRes.data ?? []) as Pick<RoomRow, 'property_id'>[]) {
        roomCountByProp.set(
          r.property_id,
          (roomCountByProp.get(r.property_id) ?? 0) + 1,
        )
      }

      return ((propsRes.data ?? []) as PropertyRow[]).map((row) => {
        const mapped = mapProperty(row)
        const ownerEmail = emailByOwner.get(row.owner_id)
        const roomCount = roomCountByProp.get(row.id) ?? 0
        return {
          ...mapped,
          ...(ownerEmail ? { ownerEmail } : {}),
          roomCount,
        }
      })
    },

    async adminReviewProperty(
      input: AdminReviewPropertyInput,
    ): Promise<Property> {
      const { data, error } = await client.rpc('rpc_admin_review_property', {
        p_property_id: input.propertyId,
        p_approval_status: input.approvalStatus,
        p_plan_name: input.planName,
        p_room_limit: input.roomLimit,
        p_subscription_status: input.subscriptionStatus,
        p_subscription_ends_at: input.subscriptionEndsAt ?? null,
        p_rejection_reason: input.rejectionReason ?? null,
      })
      if (error) throw mapRpcError(error)
      return mapProperty(data as PropertyRow)
    },

    async adminListUsers(): Promise<AdminUserSummary[]> {
      const { data, error } = await client.rpc('rpc_admin_list_users')
      if (error) throw mapRpcError(error)

      return ((data ?? []) as AdminListUserRow[]).map((row) => ({
        id: row.id,
        email: row.email ?? '',
        ownerName: row.owner_name ?? '',
        phone: row.phone ?? '',
        language: row.language === 'bn' ? 'bn' : 'en',
        propertyCount: num(row.property_count),
        isAdmin: Boolean(row.is_admin),
        memberships: mapAdminMemberships(row.memberships),
        createdAt: row.created_at,
      }))
    },

    async adminUpdateUser(input: AdminUpdateUserInput): Promise<void> {
      const { error } = await client.rpc('rpc_admin_update_user', {
        p_user_id: input.userId,
        p_owner_name: input.ownerName,
        p_phone: input.phone,
        p_language: input.language,
        p_is_admin: input.isAdmin,
      })
      if (error) throw mapRpcError(error)
    },

    async adminManageMembership(
      input: AdminManageMembershipInput,
    ): Promise<void> {
      const { error } = await client.rpc('rpc_admin_manage_membership', {
        p_user_id: input.userId,
        p_property_id: input.propertyId,
        p_role: input.role,
        p_status: input.status,
        p_remove: input.remove ?? false,
      })
      if (error) throw mapRpcError(error)
    },

    async adminCreateProperty(
      input: AdminCreatePropertyInput,
    ): Promise<Property> {
      const { data, error } = await client.rpc('rpc_admin_create_property', {
        p_owner_id: input.ownerId,
        p_name: input.name,
        p_address: input.address ?? '',
        p_owner_phone: input.ownerPhone ?? '',
        p_plan_name: input.planName,
        p_room_limit: input.roomLimit,
        p_approval_status: input.approvalStatus,
        p_subscription_status: input.subscriptionStatus,
        p_subscription_ends_at: input.subscriptionEndsAt ?? null,
      })
      if (error) throw mapRpcError(error)
      return mapProperty(data as PropertyRow)
    },

    async adminCreateOrInviteUser(
      input: AdminCreateOrInviteUserInput,
    ): Promise<AdminCreateOrInviteUserResult> {
      const email = input.email.trim().toLowerCase()
      if (!email) throw new Error('EMAIL_REQUIRED')

      if (input.mode === 'invite') {
        const adminId = await authUserId()
        let targetPropertyId = input.existingPropertyId
        if (input.newProperty) {
          const created = await this.adminCreateProperty({
            ownerId: adminId,
            name: input.newProperty.name,
            address: input.newProperty.address ?? '',
            ownerPhone: input.phone ?? '',
            planName: input.newProperty.planName ?? 'free',
            roomLimit: input.newProperty.roomLimit ?? 5,
            approvalStatus: input.newProperty.approvalStatus ?? 'approved',
            subscriptionStatus: input.newProperty.subscriptionStatus ?? 'trial',
          })
          targetPropertyId = created.id
        }

        if (targetPropertyId) {
          const token =
            typeof crypto !== 'undefined' &&
            typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`
          const { data, error } = await client
            .from('property_invites')
            .insert({
              property_id: targetPropertyId,
              email,
              role: input.role ?? 'owner',
              token,
              invited_by: adminId,
              status: 'pending',
            })
            .select()
            .single()
          if (error) throw mapRpcError(error)
          return {
            propertyId: targetPropertyId,
            invite: mapInvite(data as PropertyInviteRow),
            emailSent: false,
          }
        }
      }

      return invokeAdminCreateUser(client, { ...input, email })
    },

    async adminListAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
      const { data, error } = await client
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return (data ?? []).map((row) => mapAuditLog(row as AuditLogRow))
    },

    // ---- demo ----
    async seedDemo(): Promise<void> {
      throw new Error('USE_SEED_SCRIPT')
    },
  }
}
