import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryRepository } from './memory';
import type { RentFlowRepository } from './types';
import { cycleTotal, dashboardSnapshot, shiftReadings, waterShareUnits } from '../engine';
import { DEMO_MONTH, DEMO_PREV_DUES, buildDemoState } from '../seed/demo';
import { currentMonth } from '../view';
import type { Bill, MeterEntry, MonthKey } from '../types';

const amountOf = (bill: Bill, kind: string): number =>
  bill.lines.filter((line) => line.kind === kind).reduce((sum, line) => sum + line.amount, 0);

const expectedTable = [
  { room: '102', rent: 9000, electricity: 923, water: 625, waste: 200, prevDue: 4200, utilitiesTotal: 1548, total: 14948, paid: 6673, status: 'partial' },
  { room: '103', rent: 9500, electricity: 600, water: 625, waste: 200, prevDue: 2500, utilitiesTotal: 1225, total: 13425, paid: 10627, status: 'partial' },
  { room: '104', rent: 10000, electricity: 675, water: 625, waste: 200, prevDue: 0, utilitiesTotal: 1300, total: 11500, paid: 11625, status: 'paid' },
  { room: '105', rent: 8500, electricity: 525, water: 625, waste: 200, prevDue: 4900, utilitiesTotal: 1150, total: 14750, paid: 0, status: 'due' },
  { room: '107', rent: 10500, electricity: 825, water: 625, waste: 200, prevDue: 0, utilitiesTotal: 1450, total: 12150, paid: 13275, status: 'paid' },
] as const;

