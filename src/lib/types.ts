/**
 * RentFlow — domain types (single source of truth).
 *
 * Contract file: workers build against these types. Changes go through
 * the manager only. Numbers are plain ASCII numbers; Bangla display
 * formatting happens in src/lib/format.ts at the screen layer.
 */

/** '2026-08' — month the cycle belongs to. */
export type MonthKey = string

export type RoomId = string
export type TenantId = string
export type BillId = string

export type WaterSplitRule =
  | 'occupied_plus_one'
  | 'occupied_only'
  | 'fixed_per_room'
  | 'none'

export interface ExtraCharge {
  id: string
  label: string
  amount: number
}

export type PropertyApprovalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended'

export type PropertyPlanName =
  | 'free'
  | 'building'
  | 'starter'
  | 'pro'
  | 'enterprise'

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended'

export type PropertyRole = 'owner' | 'manager' | 'caretaker'

export interface Property {
  id: string
  /** আবাসিক ভবন — মিরপুর-১০ */
  name: string
  /** ৪৪/২ শাহ আলী বাগ, মিরপুর-১০, ঢাকা-১২১৬ */
  address: string
  /** রফিকুল ইসলাম */
  ownerName: string
  /** ০১৭১১-২৩৪৫৬৭ */
  ownerPhone: string
  /** ৳ per unit for electricity and water share */
  electricityRate: number
  /** ৳ per occupied room per month */
  wasteFee: number
  waterSplitRule: WaterSplitRule
  /** Fixed ৳ per room per month when waterSplitRule === 'fixed_per_room' */
  waterFixedFee: number
  /** Recurring extra charges added to each occupied room's monthly bill */
  extraCharges: ExtraCharge[]
  /** Whether payment receipts are enabled for this property */
  paymentReceiptEnabled: boolean
  /** Mid-month move-in rent rule. Default day_wise (property setting, not per-tenant quiz). */
  midMonthRule: 'day_wise' | 'full_month'
  approvalStatus: PropertyApprovalStatus
  rejectionReason?: string
  planName: PropertyPlanName
  roomLimit: number
  subscriptionStatus: SubscriptionStatus
  subscriptionEndsAt?: string
  createdAt: string
}

export interface PropertyMember {
  id: string
  propertyId: string
  userId: string
  email?: string
  name?: string
  role: PropertyRole
  status: 'active' | 'disabled'
  createdAt: string
}

export interface PropertyInvite {
  id: string
  propertyId: string
  email: string
  role: 'owner' | 'manager' | 'caretaker'
  token: string
  invitedBy: string
  status: 'pending' | 'accepted' | 'revoked'
  createdAt: string
  expiresAt: string
}

export interface AuditLogEntry {
  id: string
  propertyId: string | null
  actorId: string | null
  action: string
  entityType: string
  entityId?: string
  detail: Record<string, unknown>
  createdAt: string
}

export interface AdminUserMembership {
  memberId: string
  propertyId: string
  propertyName: string
  role: PropertyRole
  status: 'active' | 'disabled'
}

export interface AdminUserSummary {
  id: string
  email: string
  ownerName: string
  phone: string
  language: 'bn' | 'en'
  propertyCount: number
  isAdmin: boolean
  memberships: AdminUserMembership[]
  createdAt: string
}

export type RoomStatus = 'occupied' | 'vacant'

export interface Room {
  id: RoomId
  propertyId: string
  /** '102' — ASCII; display via format.ts */
  number: string
  /** Monthly rent for the room — ৳9,000 etc. */
  rent: number
  status: RoomStatus
  sortOrder: number
}

export type TenantStatus = 'active' | 'archived'

export interface Tenant {
  id: TenantId
  propertyId: string
  name: string
  /** ASCII digits — display via format.ts */
  phone: string
  /**
   * The room the tenant occupies. A tenant who has moved out KEEPS their last
   * room — `moveOutDate` bounds the tenancy interval, so the engine can still
   * bill their final month. `null` means there is no room to bill.
   */
  roomId: RoomId | null
  status: TenantStatus
  /** ISO date */
  moveInDate: string
  moveOutDate?: string
  /** due vs advance resolution at move-out */
  moveOutResolution?: 'refund' | 'hold' | 'adjust'
  moveOutNote?: string
  /** Security deposit held for the tenant */
  depositAmount: number
  nidNumber?: string
  emergencyContact?: string
  /** archived records kept 2 years */
  createdAt: string
}

