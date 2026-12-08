/**
 * RentFlow — repository contract.
 *
 * The app talks to data ONLY through this interface. Implementations:
 * - src/lib/repository/memory.ts — in-memory, seeded with §9 demo data (build/test).
 * - src/lib/repository/supabase.ts — Supabase Postgres + Auth (production).
 * Swapping the backend stays mechanical (AI Studio pass / stack change).
 *
 * Monthly cycle semantics (handoff §8, §10, §14 — locked):
 * - Print-then-collect: calculatePapers(month) → print (04/21) → recordPayment later.
 * - calculatePapers shifts readings (previous ← current) after building papers.
 * - adjustBill updates the ledger in place. NEVER regenerate bills as correction.
 * - recordPayment stores a ledger entry only.
 * - Next month's prev_due comes from the ledger; absent when nothing is leftover.
 * - getActiveMonth is the DRAFT month screen 03 opens; every bill-side screen
 *   resolves its month as ?month= → getLatestBilledMonth() → getActiveMonth().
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
} from '../types';

export interface CreatePropertyInput {
  name: string;
  address?: string;
  ownerName?: string;
  ownerPhone?: string;
  electricityRate?: number;
  wasteFee?: number;
  waterSplitRule?: Property['waterSplitRule'];
  waterFixedFee?: number;
  midMonthRule?: Property['midMonthRule'];
}

export interface AddTenantInput {
  name: string;
  phone: string;
  roomId: RoomId;
  moveInDate: string;
  depositAmount?: number;
  nidNumber?: string;
  emergencyContact?: string;
  /** optional mid-month move-in day for day-wise rent; engine reads moveInDate */
}

export interface MoveOutInput {
  date: string;
  resolution: 'refund' | 'hold' | 'adjust';
  note?: string;
}

export interface PaymentInput {
  billId: BillId;
  amount: number;
  paidAt: string;
  method?: string;
  note?: string;
}

export interface AddFinanceInput {
  kind: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  note?: string;
}

export interface AdminReviewPropertyInput {
  propertyId: string;
  approvalStatus: PropertyApprovalStatus;
  planName: PropertyPlanName;
  roomLimit: number;
  subscriptionStatus: SubscriptionStatus;
  subscriptionEndsAt?: string | null;
  rejectionReason?: string | null;
}

export interface AdminUpdateUserInput {
  userId: string;
  ownerName: string;
  phone: string;
  language: 'bn' | 'en';
  isAdmin: boolean;
}

export interface AdminManageMembershipInput {
  userId: string;
  propertyId: string;
  role: PropertyRole;
  status: 'active' | 'disabled';
  remove?: boolean;
}

export interface AdminCreatePropertyInput {
  ownerId: string;
  name: string;
  address?: string;
  ownerPhone?: string;
  planName: PropertyPlanName;
  roomLimit: number;
  approvalStatus: PropertyApprovalStatus;
  subscriptionStatus: SubscriptionStatus;
  subscriptionEndsAt?: string | null;
}

export interface AdminCreateOrInviteUserInput {
  mode: 'create' | 'invite';
  email: string;
  password?: string;
  ownerName?: string;
  phone?: string;
  language?: 'bn' | 'en';
  isAdmin?: boolean;
  role?: PropertyRole;
  existingPropertyId?: string;
  newProperty?: {
    name: string;
    address?: string;
    planName?: PropertyPlanName;
    roomLimit?: number;
    approvalStatus?: PropertyApprovalStatus;
    subscriptionStatus?: SubscriptionStatus;
  };
}

export interface AdminCreateOrInviteUserResult {
  userId?: string;
  propertyId?: string;
  invite?: PropertyInvite;
  emailSent?: boolean;
}

export interface RentFlowRepository {
  // ---- multi-property context & lifecycle ----
  listMyProperties(): Promise<(Property & { role: PropertyRole })[]>;
  getActivePropertyId(): string | null;
  setActivePropertyId(id: string | null): void;
  createProperty(input: CreatePropertyInput): Promise<Property>;
  resetContext(): void;

  // ---- property / settings (screen 31) ----
  getProperty(): Promise<Property>;
  updateProperty(
    patch: Partial<
      Omit<
        Property,
        | 'id'
        | 'createdAt'
        | 'approvalStatus'
        | 'rejectionReason'
        | 'planName'
        | 'roomLimit'
        | 'subscriptionStatus'
        | 'subscriptionEndsAt'
      >
    >,
  ): Promise<Property>;

  // ---- RBAC & team ----
  getMyRole(): Promise<PropertyRole | null>;
  listMembers(): Promise<PropertyMember[]>;
  inviteMember(input: {
    email: string;
    role: PropertyRole;
  }): Promise<PropertyInvite>;
  listInvites(): Promise<PropertyInvite[]>;
  revokeInvite(inviteId: string): Promise<void>;
  acceptInvite(token: string): Promise<string>;
  updateMemberRole(memberId: string, role: PropertyRole): Promise<void>;
  updateMember(
    memberId: string,
    patch: { name?: string; role?: PropertyRole },
  ): Promise<void>;
  toggleMemberStatus(
    memberId: string,
    status: 'active' | 'disabled',
  ): Promise<void>;

  // ---- rooms (screens 07, 30) ----
  listRooms(): Promise<Room[]>;
  addRoom(input: { number: string; rent: number }): Promise<Room>;
  updateRoom(
    id: RoomId,
    patch: Partial<Pick<Room, 'number' | 'rent' | 'status' | 'sortOrder'>>,
  ): Promise<Room>;
  deleteRoom(roomId: RoomId): Promise<void>;