describe('memory repository — demo seed', () => {
  let repo: RentFlowRepository;

  beforeEach(async () => {
    repo = createMemoryRepository();
    await repo.seedDemo();
  });

  it('calculatePapers builds one paper per occupied room and none for vacant 106', async () => {
    const bills = await repo.calculatePapers(DEMO_MONTH);
    const rooms = await repo.listRooms();
    const roomNumbers = bills.map((bill) => rooms.find((room) => room.id === bill.roomId)?.number);

    expect(bills).toHaveLength(5);
    expect(roomNumbers).toEqual(['102', '103', '104', '105', '107']);
    expect(bills.some((bill) => bill.roomId === 'room-106')).toBe(false);
  });

  it('matches the engine-computed per-room table', async () => {
    const bills = await repo.calculatePapers(DEMO_MONTH);
    const rooms = await repo.listRooms();
    const byNumber = new Map(bills.map((bill) => [rooms.find((room) => room.id === bill.roomId)?.number, bill]));

    for (const expected of expectedTable) {
      const bill = byNumber.get(expected.room);
      expect(bill, `room ${expected.room}`).toBeDefined();
      expect(amountOf(bill!, 'rent')).toBe(expected.rent);
      expect(amountOf(bill!, 'electricity')).toBe(expected.electricity);
      expect(amountOf(bill!, 'water')).toBe(expected.water);
      expect(amountOf(bill!, 'waste')).toBe(expected.waste);
      expect(amountOf(bill!, 'prev_due')).toBe(expected.prevDue);
      expect(bill!.utilitiesTotal).toBe(expected.utilitiesTotal);
      expect(bill!.total).toBe(expected.total);
      expect(bill!.paidAmount).toBe(expected.paid);
      expect(bill!.status).toBe(expected.status);
      expect(bill!.paperRef).toBe(`RF-202608-${expected.room}`);
    }
  });

  it('bills the same papers the engine builds from the seed fixture', async () => {
    const stored = await repo.calculatePapers(DEMO_MONTH);
    const fixture = buildDemoState().bills.filter((bill) => bill.month === DEMO_MONTH);
    for (const expected of fixture) {
      const actual = stored.find((bill) => bill.id === expected.id);
      expect(actual?.lines).toEqual(expected.lines);
      expect(actual?.total).toBe(expected.total);
    }
  });

  it('cycleTotal = Σ totals = ৳66,773 (engine math without loan)', async () => {
    const bills = await repo.calculatePapers(DEMO_MONTH);
    expect(cycleTotal(bills)).toBe(66773);
    expect(bills.reduce((sum, bill) => sum + bill.total, 0)).toBe(66773);
  });

  it('is idempotent — re-calling calculatePapers returns the stored papers', async () => {
    const first = await repo.calculatePapers(DEMO_MONTH);
    const second = await repo.calculatePapers(DEMO_MONTH);
    expect(second.map((bill) => bill.paperRef)).toEqual(first.map((bill) => bill.paperRef));
    expect(second.map((bill) => bill.total)).toEqual(first.map((bill) => bill.total));
    expect((await repo.listBills(DEMO_MONTH)).length).toBe(5);
  });

  it('seed carried dues entering August are রাহাত 4,200 · সাব্বির 2,500 · মেহেদী 4,900', async () => {
    const prevDue = await repo.getPrevDueByRoom(DEMO_MONTH);
    expect(prevDue.get('room-102')).toBe(DEMO_PREV_DUES['102']);
    expect(prevDue.get('room-103')).toBe(DEMO_PREV_DUES['103']);
    expect(prevDue.get('room-105')).toBe(DEMO_PREV_DUES['105']);
    expect(prevDue.size).toBe(3);
  });

  it('recordPayment updates paidAmount and status', async () => {
    const bills = await repo.calculatePapers(DEMO_MONTH);
    const dueBill = bills.find((bill) => bill.id === '2026-08-105')!;

    const partial = await repo.recordPayment({ billId: dueBill.id, amount: 1000, paidAt: '2026-08-20', method: 'bkash' });
    expect(partial.month).toBe(DEMO_MONTH);
    let after = (await repo.getBill(dueBill.id))!;
    expect(after.paidAmount).toBe(1000);
    expect(after.status).toBe('partial');

    await repo.recordPayment({ billId: dueBill.id, amount: 13750, paidAt: '2026-08-21', method: 'cash' });
    after = (await repo.getBill(dueBill.id))!;
    expect(after.paidAmount).toBe(14750);
    expect(after.status).toBe('paid');

    const augustCollected = (await repo.listLedger(DEMO_MONTH)).reduce((sum, entry) => sum + entry.amount, 0);
    expect(augustCollected).toBe(42200 + 14750);
  });

  it('adjustBill updates the stored bill in place and never regenerates', async () => {
    const before = await repo.calculatePapers(DEMO_MONTH);
    const target = before.find((bill) => bill.id === '2026-08-104')!;

    const adjusted = await repo.adjustBill(DEMO_MONTH, 'room-104', { label: 'নতুন কল', amount: 500 });
    expect(adjusted.id).toBe(target.id);
    expect(adjusted.paperRef).toBe(target.paperRef);
    expect(adjusted.total).toBe(target.total + 500);
    expect(adjusted.lines.at(-1)).toMatchObject({ kind: 'adjustment', amount: 500, detail: 'নতুন কল' });

    const stored = (await repo.getBill(target.id))!;
    expect(stored.total).toBe(12000);
    const other = (await repo.getBill('2026-08-105'))!;
    expect(other.total).toBe(14750);
    expect(await repo.listAdjustments(DEMO_MONTH)).toHaveLength(1);
  });

  it('getPrevDueByRoom(2026-09) carries August leftovers from the ledger', async () => {
    await repo.calculatePapers(DEMO_MONTH);
    const prevDue = await repo.getPrevDueByRoom('2026-09');
    expect(prevDue.get('room-102')).toBe(14948 - 6673);
    expect(prevDue.get('room-103')).toBe(13425 - 10627);
    expect(prevDue.get('room-104')).toBe(11500 - 11625);
    expect(prevDue.get('room-105')).toBe(14750 - 0);
    expect(prevDue.get('room-107')).toBe(12150 - 13275);
  });

  it('builds a later month on demand, carrying August prev due and shifting readings', async () => {
    const augustMeter = (await repo.getMeterEntry(DEMO_MONTH))!;
    const september: MeterEntry = {
      month: '2026-09',
      rooms: augustMeter.rooms.map((room) => ({ ...room, previous: room.current, current: room.current + 40 })),
      water: { previous: augustMeter.water.current, current: augustMeter.water.current + 60 },
    };
    await repo.saveMeterEntry('2026-09', september);

    const bills = await repo.calculatePapers('2026-09');
    expect(bills).toHaveLength(5);
    const b102 = bills.find((bill) => bill.id === '2026-09-102')!;
    expect(amountOf(b102, 'prev_due')).toBe(8275);
    expect(amountOf(b102, 'electricity')).toBe(300); // 40 × 7.5
    expect(amountOf(b102, 'water')).toBe(75); // 60 ÷ 6 = 10 units × 7.5

    const shifted = (await repo.getMeterEntry('2026-09'))!;
    expect(shifted.rooms.find((room) => room.roomId === 'room-102')).toMatchObject({ previous: 3408, current: 3408 });
  });

  it('getDashboard equals the engine snapshot and the known §9 figures', async () => {
    await repo.calculatePapers(DEMO_MONTH);

    const snapshot = await repo.getDashboard(DEMO_MONTH);
    expect(snapshot.dueTotal).toBe(25823);
    expect(snapshot.collectedTotal).toBe(42200);
    expect(snapshot.expenseTotal).toBe(9400);
    expect(snapshot.vacantRooms).toBe(1);
    expect(snapshot.totalRooms).toBe(6);
    expect(snapshot.dueList.map((row) => row.amount)).toEqual([14750, 8275, 2798]);
    expect(snapshot.dueList.map((row) => row.roomNumber)).toEqual(['105', '102', '103']);

    const fixture = buildDemoState();
    const engineSnapshot = dashboardSnapshot({
      bills: fixture.bills,
      ledger: fixture.ledger,
      expenses: fixture.finance,
      rooms: fixture.rooms,
      month: DEMO_MONTH,
      tenants: fixture.tenants.map((tenant) => ({ id: tenant.id, name: tenant.name })),
    });
    expect(snapshot).toEqual(engineSnapshot);
  });

  it('getMonthlyLedger assembles the screen-22 rows', async () => {
    await repo.calculatePapers(DEMO_MONTH);
    const rows = await repo.getMonthlyLedger(DEMO_MONTH);
    expect(rows.map((row) => row.roomNumber)).toEqual(['102', '103', '104', '105', '107']);
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(66773);
    expect(rows.reduce((sum, row) => sum + row.paid, 0)).toBe(42200);
    expect(rows.find((row) => row.roomNumber === '102')?.paperRef).toBe('RF-202608-102');
  });

  it('getCashflow recomputes billed/collected/expenses/net per month', async () => {
    await repo.calculatePapers(DEMO_MONTH);
    const [july, august] = await repo.getCashflow(['2026-07', '2026-08']);
    expect(july).toEqual({ month: '2026-07', billed: 47500, collected: 35900, income: 35900, expenses: 0, net: 35900 });
    expect(august).toEqual({ month: '2026-08', billed: 66773, collected: 42200, income: 42200, expenses: 9400, net: 32800 });
  });

  it('listTenants filters active/archived and blocks deleting an active tenant', async () => {
    const active = await repo.listTenants('active');
    const archived = await repo.listTenants('archived');
    expect(active).toHaveLength(5);
    expect(archived.map((tenant) => tenant.name)).toEqual(['শামীম রেজা']);
    expect(archived[0].moveOutResolution).toBe('hold');

    await expect(repo.deleteArchivedTenant('tenant-rahat')).rejects.toThrow('TENANT_ACTIVE');
    await repo.deleteArchivedTenant('tenant-shamim');
    expect(await repo.listTenants('archived')).toHaveLength(0);
  });

  it('deleteArchivedTenant refuses when the tenant has bills or ledger history', async () => {
    await repo.moveOut('tenant-rahat', { date: '2026-09-30', resolution: 'hold' });

    await expect(repo.deleteArchivedTenant('tenant-rahat')).rejects.toThrow('TENANT_HAS_HISTORY');
    expect(await repo.getTenant('tenant-rahat')).not.toBeNull();
    expect((await repo.listBills(DEMO_MONTH)).some((bill) => bill.tenantId === 'tenant-rahat')).toBe(true);
  });

  it('shiftRoom and moveOut mutate tenant + room status and show up in history', async () => {
    const shifted = await repo.shiftRoom('tenant-rahat', 'room-106', '2026-09-01');
    expect(shifted.roomId).toBe('room-106');
    const rooms = await repo.listRooms();
    expect(rooms.find((room) => room.id === 'room-102')?.status).toBe('vacant');
    expect(rooms.find((room) => room.id === 'room-106')?.status).toBe('occupied');

    const history = await repo.getTenantHistory('tenant-rahat');
    expect(history.some((event) => event.label === 'রুম বদল')).toBe(true);

    const archived = await repo.moveOut('tenant-rahat', { date: '2026-09-30', resolution: 'refund', note: 'জমা ফেরত' });
    expect(archived.status).toBe('archived');
    expect(archived.roomId).toBe('room-106');
    expect(archived.moveOutDate).toBe('2026-09-30');
    expect((await repo.listRooms()).find((room) => room.id === 'room-106')?.status).toBe('vacant');
    const after = await repo.getTenantHistory('tenant-rahat');
    expect(after.some((event) => event.label === 'মুভ-আউট')).toBe(true);
  });

  it('seedDemo resets a mutated repository back to the demo state', async () => {
    await repo.calculatePapers(DEMO_MONTH);
    await repo.adjustBill(DEMO_MONTH, 'room-104', { label: 'পরীক্ষা', amount: 999 });
    await repo.seedDemo();
    const bills = await repo.calculatePapers(DEMO_MONTH);
    expect(bills.find((bill) => bill.id === '2026-08-104')?.total).toBe(11500);
    expect(await repo.listAdjustments()).toHaveLength(0);
    expect((await repo.listLedger(DEMO_MONTH)).length).toBe(4);
  });

  it('does not use Math.random for demo ids', async () => {
    const first = await repo.calculatePapers(DEMO_MONTH);
    await repo.seedDemo();
    const second = await repo.calculatePapers(DEMO_MONTH);
    expect(second.map((bill) => bill.id)).toEqual(first.map((bill) => bill.id));
    expect(second.map((bill) => bill.paperRef)).toEqual(first.map((bill) => bill.paperRef));
  });
});

