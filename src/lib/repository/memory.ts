/**
 * RentFlow — in-memory repository (build/test).
 *
 * Full RentFlowRepository over the engine + §9 demo seed. State is initialized
 * lazily from buildDemoState(); nothing here does IO. Every derived number is
 * recomputed through the engine — there is no stored dashboard snapshot.
 */

import type {
  Adjustment,
  AdminUserSummary,
  AuditLogEntry,
  Bill,
  BillId,
  CashflowRow,
  DashboardSnapshot,
  FinanceEntry,
  HistoryEvent,
  LedgerEntry,
  MeterEntry,
  MonthlyLedgerRow,
  MonthKey,
  Property,
  PropertyInvite,
  PropertyMember,
  PropertyRole,
  Room,
  RoomId,
  Tenant,
} from '../types'
import type {
  AddFinanceInput,
  AddTenantInput,
  AdminReviewPropertyInput,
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
  shiftReadings,
  toTenancies,
} from '../engine'
import { addMonths, currentMonth } from '../view'
import {
  DEMO_PROPERTY,
  buildDemoState,
  buildEmptyState,
  type DemoState,
} from '../seed/demo'

function cloneBill(bill: Bill): Bill {
  return { ...bill, lines: bill.lines.map((line) => ({ ...line })) }
}

function cloneMeterEntry(entry: MeterEntry): MeterEntry {
  return {
    month: entry.month,
    rooms: entry.rooms.map((room) => ({ ...room })),
    water: { ...entry.water },
  }
}

function cloneProperty(property: Property): Property {
  return {
    ...property,
    extraCharges: property.extraCharges.map((charge) => ({ ...charge })),
  }
}

export interface MemoryRepositoryOptions {
  /**
   * Test-only escape hatch: `seed: false` starts from an empty state (property
   * only) instead of lazily booting the §9 demo dataset. Production always
   * seeds — `getRepository()` calls this factory with no options.
   */
  seed?: boolean
}

interface PropertyStore {
  state: DemoState
  members: PropertyMember[]
  invites: PropertyInvite[]
  ownerEmail: string
}