  // ---- tenants (screens 09–16) ----
  listTenants(status?: 'active' | 'archived'): Promise<Tenant[]>;
  getTenant(id: TenantId): Promise<Tenant | null>;
  addTenant(input: AddTenantInput): Promise<Tenant>;
  updateTenant(
    id: TenantId,
    patch: Partial<
      Pick<
        Tenant,
        'name' | 'phone' | 'depositAmount' | 'nidNumber' | 'emergencyContact'
      >
    >,
  ): Promise<Tenant>;
  /** screen 13 — room shift, tenant stays active */
  shiftRoom(
    tenantId: TenantId,
    newRoomId: RoomId,
    effectiveDate: string,
  ): Promise<Tenant>;
  /**
   * screen 14 — move out; the room becomes vacant and the tenant is archived.
   * The archived tenant KEEPS the room: `moveOutDate` bounds the tenancy
   * interval, so the engine can bill the final month (rent + utilities) of
   * the tenant who moved out. A room can still be re-let — the occupancy
   * guard only looks at ACTIVE tenants.
   */
  moveOut(tenantId: TenantId, input: MoveOutInput): Promise<Tenant>;
  /** active tenants cannot be deleted — must move out first */
  deleteArchivedTenant(tenantId: TenantId): Promise<void>;
  /** screen 16 */
  getTenantHistory(tenantId: TenantId): Promise<HistoryEvent[]>;
  getTenantTotalDue(
    tenantId: TenantId,
  ): Promise<{ totalDue: number; openBills: Bill[] }>;

  // ---- meters (screen 03) ----
  getMeterEntry(month: MonthKey): Promise<MeterEntry | null>;
  saveMeterEntry(month: MonthKey, entry: MeterEntry): Promise<MeterEntry>;
  /**
   * Latest known `current` per room electricity meter and for the building
   * water meter, taken from the saved meter entries of months STRICTLY EARLIER
   * than `month`. Missing rooms map to nothing (callers fall back to 0).
   */
  getLastKnownReadings(
    month: MonthKey,
  ): Promise<{ rooms: Map<RoomId, number>; water: number }>;

  // ---- bills / monthly cycle (screens 17, 18, 04, 21) ----
  listBills(month: MonthKey): Promise<Bill[]>;
  getBill(id: BillId): Promise<Bill | null>;
  getActiveMonth(): Promise<MonthKey>;
  getLatestBilledMonth(): Promise<MonthKey | null>;
  listDataMonths(): Promise<MonthKey[]>;
  calculatePapers(month: MonthKey): Promise<Bill[]>;
  unlockMonthBills(month: MonthKey): Promise<void>;
  adjustBill(
    month: MonthKey,
    roomId: RoomId,
    adjustment: { label: string; amount: number; note?: string; units?: number },
    kind?: 'adjustment' | 'prev_due',
  ): Promise<Bill>;
  /** roomId → carried leftover due entering this month (ledger-derived) */
  getPrevDueByRoom(month: MonthKey): Promise<Map<RoomId, number>>;

  // ---- ledger / collection (screens 19, 20, 22) ----
  listLedger(month?: MonthKey): Promise<LedgerEntry[]>;
  recordPayment(input: PaymentInput): Promise<LedgerEntry>;
  voidPayment(ledgerId: string, reason: string): Promise<void>;

  // ---- adjustments history (screen 18 list) ----
  listAdjustments(month?: MonthKey): Promise<Adjustment[]>;

  // ---- finance (screens 26–28) ----
  listFinance(month?: MonthKey): Promise<FinanceEntry[]>;
  addFinanceEntry(input: AddFinanceInput): Promise<FinanceEntry>;
  deleteFinanceEntry(id: string): Promise<void>;

  // ---- derived views (screens 02, 22, 28) — always recomputed ----
  getDashboard(month: MonthKey): Promise<DashboardSnapshot>;
  getMonthlyLedger(month: MonthKey): Promise<MonthlyLedgerRow[]>;
  getCashflow(months: MonthKey[]): Promise<CashflowRow[]>;

  // ---- audit & profile ----
  listAuditLogs(limit?: number): Promise<AuditLogEntry[]>;
  getProfileLanguage(): Promise<'bn' | 'en'>;
  updateProfileLanguage(lang: 'bn' | 'en'): Promise<void>;

  // ---- super-admin (/admin) ----
  isPlatformAdmin(): Promise<boolean>;
  adminListAllProperties(): Promise<
    (Property & { ownerEmail?: string; roomCount?: number })[]
  >;
  adminReviewProperty(input: AdminReviewPropertyInput): Promise<Property>;
  adminListUsers(): Promise<AdminUserSummary[]>;
  adminUpdateUser(input: AdminUpdateUserInput): Promise<void>;
  adminManageMembership(input: AdminManageMembershipInput): Promise<void>;
  adminCreateProperty(input: AdminCreatePropertyInput): Promise<Property>;
  adminCreateOrInviteUser(
    input: AdminCreateOrInviteUserInput,
  ): Promise<AdminCreateOrInviteUserResult>;
  adminListAuditLogs(limit?: number): Promise<AuditLogEntry[]>;

  // ---- demo ----
  /** §9 canonical demo data (memory impl only; supabase impl throws or guards dev-only). */
  seedDemo(): Promise<void>;
}