describe('enterprise capabilities — memory repository', () => {
  it('supports multi-property creation, switching, and context isolation', async () => {
    const repo = createMemoryRepository();
    await repo.seedDemo();
    const list1 = await repo.listMyProperties();
    expect(list1).toHaveLength(1);
    expect(list1[0].role).toBe('owner');

    const created = await repo.createProperty({ name: 'দ্বিতীয় বাড়ি', address: 'উত্তরা' });
    expect(created.approvalStatus).toBe('pending');
    expect(created.planName).toBe('free');
    expect(created.roomLimit).toBe(5);
    expect(repo.getActivePropertyId()).toBe(created.id);
    expect(await repo.listRooms()).toHaveLength(0);

    const list2 = await repo.listMyProperties();
    expect(list2).toHaveLength(2);

    repo.setActivePropertyId(list1[0].id);
    expect((await repo.listRooms()).length).toBe(6);

    repo.resetContext();
    expect(repo.getActivePropertyId()).toBeNull();
  });

  it('supports RBAC invites, acceptance, role updates, and status toggling', async () => {
    const repo = createMemoryRepository();
    await repo.seedDemo();

    expect(await repo.getMyRole()).toBe('owner');
    const invite = await repo.inviteMember({ email: 'Manager@Example.com', role: 'manager' });
    expect(invite.email).toBe('manager@example.com');
    expect(invite.status).toBe('pending');
    expect(await repo.listInvites()).toHaveLength(1);

    const propId = await repo.acceptInvite(invite.token);
    expect(propId).toBe((await repo.getProperty()).id);

    const members = await repo.listMembers();
    const mgr = members.find((m) => m.email === 'manager@example.com')!;
    expect(mgr.role).toBe('manager');

    await repo.updateMemberRole(mgr.id, 'caretaker');
    await repo.toggleMemberStatus(mgr.id, 'disabled');
    const updated = (await repo.listMembers()).find((m) => m.id === mgr.id)!;
    expect(updated.role).toBe('caretaker');
    expect(updated.status).toBe('disabled');
  });

  it('enforces roomLimit, deletes vacant rooms without history, and rejects rooms with history', async () => {
    const repo = createMemoryRepository({ seed: false });
    const prop = await repo.getProperty();
    await repo.adminReviewProperty({
      propertyId: prop.id,
      approvalStatus: 'approved',
      planName: 'free',
      roomLimit: 2,
      subscriptionStatus: 'active',
    });

    const r1 = await repo.addRoom({ number: '101', rent: 5000 });
    const r2 = await repo.addRoom({ number: '102', rent: 6000 });
    await expect(repo.addRoom({ number: '103', rent: 7000 })).rejects.toThrow('ROOM_LIMIT_REACHED');

    await repo.deleteRoom(r2.id);
    expect(await repo.listRooms()).toHaveLength(1);

    await repo.addTenant({ name: 'ক', phone: '017', roomId: r1.id, moveInDate: '2026-01-01', depositAmount: 10000 });
    await expect(repo.deleteRoom(r1.id)).rejects.toThrow('ROOM_OCCUPIED');
  });

  it('voidPayment recalculates bill status/paidAmount and unlockMonthBills checks payments', async () => {
    const repo = createMemoryRepository({ seed: false });
    await repo.updateProperty({ electricityRate: 10, wasteFee: 100 });
    const r = await repo.addRoom({ number: '101', rent: 5000 });
    const t = await repo.addTenant({
      name: 'জমা ভাড়াটে',
      phone: '01711111111',
      roomId: r.id,
      moveInDate: '2026-01-01',
      depositAmount: 10000,
    });
    expect(t.depositAmount).toBe(10000);

    await repo.saveMeterEntry('2026-08', {
      month: '2026-08',
      rooms: [{ roomId: r.id, roomNumber: '101', previous: 0, current: 10 }],
      water: { previous: 0, current: 0 },
    });
    const [bill] = await repo.calculatePapers('2026-08');

    const led = await repo.recordPayment({ billId: bill.id, amount: bill.total, paidAt: '2026-08-15', method: 'cash' });
    expect((await repo.getBill(bill.id))?.status).toBe('paid');
    await expect(repo.unlockMonthBills('2026-08')).rejects.toThrow('MONTH_HAS_PAYMENTS');

    await repo.voidPayment(led.id, 'ভুল এন্ট্রি');
    const afterVoid = (await repo.getBill(bill.id))!;
    expect(afterVoid.paidAmount).toBe(0);
    expect(afterVoid.status).toBe('due');
    expect(await repo.listLedger('2026-08')).toHaveLength(0);

    const dueInfo = await repo.getTenantTotalDue(t.id);
    expect(dueInfo.totalDue).toBe(bill.total);
    expect(dueInfo.openBills).toHaveLength(1);

    await repo.unlockMonthBills('2026-08');
    expect(await repo.listBills('2026-08')).toHaveLength(0);
  });

  it('supports super-admin property review and audit logs', async () => {
    const repo = createMemoryRepository();
    await repo.seedDemo();
    const created = await repo.createProperty({ name: 'নতুন ভবন' });
    expect(await repo.isPlatformAdmin()).toBe(true);

    const reviewed = await repo.adminReviewProperty({
      propertyId: created.id,
      approvalStatus: 'approved',
      planName: 'pro',
      roomLimit: 25,
      subscriptionStatus: 'active',
    });
    expect(reviewed.approvalStatus).toBe('approved');
    expect(reviewed.planName).toBe('pro');
    expect(reviewed.roomLimit).toBe(25);

    const allProps = await repo.adminListAllProperties();
    expect(allProps.some((p) => p.id === created.id && p.approvalStatus === 'approved')).toBe(true);
    expect((await repo.adminListUsers()).length).toBeGreaterThan(0);
    expect((await repo.adminListAuditLogs()).length).toBeGreaterThan(0);
  });

  it('supports admin user management, membership management, building plan, and owner invites', async () => {
    const repo = createMemoryRepository();
    await repo.seedDemo();

    const createdResult = await repo.adminCreateOrInviteUser({
      mode: 'create',
      email: 'building-owner@example.com',
      password: 'Password123!',
      ownerName: 'নাদিম হাসান',
      phone: '01711223344',
      language: 'en',
      isAdmin: false,
      newProperty: {
        name: 'শ্যামলী টাওয়ার',
        address: 'শ্যামলী, ঢাকা',
        planName: 'building',
        roomLimit: 12,
        approvalStatus: 'approved',
        subscriptionStatus: 'active',
      },
    });
    expect(createdResult.userId).toBeTruthy();
    expect(createdResult.propertyId).toBeTruthy();

    let users = await repo.adminListUsers();
    const nadim = users.find((u) => u.id === createdResult.userId)!;
    expect(nadim.isAdmin).toBe(false);
    expect(nadim.language).toBe('en');
    expect(nadim.memberships).toHaveLength(1);
    expect(nadim.memberships[0]).toMatchObject({
      propertyId: createdResult.propertyId,
      propertyName: 'শ্যামলী টাওয়ার',
      role: 'owner',
      status: 'active',
    });

    // Cannot remove the last platform admin
    const primaryAdmin = users.find((u) => u.isAdmin)!;
    await expect(
      repo.adminUpdateUser({
        userId: primaryAdmin.id,
        ownerName: primaryAdmin.ownerName,
        phone: primaryAdmin.phone,
        language: 'en',
        isAdmin: false,
      }),
    ).rejects.toThrow('LAST_ADMIN_REQUIRED');

    // Promote Nadim to admin, then demote is allowed
    await repo.adminUpdateUser({
      userId: nadim.id,
      ownerName: 'নাদিম চৌধুরী',
      phone: '01711000000',
      language: 'bn',
      isAdmin: true,
    });
    users = await repo.adminListUsers();
    expect(users.find((u) => u.id === nadim.id)?.isAdmin).toBe(true);
    expect(users.find((u) => u.id === nadim.id)?.ownerName).toBe('নাদিম চৌধুরী');

    // Cannot demote sole owner of a property
    await expect(
      repo.adminManageMembership({
        userId: nadim.id,
        propertyId: createdResult.propertyId!,
        role: 'manager',
        status: 'active',
      }),
    ).rejects.toThrow('LAST_OWNER_REQUIRED');

    // Assign primaryAdmin as manager, then add another property via adminCreateProperty
    await repo.adminManageMembership({
      userId: primaryAdmin.id,
      propertyId: createdResult.propertyId!,
      role: 'manager',
      status: 'active',
    });
    const extraProp = await repo.adminCreateProperty({
      ownerId: nadim.id,
      name: 'বনানী হাইটস',
      address: 'বনানী',
      planName: 'building',
      roomLimit: 8,
      approvalStatus: 'approved',
      subscriptionStatus: 'active',
    });
    expect(extraProp.planName).toBe('building');

    // Invite with 'owner' role directly
    const invited = await repo.adminCreateOrInviteUser({
      mode: 'invite',
      email: 'co-owner@example.com',
      role: 'owner',
      existingPropertyId: extraProp.id,
    });
    expect(invited.invite?.role).toBe('owner');
    expect(invited.propertyId).toBe(extraProp.id);
  });
});

