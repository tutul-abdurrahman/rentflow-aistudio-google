/**
 * Parser contract for the owner's paper ledger.
 *
 * Two layers:
 *   1. a synthetic fixture written inline here — one row per row shape, fake
 *      numbers — so the parser has permanent coverage on any clone;
 *   2. the real sheet at `docs/ledger/Rent Manager - V3.md`. That file is
 *      gitignored, so this layer is skipped cleanly when it is absent.
 *
 * The real numbers were read off the paper and confirmed with the owner
 * (PRODUCTION.md §4.1: the stored bill is the archive). If the sheet changes,
 * those assertions fail on purpose.
 *
 * Run: npx vitest run scripts/ledger-sheet.test.ts
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  billRows,
  monthTotals,
  paidAmountFor,
  parseLedgerSheet,
  roomNumberOf,
  sheetKey,
  toBillDrafts,
  EXPECTED_RATE,
  SHEET_MONTHS,
  SHEET_TOTALS,
  TARGET_COUNTS,
  type SheetRow,
} from './ledger-sheet.mts';

// ------------------------------------------------- layer 1: the fixture --

/**
 * Four rows, one per shape (May's merged pair, July's split label, September's
 * merged label with a spacer cell) plus a zero-total row. The numbers are
 * invented but internally consistent: charge = elec + waste + rent, total =
 * charge + prev, and the unit rate matches the month (May 9, later 10).
 */
const FIXTURE = [
  '| May 2026 Room 1 May 2026 Room 2 |  | 100 10 200 20 | 2 12 3 23 | 108 50 207 60 | 1000 1158 1100 1367 | 0 1158 100 1467 | 1158 0 |',
  '| July 2026 | Room 3 | 300 | 4 | 1 | 5 | 50 | 20 | 1200 | 1270 | 30 | 1300 | 1300 |',
  '| September 2026 Room 4 |  | 400 | 6 | 2 | 8 | 80 | 10 | 1300 | 1390 | 0 | 1390 |  |',
  '| September 2026 Room 5 |  | 500 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |',
].join('\n');

describe('parser on a synthetic fixture', () => {
  const rows = parseLedgerSheet(FIXTURE);
  const drafts = toBillDrafts(rows);

  function fixtureRow(month: string, room: number): SheetRow {
    const found = rows.find((item) => item.month === month && item.room === room);
    if (!found) throw new Error(`no fixture row for ${month} room ${room}`);
    return found;
  }

  it('reads one row per shape', () => {
    expect(rows.map((item) => item.shape)).toEqual(['A', 'A', 'B', 'C', 'C']);
    expect(rows.map((item) => `${item.month}|${item.room}`)).toEqual([
      '2026-05|1',
      '2026-05|2',
      '2026-07|3',
      '2026-09|4',
      '2026-09|5',
    ]);
  });

  it('splits the merged May pair into two rooms', () => {
    expect(fixtureRow('2026-05', 1)).toMatchObject({
      reading: 100,
      elecUnits: 10,
      waterUnits: 2,
      totalUnits: 12,
      elecBill: 108,
      waste: 50,
      rent: 1000,
      charge: 1158,
      prev: 0,
      total: 1158,
      paid: 1158,
    });
    expect(fixtureRow('2026-05', 2)).toMatchObject({
      reading: 200,
      elecUnits: 20,
      prev: 100,
      total: 1467,
      paid: 0,
    });
  });

  it('leaves a blank paid cell null, not zero', () => {
    expect(fixtureRow('2026-09', 4).paid).toBeNull();
    expect(fixtureRow('2026-05', 2).paid).toBe(0);
  });

  it('drops zero-total rows from the bills', () => {
    expect(rows).toHaveLength(5);
    expect(billRows(rows)).toHaveLength(4);
    expect(drafts.map((item) => `${item.month}|${item.roomNumber}`)).toEqual([
      '2026-05|01',
      '2026-05|02',
      '2026-07|03',
      '2026-09|04',
    ]);
  });

  it('maps a May row to rent + split utility lines at the May rate', () => {
    const item = drafts.find((entry) => entry.month === '2026-05' && entry.roomNumber === '01');
    expect(item?.lines.map((line) => [line.kind, line.amount, line.detail])).toEqual([
      ['rent', 1000, undefined],
      ['electricity', 90, '10 unit × 9'],
      ['water', 18, '2 unit × 9'],
      ['waste', 50, undefined],
    ]);
    expect(item).toMatchObject({
      utilitiesTotal: 108,
      total: 1158,
      paidAmount: 1158,
      status: 'paid',
    });
  });

  it('flags May carried debt as opening and later debt as a plain carry', () => {
    const may = drafts.find((entry) => entry.month === '2026-05' && entry.roomNumber === '02');
    const july = drafts.find((entry) => entry.month === '2026-07' && entry.roomNumber === '03');
    expect(may?.lines.find((line) => line.kind === 'prev_due')).toMatchObject({
      amount: 100,
      opening: true,
    });
    expect(july?.lines.find((line) => line.kind === 'prev_due')).toMatchObject({ amount: 30 });
    expect(july?.lines.find((line) => line.kind === 'prev_due')?.opening).toBeUndefined();
  });

  it('sums each month from the fixture', () => {
    const totals = monthTotals(rows);
    const of = (month: string) => totals.find((total) => total.month === month);
    expect(of('2026-05')).toMatchObject({ billed: 2625, paid: 1158 });
    expect(of('2026-07')).toMatchObject({ billed: 1300, paid: 1300 });
    expect(of('2026-09')).toMatchObject({ billed: 1390, paid: 0 });
  });

  it('rejects a row whose charge does not add up', () => {
    const broken = '| July 2026 | Room 9 | 900 | 5 | 1 | 6 | 60 | 20 | 1000 | 1070 | 0 | 1080 | 0 |';
    expect(() => parseLedgerSheet(broken)).toThrow(/self-check failed/);
  });
});