/** One meter reading row. Room meters = electricity; building meter (roomId null) = water. */
export interface MeterReading {
  id: string
  propertyId: string
  month: MonthKey
  roomId: RoomId | null
  utility: 'electricity' | 'water'
  previous: number
  /** must be >= previous unless isReset is true — engine rejects negative usage */
  current: number
  isReset?: boolean
  recordedAt: string
}

/** Grouped view of screen 03: per-room electricity + one building water meter. */
export interface MeterEntry {
  month: MonthKey
  rooms: {
    roomId: RoomId
    roomNumber: string
    tenantName?: string
    previous: number
    current: number
    isReset?: boolean
  }[]
  water: { previous: number; current: number }
}

export type BillLineKind =
  | 'rent'
  | 'electricity'
  | 'water'
  | 'waste'
  | 'extra'
  | 'adjustment'
  | 'prev_due'

export interface BillLine {
  kind: BillLineKind
  /** Bangla label shown on screen/paper */
  label: string
  /** may be negative (adjustment credit) */
  amount: number
  /** e.g. '223 unit × 7.5' — engine keeps ASCII; screens format Bengali */
  detail?: string
  /**
   * Opening (pre-history) line — only meaningful on `prev_due` lines entered
   * through screen 18 to seed a carried balance from before RentFlow existed.
   * Genuine pre-history debt: the ledger carry-forward must NOT subtract it
   * (a `prev_due` line transferred into a later bill is subtracted instead).
   * Stored inside the existing `bills.lines` jsonb — no schema change.
   */
  opening?: boolean
}

export type BillStatus = 'due' | 'partial' | 'paid'

/** One monthly paper (bill) for one occupied room. Vacant rooms get no bill. */
export interface Bill {
  id: BillId
  propertyId: string
  month: MonthKey
  roomId: RoomId
  tenantId: TenantId
  lines: BillLine[]
  /** electricity + water lines total */
  utilitiesTotal: number
  total: number
  /** unique reference printed on the paper, e.g. RF-202608-102 */
  paperRef: string
  status: BillStatus
  paidAmount: number
  createdAt: string
}

/**
 * A payment recorded in the ledger.
 */
export interface LedgerEntry {
  id: string
  propertyId: string
  billId: BillId
  tenantId: TenantId
  month: MonthKey
  amount: number
  /** ISO date */
  paidAt: string
  /** cash / bkash / note — free text */
  method?: string
  note?: string
  voidedAt?: string
  voidedBy?: string
  voidReason?: string
  createdAt: string
}

/** Manual bill adjustment (screen 18). Applied in place — never regenerate bills. */
export interface Adjustment {
  id: string
  propertyId: string
  month: MonthKey
  roomId: RoomId
  label: string
  /** +/− ৳ */
  amount: number
  /**
   * The unit count of a 'units' adjustment (screen 18's extra-unit type).
   * Stored so the bill line's `detail` can carry it — a historical unit
   * figure comes from the stored bill, never from today's rate
   * (PRODUCTION.md §4.1). Absent for every other adjustment kind.
   */
  units?: number
  note?: string
  createdAt: string
}

export interface FinanceEntry {
  id: string
  propertyId: string
  kind: 'income' | 'expense'
  /** Bangla category label */
  category: string
  amount: number
  /** ISO date */
  date: string
  note?: string
  createdAt: string
}

/** Dashboard snapshot — always recomputed from engine + ledger, never stored. */
export interface DashboardSnapshot {
  month: MonthKey
  /** Σ (bill.total − paid) across open bills */
  dueTotal: number
  /** Σ ledger payments in the month */
  collectedTotal: number
  /** Σ expenses in the month */
  expenseTotal: number
  vacantRooms: number
  totalRooms: number
  /** open due rows for the preview list */
  dueList: {
    tenantId: TenantId
    tenantName: string
    roomNumber: string
    amount: number
  }[]
}

/** One row of screen 22 — monthly summary ledger (A4 landscape print). */
export interface MonthlyLedgerRow {
  roomNumber: string
  tenantName: string
  rent: number
  utilitiesTotal: number
  wasteFee: number
  adjustments: number
  prevDue: number
  total: number
  paid: number
  status: BillStatus
  paperRef: string
}

/** Screen 28 — cashflow summary rows per month. */
export interface CashflowRow {
  month: MonthKey
  billed: number
  collected: number
  /** cash-basis income = collected rent + manual finance income entries */
  income: number
  expenses: number
  net: number
}

/** Screen 16 — tenant history events. */
export interface HistoryEvent {
  id: string
  date: string
  /** Bangla event label — 'রুম বদল', 'মাসিক বিল', 'পেমেন্ট', 'মুভ-আউট'… */
  label: string
  detail: string
  amount?: number
}