describe('bill cycle acceptance — fresh repository', () => {
  const addRoomsAndTenants = async (
    repo: RentFlowRepository,
    rooms: { number: string; rent: number }[],
  ): Promise<string[]> => {
    const ids: string[] = [];
    for (const room of rooms) {
      const created = await repo.addRoom(room);
      await repo.addTenant({
        name: `ভাড়াটে ${room.number}`,
        phone: `017100000${room.number}`,
        roomId: created.id,
        moveInDate: '2025-01-01',
      });
      ids.push(created.id);
    }
    return ids;
  };

  it('T1 — entering a past month builds papers, then the active month advances', async () => {
    const repo = createMemoryRepository({ seed: false });
    const [room101, room102] = await addRoomsAndTenants(repo, [
      { number: '101', rent: 8000 },
      { number: '102', rent: 9000 },
    ]);

    const current = currentMonth();
    expect(await repo.getActiveMonth()).toBe(current);
    expect(await repo.getLatestBilledMonth()).toBeNull();

    await repo.saveMeterEntry('2026-05', {
      month: '2026-05',
      rooms: [
        { roomId: room101, roomNumber: '101', previous: 100, current: 160 },
        { roomId: room102, roomNumber: '102', previous: 200, current: 230 },
      ],
      water: { previous: 900, current: 960 },
    });
    expect(await repo.getActiveMonth()).toBe('2026-05');

    const papers = await repo.calculatePapers('2026-05');
    expect(papers.map((bill) => bill.id)).toEqual(['2026-05-101', '2026-05-102']);
    expect(waterShareUnits(60, 2)).toBe(20);
    for (const bill of papers) {
      expect(bill.lines.find((line) => line.kind === 'water')).toMatchObject({
        amount: 20 * 7.5,
        detail: '20 unit × 7.5',
      });
    }
    expect(await repo.getLatestBilledMonth()).toBe('2026-05');
    expect(await repo.listDataMonths()).toEqual(['2026-05']);

    const advanced = '2026-06' > current ? current : '2026-06';
    expect(await repo.getActiveMonth()).toBe(advanced);
  });

  it('T1 — calculatePapers stays idempotent on a fresh repository', async () => {
    const repo = createMemoryRepository({ seed: false });
    const [room101] = await addRoomsAndTenants(repo, [{ number: '101', rent: 8000 }]);
    await repo.saveMeterEntry('2026-05', {
      month: '2026-05',
      rooms: [{ roomId: room101, roomNumber: '101', previous: 100, current: 160 }],
      water: { previous: 900, current: 960 },
    });

    const first = await repo.calculatePapers('2026-05');
    const second = await repo.calculatePapers('2026-05');
    expect(second.map((bill) => bill.id)).toEqual(first.map((bill) => bill.id));
    expect(second.map((bill) => bill.total)).toEqual(first.map((bill) => bill.total));
    expect((await repo.listBills('2026-05')).length).toBe(1);
  });

  it('T2 — a month with no saved rows opens from the last known readings', async () => {
    const repo = createMemoryRepository({ seed: false });
    const [room101, room102] = await addRoomsAndTenants(repo, [
      { number: '101', rent: 8000 },
      { number: '102', rent: 9000 },
    ]);

    await repo.saveMeterEntry('2026-05', {
      month: '2026-05',
      rooms: [
        { roomId: room101, roomNumber: '101', previous: 100, current: 160 },
        { roomId: room102, roomNumber: '102', previous: 200, current: 230 },
      ],
      water: { previous: 900, current: 960 },
    });
    await repo.saveMeterEntry('2026-06', {
      month: '2026-06',
      rooms: [{ roomId: room101, roomNumber: '101', previous: 160, current: 200 }],
      water: { previous: 960, current: 1020 },
    });

    const known = await repo.getLastKnownReadings('2026-07');
    expect(known.rooms.get(room101)).toBe(200);
    expect(known.rooms.get(room102)).toBe(230);
    expect(known.water).toBe(1020);
    expect(known.rooms.size).toBe(2);

    const before = await repo.getLastKnownReadings('2026-05');
    expect(before.rooms.size).toBe(0);
    expect(before.water).toBe(0);

    await repo.saveMeterEntry('2026-07', {
      month: '2026-07',
      rooms: [
        { roomId: room101, roomNumber: '101', previous: known.rooms.get(room101) ?? 0, current: 260 },
        { roomId: room102, roomNumber: '102', previous: known.rooms.get(room102) ?? 0, current: 290 },
      ],
      water: { previous: known.water, current: known.water + 60 },
    });
    const papers = await repo.calculatePapers('2026-07');
    for (const bill of papers) {
      expect(bill.lines.find((line) => line.kind === 'electricity')?.detail).toBe('60 unit × 7.5');
    }
  });

  it('T3 — a corrected previous reading is what the bill consumes', async () => {
    const repo = createMemoryRepository({ seed: false });
    const [room101] = await addRoomsAndTenants(repo, [{ number: '101', rent: 9000 }]);

    await repo.saveMeterEntry('2026-05', {
      month: '2026-05',
      rooms: [{ roomId: room101, roomNumber: '101', previous: 4200, current: 4332 }],
      water: { previous: 0, current: 0 },
    });
    await repo.calculatePapers('2026-05');

    const known = await repo.getLastKnownReadings('2026-06');
    expect(known.rooms.get(room101)).toBe(4332);

    await repo.saveMeterEntry('2026-06', {
      month: '2026-06',
      rooms: [{ roomId: room101, roomNumber: '101', previous: 4345, current: 4379 }],
      water: { previous: 0, current: 0 },
    });
    const bills = await repo.calculatePapers('2026-06');
    const electricity = bills[0].lines.find((line) => line.kind === 'electricity');
    expect(electricity).toMatchObject({ amount: 255, detail: '34 unit × 7.5' });
  });

  it('T5 — opening arrears carry into the next month without double counting', async () => {
    const repo = createMemoryRepository({ seed: false });
    await repo.updateProperty({ electricityRate: 1 });
    const [room101] = await addRoomsAndTenants(repo, [{ number: '101', rent: 4000 }]);

    const meter = (month: MonthKey, previous: number, current: number): MeterEntry => ({
      month,
      rooms: [{ roomId: room101, roomNumber: '101', previous, current }],
      water: { previous: 0, current: 0 },
    });

    await repo.saveMeterEntry('2026-05', meter('2026-05', 1000, 1483));
    await repo.calculatePapers('2026-05');
    const may = await repo.adjustBill('2026-05', room101, { label: 'আগের বাকি', amount: 17276 }, 'prev_due');
    expect(may.lines.at(-1)).toMatchObject({ kind: 'prev_due', amount: 17276, opening: true });
    expect(may.total).toBe(4683 + 17276);

    expect((await repo.getPrevDueByRoom('2026-06')).get(room101)).toBe(21959);

    await repo.saveMeterEntry('2026-06', meter('2026-06', 1483, 1913));
    const june = (await repo.calculatePapers('2026-06')).find((bill) => bill.id === '2026-06-101')!;
    const restated = june.lines.find((line) => line.kind === 'prev_due')!;
    expect(restated.amount).toBe(21959);
    expect(restated.opening).toBeUndefined();
    expect(june.total).toBe(21959 + 4630);

    await repo.recordPayment({ billId: june.id, amount: 10000, paidAt: '2026-06-20' });
    expect((await repo.getPrevDueByRoom('2026-07')).get(room101)).toBe(16589);
  });

  it('T6 — a four-month chain (walkthrough parity)', async () => {
    const repo = createMemoryRepository({ seed: false });
    await repo.updateProperty({ electricityRate: 9, wasteFee: 80 });

    const room101 = await repo.addRoom({ number: '101', rent: 9000 });
    const room102 = await repo.addRoom({ number: '102', rent: 2800 });
    const room103 = await repo.addRoom({ number: '103', rent: 7000 });
    const room104 = await repo.addRoom({ number: '104', rent: 6000 });
    const [r101, r102, r103, r104] = [room101.id, room102.id, room103.id, room104.id];

    await repo.addTenant({ name: 'চলমান ভাড়াটে', phone: '01710000001', roomId: r101, moveInDate: '2025-01-01' });
    await repo.addTenant({ name: 'জুনে এসেছে', phone: '01710000002', roomId: r102, moveInDate: '2026-06-16' });
    const mayTenant = await repo.addTenant({
      name: 'মে পর্যন্ত',
      phone: '01710000003',
      roomId: r103,
      moveInDate: '2025-01-01',
    });

    await repo.saveMeterEntry('2026-05', {
      month: '2026-05',
      rooms: [
        { roomId: r101, roomNumber: '101', previous: 100, current: 200 },
        { roomId: r103, roomNumber: '103', previous: 500, current: 530 },
      ],
      water: { previous: 1000, current: 1060 },
    });
    const may = await repo.calculatePapers('2026-05');
    expect(may.map((bill) => bill.roomId)).toEqual([r101, r103]);

    const may101 = await repo.adjustBill('2026-05', r101, { label: 'আগের বাকি', amount: 17276 }, 'prev_due');
    expect(may101.lines.find((line) => line.kind === 'prev_due')).toMatchObject({
      amount: 17276,
      opening: true,
    });

    const may103 = may.find((bill) => bill.roomId === r103)!;
    await repo.recordPayment({ billId: may103.id, amount: may103.total, paidAt: '2026-05-25' });
    await repo.moveOut(mayTenant.id, { date: '2026-05-31', resolution: 'hold' });
    const julyTenant = await repo.addTenant({
      name: 'জুলাই থেকে',
      phone: '01710000099',
      roomId: r103,
      moveInDate: '2026-07-01',
    });

    await repo.updateProperty({ electricityRate: 10 });
    await repo.saveMeterEntry('2026-06', {
      month: '2026-06',
      rooms: [
        { roomId: r101, roomNumber: '101', previous: 200, current: 260 },
        { roomId: r102, roomNumber: '102', previous: 300, current: 350 },
      ],
      water: { previous: 1060, current: 1120 },
    });
    const june = await repo.calculatePapers('2026-06');
    expect(june.map((bill) => bill.roomId)).toEqual([r101, r102]);
    const june102 = june.find((bill) => bill.roomId === r102)!;
    expect(june102.lines[0]).toMatchObject({ kind: 'rent', amount: 1400, detail: '15/30 day' });

    await repo.saveMeterEntry('2026-07', {
      month: '2026-07',
      rooms: [
        { roomId: r101, roomNumber: '101', previous: 260, current: 300 },
        { roomId: r102, roomNumber: '102', previous: 350, current: 400 },
        { roomId: r103, roomNumber: '103', previous: 4345, current: 4400 },
      ],
      water: { previous: 1120, current: 1180 },
    });
    const july = await repo.calculatePapers('2026-07');
    expect(july.map((bill) => bill.roomId)).toEqual([r101, r102, r103]);
    const july103 = july.find((bill) => bill.roomId === r103)!;
    expect(july103.tenantId).toBe(julyTenant.id);
    expect(july103.lines.find((line) => line.kind === 'electricity')).toMatchObject({
      amount: 550,
      detail: '55 unit × 10',
    });

    await repo.saveMeterEntry('2026-08', {
      month: '2026-08',
      rooms: [
        { roomId: r101, roomNumber: '101', previous: 300, current: 340 },
        { roomId: r102, roomNumber: '102', previous: 400, current: 440 },
        { roomId: r103, roomNumber: '103', previous: 4400, current: 4440 },
      ],
      water: { previous: 1180, current: 1240 },
    });
    const august = await repo.calculatePapers('2026-08');
    expect(august.map((bill) => bill.roomId)).toEqual([r101, r102, r103]);

    for (const monthBills of [may, june, july, august]) {
      expect(monthBills.every((bill) => bill.roomId !== r104)).toBe(true);
      expect(new Set(monthBills.map((bill) => bill.roomId)).size).toBe(monthBills.length);
      expect(new Set(monthBills.map((bill) => bill.paperRef)).size).toBe(monthBills.length);
    }
    expect([may, june, july, august].map((bills) => bills.length)).toEqual([2, 2, 3, 3]);

    const waterDetail = (bills: Bill[], roomId: string): string | undefined =>
      bills.find((bill) => bill.roomId === roomId)?.lines.find((line) => line.kind === 'water')?.detail;
    expect(waterShareUnits(60, 2)).toBe(20);
    expect(waterShareUnits(60, 3)).toBe(15);
    expect(waterDetail(may, r101)).toBe('20 unit × 9');
    expect(waterDetail(june, r101)).toBe('20 unit × 10');
    expect(waterDetail(july, r101)).toBe('15 unit × 10');
    expect(waterDetail(august, r101)).toBe('15 unit × 10');

    const carryJune = (await repo.getPrevDueByRoom('2026-06')).get(r101);
    const june101 = june.find((bill) => bill.roomId === r101)!;
    expect(carryJune).toBe(may101.total);
    expect(carryJune).toBeGreaterThan(17276);
    expect((await repo.getPrevDueByRoom('2026-07')).get(r101)).toBe(june101.total);
    const july101 = july.find((bill) => bill.roomId === r101)!;
    expect((await repo.getPrevDueByRoom('2026-08')).get(r101)).toBe(july101.total);
  });
});