// ---------------------------------------------- layer 2: the real sheet --

const SHEET_PATH = fileURLToPath(
  new URL('../docs/ledger/Rent Manager - V3.md', import.meta.url),
);
const hasSheet = existsSync(SHEET_PATH);

describe.skipIf(!hasSheet)("the owner's real sheet", () => {
  const rows = hasSheet ? parseLedgerSheet(readFileSync(SHEET_PATH, 'utf8')) : [];
  const drafts = hasSheet ? toBillDrafts(rows) : [];

  function row(month: string, room: number): SheetRow {
    const found = rows.find((item) => item.month === month && item.room === room);
    if (!found) throw new Error(`no sheet row for ${month} room ${room}`);
    return found;
  }

  function draft(month: string, roomNumber: string) {
    const found = drafts.find(
      (item) => item.month === month && item.roomNumber === roomNumber,
    );
    if (!found) throw new Error(`no bill draft for ${month} room ${roomNumber}`);
    return found;
  }

  describe('sheet shape', () => {
    it('parses all 102 room-month rows', () => {
      expect(rows).toHaveLength(102);
      for (const month of SHEET_MONTHS) {
        expect(rows.filter((item) => item.month === month)).toHaveLength(17);
      }
    });

    it('has no duplicate month/room rows', () => {
      expect(new Set(rows.map(sheetKey)).size).toBe(rows.length);
    });

    it('bills only non-zero totals, per month 13/14/14/14/14/15', () => {
      const counts = monthTotals(rows).map((total) => total.bills.length);
      expect(counts).toEqual([13, 14, 14, 14, 14, 15]);
      expect(billRows(rows)).toHaveLength(84);
    });

    it('never bills room 8 or room 16 (vacant / owner unit)', () => {
      const zeroRooms = new Set(
        rows.filter((item) => (item.total ?? 0) === 0).map((item) => item.room),
      );
      expect([...zeroRooms].sort((a, b) => a - b)).toEqual([1, 2, 8, 16]);
      for (const item of drafts) {
        expect(['08', '16']).not.toContain(item.roomNumber);
      }
    });
  });

  describe('month totals off the paper', () => {
    it('billed and paid match the brief exactly', () => {
      for (const total of monthTotals(rows)) {
        expect({
          month: total.month,
          billed: total.billed,
          paid: total.paid,
        }).toEqual({
          month: total.month,
          billed: SHEET_TOTALS[total.month].billed,
          paid: SHEET_TOTALS[total.month].paid,
        });
      }
    });

    it('billed totals are 130,905 / 152,475 / 157,711 / 144,269 / 141,048 / 159,288', () => {
      expect(monthTotals(rows).map((total) => total.billed)).toEqual([
        130905, 152475, 157711, 144269, 141048, 159288,
      ]);
    });

    it('paid totals are 41,170 / 59,624 / 78,951 / 70,011 / 52,950 / 0', () => {
      expect(monthTotals(rows).map((total) => total.paid)).toEqual([
        41170, 59624, 78951, 70011, 52950, 0,
      ]);
    });

    it('the July room 4 override is the only paid amount that leaves the sheet', () => {
      const stored = monthTotals(rows).map((total) => total.paidWithOverrides);
      // July only: 78,951 on the paper + the settled 2,951 carried debt.
      expect(stored).toEqual([41170, 59624, 81902, 70011, 52950, 0]);

      const differs = billRows(rows).filter(
        (item) => paidAmountFor(item) !== (item.paid ?? 0),
      );
      expect(differs.map(sheetKey)).toEqual(['2026-07|4']);
      expect(paidAmountFor(row('2026-07', 4))).toBe(2951);
    });

    it('produces 84 bills and 55 collected rows, per month as listed', () => {
      const totals = monthTotals(rows);
      for (const total of totals) {
        expect({ bills: total.bills.length, ledger: total.ledgerCount }).toEqual(
          TARGET_COUNTS[total.month],
        );
      }
      expect(drafts).toHaveLength(84);
      expect(drafts.filter((item) => item.paidAmount > 0)).toHaveLength(55);
    });
  });

  describe('the five named rows', () => {
    it('September room 1 is billed 2,270 and paid 2,270', () => {
      const item = draft('2026-09', '01');
      expect(item.total).toBe(2270);
      expect(item.paidAmount).toBe(2270);
      expect(item.status).toBe('paid');
    });

    it('September room 2 is not a bill (the paper says 0)', () => {
      expect(row('2026-09', 2).total).toBe(0);
      expect(
        drafts.some((item) => item.month === '2026-09' && item.roomNumber === '02'),
      ).toBe(false);
    });

    it('July room 4 stores paid_amount 2,951 though the paid cell is 0', () => {
      const paper = row('2026-07', 4);
      expect(paper.paid).toBe(0);
      expect(paper.total).toBe(2951);
      const item = draft('2026-07', '04');
      expect(item.paidAmount).toBe(2951);
      expect(item.status).toBe('paid');
      expect(item.lines.map((line) => line.kind)).toEqual(['rent', 'prev_due']);
    });

    it('October room 4 carries -120 and totals 3,380', () => {
      const item = draft('2026-10', '04');
      expect(item.total).toBe(3380);
      const prev = item.lines.find((line) => line.kind === 'prev_due');
      expect(prev?.amount).toBe(-120);
      expect(prev?.opening).toBeUndefined();
      expect(item.utilitiesTotal).toBe(620);
    });

    it('May room 15 collected nothing (0, not blank)', () => {
      expect(row('2026-05', 15).paid).toBe(0);
      expect(draft('2026-05', '15').paidAmount).toBe(0);
      expect(draft('2026-05', '15').status).toBe('due');
    });
  });

  describe('bill lines', () => {
    it('every bill adds up to the paper total to the taka', () => {
      for (const item of drafts) {
        const sum = item.lines.reduce((total, line) => total + line.amount, 0);
        expect({ key: `${item.month}|${item.roomNumber}`, sum }).toEqual({
          key: `${item.month}|${item.roomNumber}`,
          sum: item.total,
        });
      }
    });

    it('splits the paper electricity figure back into electricity + water', () => {
      for (const paperRow of billRows(rows)) {
        const item = draft(paperRow.month, roomNumberOf(paperRow.room));
        const electricity =
          item.lines.find((line) => line.kind === 'electricity')?.amount ?? 0;
        const water = item.lines.find((line) => line.kind === 'water')?.amount ?? 0;
        expect({ key: sheetKey(paperRow), split: electricity + water }).toEqual({
          key: sheetKey(paperRow),
          split: paperRow.elecBill ?? 0,
        });
      }
    });

    it('uses the paper unit rate: May 9, June onwards 10', () => {
      for (const paperRow of billRows(rows)) {
        const item = draft(paperRow.month, roomNumberOf(paperRow.room));
        for (const line of item.lines) {
          if (line.kind !== 'electricity' && line.kind !== 'water') continue;
          expect(line.detail?.endsWith(`× ${EXPECTED_RATE[paperRow.month]}`)).toBe(true);
        }
      }
    });

    it('marks only May carried debt as opening, for the 8 pre-history rooms', () => {
      const opening = drafts
        .filter((item) =>
          item.lines.some((line) => line.kind === 'prev_due' && line.opening === true),
        )
        .map((item) => `${item.month}|${item.roomNumber}`);
      expect(opening).toEqual([
        '2026-05|04',
        '2026-05|05',
        '2026-05|10',
        '2026-05|12',
        '2026-05|13',
        '2026-05|14',
        '2026-05|15',
        '2026-05|17',
      ]);
      const later = drafts.filter(
        (item) =>
          item.month !== '2026-05' &&
          item.lines.some((line) => line.kind === 'prev_due' && line.opening === true),
      );
      expect(later).toEqual([]);
    });

    it('keeps rent lines always present, even at 0', () => {
      for (const item of drafts) {
        expect(item.lines[0].kind).toBe('rent');
      }
      expect(draft('2026-06', '04').lines[0].amount).toBe(0);
      expect(draft('2026-07', '04').lines[0].amount).toBe(0);
    });

    it('derives status from paid vs total', () => {
      for (const item of drafts) {
        const expected =
          item.paidAmount >= item.total
            ? 'paid'
            : item.paidAmount > 0
              ? 'partial'
              : 'due';
        expect({ key: `${item.month}|${item.roomNumber}`, status: item.status }).toEqual({
          key: `${item.month}|${item.roomNumber}`,
          status: expected,
        });
      }
    });

    it('uses engine labels, never hand-copied Bangla', () => {
      const labels = new Set(
        drafts.flatMap((item) => item.lines.map((line) => `${line.kind}:${line.label}`)),
      );
      expect([...labels].sort()).toEqual([
        'electricity:বিদ্যুৎ',
        'prev_due:আগের বাকি',
        'rent:ভাড়া',
        'waste:ওয়েস্ট',
        'water:পানি',
      ]);
    });
  });
});
