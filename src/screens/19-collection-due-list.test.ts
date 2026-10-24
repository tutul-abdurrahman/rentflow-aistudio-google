/**
 * Regression test — screen 19 (collection due list).
 *
 * THE DEFECT
 * ----------
 * The screen mixed two different time bases:
 *
 *   billed    = cycleTotal(bills)                     → the BILL month's papers
 *   collected = getDashboard(month).collectedTotal    → payments whose `paidAt`
 *                                                     falls in the CASH month
 *
 * The engine filters the ledger by `paidAt`, so a tenant who paid on the 5th of
 * the FOLLOWING month had their paper in this month but their payment outside
 * it. The screen therefore showed
 *
 *     মোট বিল ৳10,175 · আদায় হয়েছে ৳0 · নিট বাকি ৳10,175 · 0% আদায়
 *
 * while the row underneath said the money had come in. Screen 17, which shows
 * the same paper, already used the bill's own `paidAmount` and said ৳0 due.
 *
 * THE FIX
 * -------
 * Both sides of the comparison now use the bill's own basis:
 * `collected` = Σ bill.paidAmount.
 */

import { describe, expect, it } from 'vitest';

import { cycleTotal } from '../lib/engine';
import { createMemoryRepository } from '../lib/repository/memory';
import type { Bill } from '../lib/types';
import * as collectionScreen from './19-collection-due-list';

/** The bill month — the papers live here. */
const MONTH = '2026-08';
/** The cash month — the money arrives here, on the 5th. */
const CASH_MONTH = '2026-09';
/** The scenario figure from the brief. */
const TOTAL = 10175;

/**
 * The screen's own source, imported raw through Vite's glob so the guard needs
 * no Node types — `tsconfig.json` allows `vite/client` only.
 */
const rawSources = import.meta.glob('./*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const SCREEN_SOURCE = rawSources['./19-collection-due-list.tsx'] ?? '';

interface CollectionTotals {
  billed: number;
  collected: number;
  remaining: number;
  percent: number;
}

/**
 * The screen's own summary calculation, read through a cast on purpose: this
 * file also compiles against the PRE-fix screen, where the export does not
 * exist yet. That is what makes the red run meaningful — the test fails on the
 * assertion, not on a broken import.
 */
const collectionTotals = (
  collectionScreen as unknown as {
    collectionTotals?: (bills: Bill[]) => CollectionTotals;
  }
).collectionTotals;

/**
 * One room, one tenant, one paper of exactly ৳10,175 — paid in full on the
 * 5th of the month AFTER the bill month. Built through the real engine and
 * the real in-memory repository, not hand-written rows.
 */
async function paidInTheFollowingMonth() {
  const repo = createMemoryRepository({ seed: false });

  const room = await repo.addRoom({ number: '101', rent: 9000 });
  const tenant = await repo.addTenant({
    name: 'Tenant',
    phone: '01711000000',
    roomId: room.id,
    moveInDate: '2026-01-01',
  });
  await repo.saveMeterEntry(MONTH, {
    month: MONTH,
    rooms: [
      {
        roomId: room.id,
        roomNumber: room.number,
        tenantName: tenant.name,
        previous: 100,
        current: 150,
      },
    ],
    water: { previous: 0, current: 0 },
  });

  const [paper] = await repo.calculatePapers(MONTH);
  // The owner's in-place correction puts the paper at exactly ৳10,175.
  await repo.adjustBill(MONTH, room.id, {
    label: 'test correction',
    amount: TOTAL - paper.total,
  });
  // The money arrives on the 5th of the FOLLOWING month.
  await repo.recordPayment({
    billId: paper.id,
    amount: TOTAL,
    paidAt: `${CASH_MONTH}-05`,
    method: 'cash',
  });

  return { repo, room, bills: await repo.listBills(MONTH) };
}

/** The screen's code with comments stripped — the guard must not trip on prose. */
function codeOnly(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

describe('screen 19 — the collection summary uses the bill it belongs to', () => {
  it('the cash-month dashboard figure still reports 0 collected (the trap the screen used to fall into)', async () => {
    const { repo, bills } = await paidInTheFollowingMonth();

    const snapshot = await repo.getDashboard(MONTH);
    // The engine filters the ledger by `paidAt` — the payment is dated
    // 2026-09-05, so it is NOT part of the 2026-08 cash month.
    expect(snapshot.collectedTotal).toBe(0);

    // What the screen used to show for this month:
    const billed = cycleTotal(bills);
    expect(billed).toBe(TOTAL);
    expect(Math.max(0, billed - snapshot.collectedTotal)).toBe(TOTAL);
    expect(Math.round((snapshot.collectedTotal / billed) * 100)).toBe(0);
  });

  it('a bill of ৳10,175 paid on the 5th of the following month shows collected ৳10,175 and net due ৳0', async () => {
    const { bills } = await paidInTheFollowingMonth();

    expect(typeof collectionTotals).toBe('function');
    const totals = collectionTotals!(bills);

    expect(totals.billed).toBe(TOTAL);
    expect(totals.collected).toBe(TOTAL);
    expect(totals.remaining).toBe(0);
    expect(totals.percent).toBe(100);
  });

  it('a partly paid month counts the money against the paper, not against the calendar', () => {
    const bills: Bill[] = [
      {
        id: 'b1',
        propertyId: 'p1',
        month: MONTH,
        roomId: 'room-101',
        tenantId: 't-101',
        lines: [],
        utilitiesTotal: 0,
        total: 10175,
        paperRef: 'RF-202608-101',
        status: 'partial',
        paidAmount: 6000,
        createdAt: '2026-08-01T00:00:00.000Z',
      },
      {
        id: 'b2',
        propertyId: 'p1',
        month: MONTH,
        roomId: 'room-102',
        tenantId: 't-102',
        lines: [],
        utilitiesTotal: 0,
        total: 5000,
        paperRef: 'RF-202608-102',
        status: 'due',
        paidAmount: 0,
        createdAt: '2026-08-01T00:00:00.000Z',
      },
    ];

    expect(typeof collectionTotals).toBe('function');
    const totals = collectionTotals!(bills);

    expect(totals.billed).toBe(15175);
    expect(totals.collected).toBe(6000);
    expect(totals.remaining).toBe(9175);
    expect(totals.percent).toBe(40);
  });

  it('the screen no longer reads the cash-month figure from the dashboard', () => {
    const code = codeOnly(SCREEN_SOURCE);
    expect(code).not.toContain('collectedTotal');
    expect(code).not.toContain('getDashboard');
  });
});