describe('final month billing — a tenant who moved out', () => {
  const REPRO_ROOMS = [
    { number: '102', rent: 9000 },
    { number: '103', rent: 9500 },
    { number: '104', rent: 10000 },
    { number: '105', rent: 8500 },
    { number: '106', rent: 9300 },
    { number: '107', rent: 10500 },
  ];

  const JUNE_METER: MeterEntry = {
    month: '2026-06',
    rooms: [
      { roomId: 'room-102', roomNumber: '102', previous: 3245, current: 3368 },
      { roomId: 'room-103', roomNumber: '103', previous: 2890, current: 2970 },
      { roomId: 'room-104', roomNumber: '104', previous: 2560, current: 2650 },
      { roomId: 'room-105', roomNumber: '105', previous: 1980, current: 2050 },
      { roomId: 'room-107', roomNumber: '107', previous: 2800, current: 2910 },
    ],
    water: { previous: 4500, current: 5000 },
  };

  const setup = async (): Promise<{
    repo: RentFlowRepository;
    room106TenantId: string;
  }> => {
    const repo = createMemoryRepository({ seed: false });
    await repo.updateProperty({ electricityRate: 7.5, wasteFee: 400 });
    let room106TenantId = '';
    for (const room of REPRO_ROOMS) {
      const created = await repo.addRoom(room);
      const tenant = await repo.addTenant({
        name: `ভাড়াটে ${room.number}`,
        phone: '01710000000',
        roomId: created.id,
        moveInDate: room.number === '106' ? '2026-01-01' : '2025-01-01',
      });
      if (room.number === '106') room106TenantId = tenant.id;
    }
    await repo.saveMeterEntry('2026-06', JUNE_METER);
    return { repo, room106TenantId };
  };

  it('bills the final month of a tenant who moved out — the ৳9,791 that used to vanish', async () => {
    const { repo } = await setup();
    const active = await repo.calculatePapers('2026-06');
    expect(active).toHaveLength(6);
    expect(active.reduce((sum, bill) => sum + bill.total, 0)).toBe(65964);
    expect(active.some((bill) => bill.roomId === 'room-106')).toBe(true);

    const { repo: repoB, room106TenantId } = await setup();
    const archived = await repoB.moveOut(room106TenantId, {
      date: '2026-06-30',
      resolution: 'hold',
    });
    expect(archived.status).toBe('archived');
    expect(archived.roomId).toBe('room-106');
    expect(archived.moveOutDate).toBe('2026-06-30');
    expect((await repoB.listRooms()).find((room) => room.id === 'room-106')?.status).toBe('vacant');

    const movedOut = await repoB.calculatePapers('2026-06');
    expect(movedOut).toHaveLength(6);
    expect(movedOut.reduce((sum, bill) => sum + bill.total, 0)).toBe(65964);

    const room106 = movedOut.find((bill) => bill.roomId === 'room-106')!;
    expect(room106.tenantId).toBe(room106TenantId);
    expect(room106.paperRef).toBe('RF-202606-106');
    expect(amountOf(room106, 'rent')).toBe(9300);
    expect(amountOf(room106, 'water')).toBe(536);
    expect(amountOf(room106, 'waste')).toBe(400);
    expect(room106.total).toBe(10236);
  });

  it('a room can be re-let after the previous tenant moved out', async () => {
    const { repo, room106TenantId } = await setup();
    await repo.moveOut(room106TenantId, { date: '2026-06-30', resolution: 'hold' });

    const newTenant = await repo.addTenant({
      name: 'জুলাই থেকে',
      phone: '01710000099',
      roomId: 'room-106',
      moveInDate: '2026-07-01',
    });
    expect(newTenant.status).toBe('active');
    expect(newTenant.roomId).toBe('room-106');
    expect((await repo.listRooms()).find((room) => room.id === 'room-106')?.status).toBe('occupied');
  });

  it('does not bill the archived tenant for the month the room is re-let', async () => {
    const { repo, room106TenantId } = await setup();
    await repo.moveOut(room106TenantId, { date: '2026-06-30', resolution: 'hold' });
    const newTenant = await repo.addTenant({
      name: 'জুলাই থেকে',
      phone: '01710000099',
      roomId: 'room-106',
      moveInDate: '2026-07-01',
    });

    const june = await repo.calculatePapers('2026-06');
    expect(june.find((bill) => bill.roomId === 'room-106')?.tenantId).toBe(room106TenantId);

    await repo.saveMeterEntry('2026-07', {
      month: '2026-07',
      rooms: [
        { roomId: 'room-102', roomNumber: '102', previous: 3368, current: 3408 },
        { roomId: 'room-103', roomNumber: '103', previous: 2970, current: 3010 },
        { roomId: 'room-104', roomNumber: '104', previous: 2650, current: 2690 },
        { roomId: 'room-105', roomNumber: '105', previous: 2050, current: 2090 },
        { roomId: 'room-106', roomNumber: '106', previous: 0, current: 40 },
        { roomId: 'room-107', roomNumber: '107', previous: 2910, current: 2950 },
      ],
      water: { previous: 5000, current: 5060 },
    });
    const july = await repo.calculatePapers('2026-07');
    expect(july.some((bill) => bill.tenantId === room106TenantId)).toBe(false);
    expect(july.find((bill) => bill.roomId === 'room-106')?.tenantId).toBe(newTenant.id);
  });
});