export function createMemoryRepository(
  options: MemoryRepositoryOptions = {},
): RentFlowRepository {
  const seed = options.seed ?? true
  const currentUserId = 'user-owner-1'
  const currentUserEmail = 'owner@rentflow.local'
  let platformAdmin = true
  let profileLanguage: 'bn' | 'en' = 'bn'
  let sequence = 1

  let stores: Map<string, PropertyStore> | null = null
  let activePropertyId: string | null = null
  let auditLogs: AuditLogEntry[] = []

  const nextId = (prefix: string): string => `${prefix}-${sequence++}`
  const nowIso = (): string => new Date().toISOString()

  const initStoreFromState = (
    demoState: DemoState,
    ownerEmail = currentUserEmail,
  ): PropertyStore => ({
    state: demoState,
    ownerEmail,
    members: [
      {
        id: `mem-${demoState.property.id}-${currentUserId}`,
        propertyId: demoState.property.id,
        userId: currentUserId,
        email: ownerEmail,
        name: demoState.property.ownerName,
        role: 'owner',
        status: 'active',
        createdAt: demoState.property.createdAt,
      },
    ],
    invites: [],
  })

  const ensureStores = (): Map<string, PropertyStore> => {
    if (!stores) {
      const initial = seed ? buildDemoState() : buildEmptyState()
      const store = initStoreFromState(initial)
      stores = new Map([[initial.property.id, store]])
      activePropertyId = initial.property.id
    }
    return stores
  }

  const ensureStore = (): PropertyStore => {
    const map = ensureStores()
    if (activePropertyId && map.has(activePropertyId)) {
      return map.get(activePropertyId)!
    }
    const first = map.values().next().value as PropertyStore | undefined
    if (!first) throw new Error('PROPERTY_NOT_FOUND')
    activePropertyId = first.state.property.id
    return first
  }

  const ensure = (): DemoState => ensureStore().state

  const recordAudit = (
    propertyId: string | null,
    action: string,
    entityType: string,
    entityId?: string,
    detail: Record<string, unknown> = {},
  ): void => {
    auditLogs.unshift({
      id: nextId('audit'),
      propertyId,
      actorId: currentUserId,
      action,
      entityType,
      entityId,
      detail,
      createdAt: nowIso(),
    })
  }

  const findRoom = (s: DemoState, id: RoomId): Room | null =>
    s.rooms.find((room) => room.id === id) ?? null
  const activeTenantInRoom = (
    s: DemoState,
    roomId: RoomId,
  ): Tenant | undefined =>
    s.tenants.find(
      (tenant) => tenant.status === 'active' && tenant.roomId === roomId,
    )
  const roomOrder = (s: DemoState, roomId: RoomId): number =>
    findRoom(s, roomId)?.sortOrder ?? Number.MAX_SAFE_INTEGER
  const sortBills = (s: DemoState, bills: Bill[]): Bill[] =>
    bills
      .slice()
      .sort(
        (a, b) =>
          roomOrder(s, a.roomId) - roomOrder(s, b.roomId) ||
          a.roomId.localeCompare(b.roomId),
      )

  /**
   * Carried due entering `month`. Σ prior billed − Σ prior paid (non-voided),
   * minus the prev_due lines that were transferred into later bills.
   * OPENING prev_due lines are pre-history debt: they are NOT subtracted.
   */
  const computePrevDue = (
    s: DemoState,
    month: MonthKey,
  ): Map<RoomId, number> => {
    const map = new Map<RoomId, number>()
    for (const room of s.rooms) {
      const priorBills = s.bills.filter(
        (bill) => bill.month < month && bill.roomId === room.id,
      )
      const billed = priorBills.reduce((sum, bill) => sum + bill.total, 0)
      const transferred = priorBills.reduce(
        (sum, bill) =>
          sum +
          bill.lines
            .filter((line) => line.kind === 'prev_due' && line.opening !== true)
            .reduce((x, line) => x + line.amount, 0),
        0,
      )
      const paid = s.ledger
        .filter((entry) => {
          if (entry.voidedAt) return false
          const bill = s.bills.find((b) => b.id === entry.billId)
          return (
            bill !== undefined && bill.month < month && bill.roomId === room.id
          )
        })
        .reduce((sum, entry) => sum + entry.amount, 0)
      const carried = billed - paid - transferred
      if (carried !== 0) map.set(room.id, carried)
    }
    return map
  }

  const ledgerRow = (s: DemoState, bill: Bill): MonthlyLedgerRow => {
    const room = findRoom(s, bill.roomId)
    const tenant = s.tenants.find((t) => t.id === bill.tenantId)
    const sumKind = (kind: string): number =>
      bill.lines
        .filter((line) => line.kind === kind)
        .reduce((sum, line) => sum + line.amount, 0)
    return {
      roomNumber: room?.number ?? '',
      tenantName: tenant?.name ?? '',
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
  }

  const recalcBillPaid = (s: DemoState, bill: Bill): void => {
    const paid = s.ledger
      .filter((entry) => entry.billId === bill.id && !entry.voidedAt)
      .reduce((sum, entry) => sum + entry.amount, 0)
    bill.paidAmount = paid
    bill.status =
      paid >= bill.total ? 'paid' : paid > 0 ? 'partial' : 'due'
  }

  return {
    // ---- multi-property context & lifecycle ----
    async listMyProperties(): Promise<(Property & { role: PropertyRole })[]> {
      const map = ensureStores()
      const list: (Property & { role: PropertyRole })[] = []
      for (const store of map.values()) {
        const member = store.members.find(
          (m) => m.userId === currentUserId && m.status === 'active',
        )
        if (!member) continue
        list.push({
          ...cloneProperty(store.state.property),
          role: member.role,
        })
      }
      return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    },

    getActivePropertyId(): string | null {
      ensureStores()
      return activePropertyId
    },

    setActivePropertyId(id: string | null): void {
      if (id === null) {
        activePropertyId = null
        return
      }
      const map = ensureStores()
      if (!map.has(id)) throw new Error('PROPERTY_NOT_FOUND')
      activePropertyId = id
    },

    async createProperty(input: CreatePropertyInput): Promise<Property> {
      const map = ensureStores()
      const id = nextId('prop')
      const createdAt = nowIso()
      const property: Property = {
        ...DEMO_PROPERTY,
        id,
        name: input.name,
        address: input.address ?? '',
        ownerName: input.ownerName ?? DEMO_PROPERTY.ownerName,
        ownerPhone: input.ownerPhone ?? '',
        electricityRate: input.electricityRate ?? 0,
        wasteFee: input.wasteFee ?? 0,
        waterSplitRule: input.waterSplitRule ?? 'occupied_plus_one',
        waterFixedFee: input.waterFixedFee ?? 0,
        extraCharges: [],
        paymentReceiptEnabled: true,
        midMonthRule: input.midMonthRule ?? 'day_wise',
        approvalStatus: 'pending',
        rejectionReason: undefined,
        planName: 'free',
        roomLimit: 5,
        subscriptionStatus: 'trial',
        subscriptionEndsAt: undefined,
        createdAt,
      }
      const empty = buildEmptyState()
      empty.property = property
      map.set(id, initStoreFromState(empty))
      activePropertyId = id
      recordAudit(id, 'property.create', 'property', id, { name: property.name })
      return cloneProperty(property)
    },

    resetContext(): void {
      activePropertyId = null
    },

    // ---- property / settings ----
    async getProperty(): Promise<Property> {
      return cloneProperty(ensure().property)
    },

    async updateProperty(patch): Promise<Property> {
      const s = ensure()
      const safePatch = { ...patch } as Record<string, unknown>
      delete safePatch.approvalStatus
      delete safePatch.rejectionReason
      delete safePatch.planName
      delete safePatch.roomLimit
      delete safePatch.subscriptionStatus
      delete safePatch.subscriptionEndsAt
      s.property = {
        ...s.property,
        ...(safePatch as Partial<Property>),
      }
      recordAudit(s.property.id, 'property.update', 'property', s.property.id)
      return cloneProperty(s.property)
    },

    // ---- RBAC & team ----
    async getMyRole(): Promise<PropertyRole | null> {
      const store = ensureStore()
      const member = store.members.find(
        (m) => m.userId === currentUserId && m.status === 'active',
      )
      return member?.role ?? null
    },

    async listMembers(): Promise<PropertyMember[]> {
      return ensureStore().members.map((m) => ({ ...m }))
    },

    async inviteMember(input): Promise<PropertyInvite> {
      const store = ensureStore()
      const invite: PropertyInvite = {
        id: nextId('inv'),
        propertyId: store.state.property.id,
        email: input.email.trim().toLowerCase(),
        role: input.role,
        token: nextId('tok'),
        invitedBy: currentUserId,
        status: 'pending',
        createdAt: nowIso(),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      }
      store.invites.push(invite)
      recordAudit(
        store.state.property.id,
        'member.invite',
        'property_invite',
        invite.id,
        { email: invite.email, role: invite.role },
      )
      return { ...invite }
    },

    async listInvites(): Promise<PropertyInvite[]> {
      return ensureStore().invites.map((inv) => ({ ...inv }))
    },

    async revokeInvite(inviteId: string): Promise<void> {
      const store = ensureStore()
      const invite = store.invites.find((inv) => inv.id === inviteId)
      if (!invite) throw new Error('INVITE_NOT_FOUND')
      invite.status = 'revoked'
      recordAudit(
        store.state.property.id,
        'member.invite_revoke',
        'property_invite',
        inviteId,
      )
    },

    async acceptInvite(token: string): Promise<string> {
      const map = ensureStores()
      for (const store of map.values()) {
        const invite = store.invites.find((inv) => inv.token === token)
        if (!invite) continue
        if (invite.status !== 'pending') throw new Error('INVITE_NOT_PENDING')
        if (invite.expiresAt < nowIso()) throw new Error('INVITE_EXPIRED')
        invite.status = 'accepted'
        const existing = store.members.find(
          (m) => m.email?.toLowerCase() === invite.email.toLowerCase(),
        )
        if (existing) {
          existing.role = invite.role
          existing.status = 'active'
        } else {
          store.members.push({
            id: nextId('mem'),
            propertyId: store.state.property.id,
            userId: nextId('user'),
            email: invite.email,
            role: invite.role,
            status: 'active',
            createdAt: nowIso(),
          })
        }
        recordAudit(
          store.state.property.id,
          'member.invite_accept',
          'property_invite',
          invite.id,
        )
        return store.state.property.id
      }
      throw new Error('INVITE_NOT_FOUND')
    },

    async updateMemberRole(memberId: string, role: PropertyRole): Promise<void> {
      return this.updateMember(memberId, { role })
    },

    async updateMember(
      memberId: string,
      patch: { name?: string; role?: PropertyRole },
    ): Promise<void> {
      const store = ensureStore()
      const member = store.members.find((m) => m.id === memberId)
      if (!member) throw new Error('MEMBER_NOT_FOUND')
      if (patch.role && member.role === 'owner' && patch.role !== 'owner') {
        const otherOwner = store.members.some(
          (m) => m.id !== memberId && m.role === 'owner' && m.status === 'active',
        )
        if (!otherOwner) throw new Error('LAST_OWNER_REQUIRED')
      }
      if (patch.role !== undefined) member.role = patch.role
      if (patch.name !== undefined) {
        const trimmed = patch.name.trim()
        member.name = trimmed
        if ((patch.role ?? member.role) === 'owner' && trimmed) {
          store.state.property.ownerName = trimmed
        }
      }
      recordAudit(
        store.state.property.id,
        'member.update',
        'property_member',
        memberId,
        { role: member.role, name: member.name },
      )
    },

    async toggleMemberStatus(
      memberId: string,
      status: 'active' | 'disabled',
    ): Promise<void> {
      const store = ensureStore()
      const member = store.members.find((m) => m.id === memberId)
      if (!member) throw new Error('MEMBER_NOT_FOUND')
      member.status = status
      recordAudit(
        store.state.property.id,
        'member.status_update',
        'property_member',
        memberId,
        { status },
      )
    },

    // ---- rooms ----
    async listRooms(): Promise<Room[]> {
      const s = ensure()
      return s.rooms
        .slice()
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder || a.number.localeCompare(b.number),
        )
        .map((room) => ({ ...room }))
    },

    async addRoom(input): Promise<Room> {
      const s = ensure()
      if (s.rooms.length >= s.property.roomLimit) {
        throw new Error('ROOM_LIMIT_REACHED')
      }
      if (s.rooms.some((room) => room.number === input.number)) {
        throw new Error('ROOM_EXISTS')
      }
      const sortOrder =
        s.rooms.reduce((max, room) => Math.max(max, room.sortOrder), 0) + 1
      const room: Room = {
        id: `room-${input.number}`,
        propertyId: s.property.id,
        number: input.number,
        rent: input.rent,
        status: 'vacant',
        sortOrder,
      }
      s.rooms.push(room)
      return { ...room }
    },

    async updateRoom(id, patch): Promise<Room> {
      const s = ensure()
      const room = findRoom(s, id)
      if (!room) throw new Error('ROOM_NOT_FOUND')
      Object.assign(room, patch)
      return { ...room }
    },

    async deleteRoom(roomId: RoomId): Promise<void> {
      const s = ensure()
      const room = findRoom(s, roomId)
      if (!room) throw new Error('ROOM_NOT_FOUND')
      if (activeTenantInRoom(s, roomId)) throw new Error('ROOM_OCCUPIED')
      if (
        s.bills.some((b) => b.roomId === roomId) ||
        s.adjustments.some((a) => a.roomId === roomId)
      ) {
        throw new Error('ROOM_HAS_HISTORY')
      }
      s.rooms = s.rooms.filter((r) => r.id !== roomId)
      recordAudit(s.property.id, 'room.delete', 'room', roomId)
    },

    // ---- tenants ----
    async listTenants(status?): Promise<Tenant[]> {
      const s = ensure()
      return s.tenants
        .filter((tenant) => (status ? tenant.status === status : true))
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((tenant) => ({ ...tenant }))
    },

    async getTenant(id): Promise<Tenant | null> {
      const tenant = ensure().tenants.find((t) => t.id === id)
      return tenant ? { ...tenant } : null
    },

    async addTenant(input: AddTenantInput): Promise<Tenant> {
      const s = ensure()
      const room = findRoom(s, input.roomId)
      if (!room) throw new Error('ROOM_NOT_FOUND')
      if (activeTenantInRoom(s, input.roomId)) throw new Error('ROOM_OCCUPIED')
      const tenant: Tenant = {
        id: nextId('tenant'),
        propertyId: s.property.id,
        name: input.name,
        phone: input.phone,
        roomId: input.roomId,
        status: 'active',
        moveInDate: input.moveInDate,
        depositAmount: input.depositAmount ?? 0,
        nidNumber: input.nidNumber,
        emergencyContact: input.emergencyContact,
        createdAt: nowIso(),
      }
      s.tenants.push(tenant)
      room.status = 'occupied'
      return { ...tenant }
    },

    async updateTenant(id, patch): Promise<Tenant> {
      const s = ensure()
      const tenant = s.tenants.find((t) => t.id === id)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      Object.assign(tenant, patch)
      return { ...tenant }
    },

    async shiftRoom(tenantId, newRoomId, effectiveDate): Promise<Tenant> {
      const s = ensure()
      const tenant = s.tenants.find((t) => t.id === tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'active') throw new Error('TENANT_ARCHIVED')
      const newRoom = findRoom(s, newRoomId)
      if (!newRoom) throw new Error('ROOM_NOT_FOUND')
      const holder = activeTenantInRoom(s, newRoomId)
      if (holder && holder.id !== tenantId) throw new Error('ROOM_OCCUPIED')

      const fromRoomId = tenant.roomId
      if (fromRoomId) {
        const fromRoom = findRoom(s, fromRoomId)
        if (fromRoom) fromRoom.status = 'vacant'
      }
      newRoom.status = 'occupied'
      tenant.roomId = newRoomId
      s.shifts.push({
        tenantId,
        fromRoomId,
        toRoomId: newRoomId,
        effectiveDate,
      })
      return { ...tenant }
    },

    async moveOut(tenantId, input: MoveOutInput): Promise<Tenant> {
      const s = ensure()
      const tenant = s.tenants.find((t) => t.id === tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'active') throw new Error('TENANT_ARCHIVED')
      if (tenant.roomId) {
        const room = findRoom(s, tenant.roomId)
        if (room) room.status = 'vacant'
      }
      tenant.status = 'archived'
      tenant.moveOutDate = input.date
      tenant.moveOutResolution = input.resolution
      if (input.note) tenant.moveOutNote = input.note
      return { ...tenant }
    },

    async deleteArchivedTenant(tenantId): Promise<void> {
      const s = ensure()
      const tenant = s.tenants.find((t) => t.id === tenantId)
      if (!tenant) throw new Error('TENANT_NOT_FOUND')
      if (tenant.status !== 'archived') throw new Error('TENANT_ACTIVE')
      const hasHistory =
        s.bills.some((bill) => bill.tenantId === tenantId) ||
        s.ledger.some((entry) => entry.tenantId === tenantId)
      if (hasHistory) throw new Error('TENANT_HAS_HISTORY')
      s.tenants = s.tenants.filter((t) => t.id !== tenantId)
    },

    async getTenantHistory(tenantId): Promise<HistoryEvent[]> {
      const s = ensure()
      const tenant = s.tenants.find((t) => t.id === tenantId)
      if (!tenant) return []
      const roomLabel = (id: RoomId | null): string =>
        id ? (findRoom(s, id)?.number ?? '') : ''

      const events: HistoryEvent[] = [
        {
          id: `hist-movein-${tenant.id}`,
          date: tenant.moveInDate,
          label: 'রুম যোগদান',
          detail: tenant.roomId
            ? `রুম ${roomLabel(tenant.roomId)}`
            : 'ভাড়াটে যোগ হয়েছে',
        },
      ]

      for (const bill of s.bills) {
        if (bill.tenantId !== tenantId) continue
        events.push({
          id: `hist-bill-${bill.id}`,
          date: bill.createdAt.slice(0, 10),
          label: 'মাসিক বিল',
          detail: `${bill.paperRef} · রুম ${roomLabel(bill.roomId)}`,
          amount: bill.total,
        })
      }
      for (const entry of s.ledger) {
        if (entry.tenantId !== tenantId || entry.voidedAt) continue
        events.push({
          id: `hist-pay-${entry.id}`,
          date: entry.paidAt,
          label: 'পেমেন্ট',
          detail: entry.method ?? '',
          amount: entry.amount,
        })
      }
      s.shifts.forEach((shift, index) => {
        if (shift.tenantId !== tenantId) return
        events.push({
          id: `hist-shift-${tenantId}-${index}`,
          date: shift.effectiveDate,
          label: 'রুম বদল',
          detail: `রুম ${roomLabel(shift.fromRoomId)} → রুম ${roomLabel(shift.toRoomId)}`,
        })
      })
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
      const s = ensure()
      const openBills = s.bills
        .filter(
          (bill) => bill.tenantId === tenantId && bill.total > bill.paidAmount,
        )
        .sort((a, b) => a.month.localeCompare(b.month))
        .map(cloneBill)
      const totalDue = openBills.reduce(
        (sum, bill) => sum + (bill.total - bill.paidAmount),
        0,
      )
      return { totalDue, openBills }
    },

    // ---- meters ----
    async getMeterEntry(month: MonthKey): Promise<MeterEntry | null> {
      const entry = ensure().meterEntries.get(month)
      return entry ? cloneMeterEntry(entry) : null
    },

    async saveMeterEntry(
      month: MonthKey,
      entry: MeterEntry,
    ): Promise<MeterEntry> {
      const s = ensure()
      const stored: MeterEntry = { ...cloneMeterEntry(entry), month }
      s.meterEntries.set(month, stored)
      return cloneMeterEntry(stored)
    },

    async getLastKnownReadings(
      month: MonthKey,
    ): Promise<{ rooms: Map<RoomId, number>; water: number }> {
      const s = ensure()
      const rooms = new Map<RoomId, number>()
      let water = 0
      for (const key of [...s.meterEntries.keys()]
        .filter((entryMonth) => entryMonth < month)
        .sort()) {
        const entry = s.meterEntries.get(key)!
        for (const row of entry.rooms) rooms.set(row.roomId, row.current)
        water = entry.water.current
      }
      return { rooms, water }
    },

    // ---- bills / monthly cycle ----
    async getActiveMonth(): Promise<MonthKey> {
      const s = ensure()
      const billed = new Set(s.bills.map((bill) => bill.month))
      const unfinished = [...s.meterEntries.keys()]
        .filter((month) => !billed.has(month))
        .sort()
      if (unfinished.length > 0) return unfinished[0]

      const billedMonths = [...billed].sort()
      const current = currentMonth()
      if (billedMonths.length > 0) {
        const next = addMonths(billedMonths[billedMonths.length - 1], 1)
        return next > current ? current : next
      }
      return current
    },

    async getLatestBilledMonth(): Promise<MonthKey | null> {
      const months = [
        ...new Set(ensure().bills.map((bill) => bill.month)),
      ].sort()
      return months.length > 0 ? months[months.length - 1] : null
    },

    async listDataMonths(): Promise<MonthKey[]> {
      const s = ensure()
      return [
        ...new Set([
          ...s.bills.map((bill) => bill.month),
          ...s.meterEntries.keys(),
        ]),
      ].sort()
    },

    async listBills(month: MonthKey): Promise<Bill[]> {
      const s = ensure()
      return sortBills(
        s,
        s.bills.filter((bill) => bill.month === month),
      ).map(cloneBill)
    },

    async getBill(id: BillId): Promise<Bill | null> {
      const bill = ensure().bills.find((b) => b.id === id)
      return bill ? cloneBill(bill) : null
    },

    async calculatePapers(month: MonthKey): Promise<Bill[]> {
      const s = ensure()
      const stored = s.bills.filter((bill) => bill.month === month)
      if (stored.length > 0) {
        return sortBills(s, stored).map(cloneBill)
      }

      const meterEntry = s.meterEntries.get(month)
      if (!meterEntry) throw new Error('NO_METER_ENTRY')

      const tenancyList = toTenancies(s.tenants)

      const built = buildMonthBills({
        month,
        property: s.property,
        rooms: s.rooms,
        tenancies: tenancyList,
        meterEntry,
        adjustmentsByRoom: new Map(),
        prevDueByRoom: computePrevDue(s, month),
        existingRefs: s.bills.map((bill) => bill.paperRef),
      })

      s.bills.push(...built)
      s.meterEntries.set(month, shiftReadings(meterEntry))
      recordAudit(s.property.id, 'bills.calculate', 'bill', month, {
        count: built.length,
      })
      return sortBills(s, built).map(cloneBill)
    },

    async unlockMonthBills(month: MonthKey): Promise<void> {
      const s = ensure()
      const monthBills = s.bills.filter((bill) => bill.month === month)
      const monthBillIds = new Set(monthBills.map((bill) => bill.id))
      const hasPayments =
        monthBills.some((bill) => bill.paidAmount > 0) ||
        s.ledger.some(
          (entry) => monthBillIds.has(entry.billId) && !entry.voidedAt,
        )
      if (hasPayments) {
        throw new Error('MONTH_HAS_PAYMENTS')
      }
      s.bills = s.bills.filter((bill) => bill.month !== month)
      recordAudit(s.property.id, 'bills.unlock', 'bill', month, {
        deleted: monthBills.length,
      })
    },

    async adjustBill(
      month,
      roomId,
      adjustment,
      kind = 'adjustment',
    ): Promise<Bill> {
      const s = ensure()
      const bill = s.bills.find((b) => b.month === month && b.roomId === roomId)
      if (!bill) throw new Error('BILL_NOT_FOUND')

      const record: Adjustment = {
        id: nextId('adj'),
        propertyId: s.property.id,
        month,
        roomId,
        label: adjustment.label,
        amount: adjustment.amount,
        note: adjustment.note,
        createdAt: nowIso(),
      }
      if (adjustment.units !== undefined) record.units = adjustment.units
      s.adjustments.push(record)

      bill.lines.push(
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
      )
      bill.total = bill.lines.reduce((sum, line) => sum + line.amount, 0)
      recalcBillPaid(s, bill)
      return cloneBill(bill)
    },

    async getPrevDueByRoom(month: MonthKey): Promise<Map<RoomId, number>> {
      return computePrevDue(ensure(), month)
    },

    // ---- ledger / collection ----
    async listLedger(month?): Promise<LedgerEntry[]> {
      const s = ensure()
      return s.ledger
        .filter((entry) => !entry.voidedAt && (month ? entry.month === month : true))
        .slice()
        .sort(
          (a, b) =>
            a.paidAt.localeCompare(b.paidAt) || a.id.localeCompare(b.id),
        )
        .map((entry) => ({ ...entry }))
    },

    async recordPayment(input: PaymentInput): Promise<LedgerEntry> {
      const s = ensure()
      const bill = s.bills.find((b) => b.id === input.billId)
      if (!bill) throw new Error('BILL_NOT_FOUND')
      const entry: LedgerEntry = {
        id: nextId('led'),
        propertyId: s.property.id,
        billId: bill.id,
        tenantId: bill.tenantId,
        month: bill.month,
        amount: input.amount,
        paidAt: input.paidAt,
        method: input.method,
        note: input.note,
        createdAt: nowIso(),
      }
      s.ledger.push(entry)
      recalcBillPaid(s, bill)
      recordAudit(s.property.id, 'payment.record', 'ledger_entry', entry.id, {
        billId: bill.id,
        amount: input.amount,
      })
      return { ...entry }
    },

    async voidPayment(ledgerId: string, reason: string): Promise<void> {
      const s = ensure()
      const entry = s.ledger.find((e) => e.id === ledgerId)
      if (!entry) throw new Error('LEDGER_NOT_FOUND')
      if (entry.voidedAt) return
      entry.voidedAt = nowIso()
      entry.voidedBy = currentUserId
      entry.voidReason = reason
      const bill = s.bills.find((b) => b.id === entry.billId)
      if (bill) recalcBillPaid(s, bill)
      recordAudit(s.property.id, 'payment.void', 'ledger_entry', ledgerId, {
        reason,
        amount: entry.amount,
      })
    },

    // ---- adjustments history ----
    async listAdjustments(month?): Promise<Adjustment[]> {
      const s = ensure()
      return s.adjustments
        .filter((adjustment) => (month ? adjustment.month === month : true))
        .slice()
        .sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        )
        .map((adjustment) => ({ ...adjustment }))
    },

    // ---- finance ----
    async listFinance(month?): Promise<FinanceEntry[]> {
      const s = ensure()
      return s.finance
        .filter((entry) => (month ? entry.date.slice(0, 7) === month : true))
        .slice()
        .sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        )
        .map((entry) => ({ ...entry }))
    },

    async addFinanceEntry(input: AddFinanceInput): Promise<FinanceEntry> {
      const s = ensure()
      const entry: FinanceEntry = {
        id: nextId('fin'),
        propertyId: s.property.id,
        kind: input.kind,
        category: input.category,
        amount: input.amount,
        date: input.date,
        note: input.note,
        createdAt: nowIso(),
      }
      s.finance.push(entry)
      return { ...entry }
    },

    async deleteFinanceEntry(id): Promise<void> {
      const s = ensure()
      s.finance = s.finance.filter((entry) => entry.id !== id)
    },

    // ---- derived views (always recomputed) ----
    async getDashboard(month: MonthKey): Promise<DashboardSnapshot> {
      const s = ensure()
      return dashboardSnapshot({
        bills: s.bills,
        ledger: s.ledger,
        expenses: s.finance,
        rooms: s.rooms,
        month,
        tenants: s.tenants.map((tenant) => ({
          id: tenant.id,
          name: tenant.name,
        })),
      })
    },

    async getMonthlyLedger(month: MonthKey): Promise<MonthlyLedgerRow[]> {
      const s = ensure()
      return sortBills(
        s,
        s.bills.filter((bill) => bill.month === month),
      ).map((bill) => ledgerRow(s, bill))
    },

    async getCashflow(months: MonthKey[]): Promise<CashflowRow[]> {
      const s = ensure()
      return cashflowSummary({
        bills: s.bills,
        ledger: s.ledger,
        finance: s.finance,
        months,
      })
    },

    // ---- audit & profile ----
    async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
      const s = ensure()
      return auditLogs
        .filter((log) => log.propertyId === s.property.id)
        .slice(0, limit)
        .map((log) => ({ ...log, detail: { ...log.detail } }))
    },

    async getProfileLanguage(): Promise<'bn' | 'en'> {
      return profileLanguage
    },

    async updateProfileLanguage(lang: 'bn' | 'en'): Promise<void> {
      profileLanguage = lang
    },

    // ---- super-admin (/admin) ----
    async isPlatformAdmin(): Promise<boolean> {
      return platformAdmin
    },

    async adminListAllProperties(): Promise<
      (Property & { ownerEmail?: string; roomCount?: number })[]
    > {
      const map = ensureStores()
      return [...map.values()].map((store) => ({
        ...cloneProperty(store.state.property),
        ownerEmail: store.ownerEmail,
        roomCount: store.state.rooms.length,
      }))
    },

    async adminReviewProperty(
      input: AdminReviewPropertyInput,
    ): Promise<Property> {
      const map = ensureStores()
      const store = map.get(input.propertyId)
      if (!store) throw new Error('PROPERTY_NOT_FOUND')
      const prop = store.state.property
      prop.approvalStatus = input.approvalStatus
      prop.planName = input.planName
      prop.roomLimit = input.roomLimit
      prop.subscriptionStatus = input.subscriptionStatus
      prop.subscriptionEndsAt = input.subscriptionEndsAt ?? undefined
      prop.rejectionReason = input.rejectionReason ?? undefined
      recordAudit(prop.id, 'admin.review_property', 'property', prop.id, {
        approvalStatus: input.approvalStatus,
        planName: input.planName,
        roomLimit: input.roomLimit,
        subscriptionStatus: input.subscriptionStatus,
      })
      return cloneProperty(prop)
    },

    async adminListUsers(): Promise<AdminUserSummary[]> {
      const map = ensureStores()
      return [
        {
          id: currentUserId,
          email: currentUserEmail,
          ownerName: DEMO_PROPERTY.ownerName,
          phone: DEMO_PROPERTY.ownerPhone,
          language: profileLanguage,
          propertyCount: map.size,
          createdAt: DEMO_PROPERTY.createdAt,
        },
      ]
    },

    async adminListAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
      return auditLogs
        .slice(0, limit)
        .map((log) => ({ ...log, detail: { ...log.detail } }))
    },

    // ---- demo ----
    async seedDemo(): Promise<void> {
      const demo = buildDemoState()
      const store = initStoreFromState(demo)
      stores = new Map([[demo.property.id, store]])
      activePropertyId = demo.property.id
      auditLogs = []
      sequence = 1
    },
  }
}
