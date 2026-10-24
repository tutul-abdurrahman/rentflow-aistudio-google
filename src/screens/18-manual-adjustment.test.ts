/**
 * Regression test — screen 18 (manual adjustment).
 *
 * THE DEFECT
 * ----------
 * A units correction was priced at the CURRENT property rate:
 *
 *   const rate = property?.electricityRate ?? 0
 *
 * That is wrong for a correction. The owner raises the rate from ৳7.5 to ৳8 in
 * October, then goes back to correct an AUGUST bill — the correction was priced
 * at ৳8 instead of the ৳7.5 that bill was calculated with. The wrong number was
 * printed on the slip and permanently stored in `bills.lines`.
 *
 * `PRODUCTION.md` §4.1 already says the right thing: "Stored bills are never
 * rewritten when SETTINGS change later. A new rate applies from the next
 * calculation; historical unit figures come from the stored bill's own
 * `detail` strings, not today's rate."
 *
 * THE FIX
 * -------
 * The engine bakes the rate into the bill's own utilities line detail
 * ('123 unit × 7.5'), so the correction is priced from that string — parsed
 * exactly as it is stored, the same way screen 17 parses the unit count out
 * of it. The property rate is only a fallback, for a bill with no unit figure.
 */

import { describe, expect, it } from 'vitest';

import { createMemoryRepository } from '../lib/repository/memory';
import type { Bill } from '../lib/types';
import * as adjustmentScreen from './18-manual-adjustment';

const MONTH = '2026-08';
/** The rate the August bill is calculated with. */
const BILL_RATE = 7.5;
/** The rate the owner sets in October — the trap. */
const LATER_RATE = 8;

interface UnitsPricing {
  rate: number;
  fromBill: boolean;
  amount: number;
}

/**
 * The screen's own pricing helper, read through a cast on purpose: this file
 * also compiles against the PRE-fix screen, where the export does not exist
 * yet. That is what makes the red run meaningful — the test fails on the
 * assertion, not on a broken import.
 */
const priceUnitsAdjustment = (
  adjustmentScreen as unknown as {
    priceUnitsAdjustment?: (
      bill: Bill | undefined,
      units: number,
      propertyRate: number,
    ) => UnitsPricing;
  }
).priceUnitsAdjustment;

/**
 * A real August paper calculated by the real engine and the real in-memory
 * repository, so its utilities line carries the rate it was priced at.
 */
async function augustPaper(rate: number): Promise<Bill> {
  const repo = createMemoryRepository({ seed: false });
  await repo.updateProperty({ electricityRate: rate, wasteFee: 200 });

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
  return paper;
}

describe('screen 18 — a units correction is priced at the bill\'s own rate', () => {
  it('the August paper stores the rate it was calculated with', async () => {
    const paper = await augustPaper(BILL_RATE);
    const electricity = paper.lines.find((line) => line.kind === 'electricity');

    // The engine bakes the rate into the detail — that is where it is read from.
    expect(electricity?.detail).toBe('50 unit × 7.5');
  });

  it('prices the correction at the BILL\'s rate, not the property\'s current rate', async () => {
    const paper = await augustPaper(BILL_RATE);

    expect(typeof priceUnitsAdjustment).toBe('function');
    const pricing = priceUnitsAdjustment!(paper, 10, LATER_RATE);

    // ৳7.5, NOT ৳8 — the property rate was raised after this bill was made.
    expect(pricing.rate).toBe(BILL_RATE);
    expect(pricing.fromBill).toBe(true);
    expect(pricing.amount).toBe(75);
  });

  it('prices the correction at the bill\'s rate when the property rate has not changed either', async () => {
    const paper = await augustPaper(BILL_RATE);

    const pricing = priceUnitsAdjustment!(paper, 10, BILL_RATE);
    expect(pricing.rate).toBe(BILL_RATE);
    expect(pricing.fromBill).toBe(true);
    expect(pricing.amount).toBe(75);
  });

  it('falls back to the property rate when the bill carries no unit figure', async () => {
    expect(typeof priceUnitsAdjustment).toBe('function');

    // No bill at all.
    const noBill = priceUnitsAdjustment!(undefined, 10, LATER_RATE);
    expect(noBill.rate).toBe(LATER_RATE);
    expect(noBill.fromBill).toBe(false);
    expect(noBill.amount).toBe(80);

    // A bill with no utilities line — no meter reading that month.
    const paper = await augustPaper(BILL_RATE);
    const withoutUtilities: Bill = { ...paper, lines: [] };
    const noUnits = priceUnitsAdjustment!(withoutUtilities, 10, LATER_RATE);
    expect(noUnits.rate).toBe(LATER_RATE);
    expect(noUnits.fromBill).toBe(false);
    expect(noUnits.amount).toBe(80);
  });

  it('rounds the priced amount the same way the bill does', async () => {
    const paper = await augustPaper(BILL_RATE);

    // 3 units at ৳7.5 = ৳22.50, which the engine rounds to ৳23.
    expect(priceUnitsAdjustment!(paper, 3, LATER_RATE).amount).toBe(23);
    expect(priceUnitsAdjustment!(paper, 2, LATER_RATE).amount).toBe(15);
  });

  it('a non-numeric unit count prices at zero rather than NaN', async () => {
    const paper = await augustPaper(BILL_RATE);

    const pricing = priceUnitsAdjustment!(paper, Number.NaN, LATER_RATE);
    expect(pricing.amount).toBe(0);
    expect(Number.isNaN(pricing.amount)).toBe(false);
  });
});