describe('demo seed — the archived tenant and the §9 paper counts', () => {
  it('keeps room-106 on the archived tenant and leaves July/August at five papers', async () => {
    const repo = createMemoryRepository();
    await repo.seedDemo();

    const archived = (await repo.listTenants('archived'))[0];
    expect(archived.name).toBe('শামীম রেজা');
    expect(archived.roomId).toBe('room-106');
    expect(archived.moveOutDate).toBe('2026-06-30');

    const rooms = await repo.listRooms();
    const numbers = (bills: Bill[]): (string | undefined)[] =>
      bills.map((bill) => rooms.find((room) => room.id === bill.roomId)?.number);

    const july = await repo.listBills('2026-07');
    const august = await repo.listBills(DEMO_MONTH);
    expect(july).toHaveLength(5);
    expect(august).toHaveLength(5);
    expect(numbers(july)).toEqual(['102', '103', '104', '105', '107']);
    expect(numbers(august)).toEqual(['102', '103', '104', '105', '107']);
    expect(july.some((bill) => bill.roomId === 'room-106')).toBe(false);
    expect(august.some((bill) => bill.roomId === 'room-106')).toBe(false);
  });
});

describe('shiftReadings re-export guard', () => {
  it('is the engine implementation (previous ← current)', () => {
    const entry: MeterEntry = { month: '2026-08', rooms: [{ roomId: 'r', roomNumber: '1', previous: 10, current: 20 }], water: { previous: 1, current: 2 } };
    expect(shiftReadings(entry).rooms[0]).toMatchObject({ previous: 20, current: 20 });
  });
});
