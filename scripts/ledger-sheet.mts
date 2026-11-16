/**
 * RentFlow — the owner's paper ledger, parsed and mapped to bills.
 *
 * `docs/ledger/Rent Manager - V3.md` is the authoritative record for May–October
 * 2026 (PRODUCTION.md §4.1: the stored bill is the archive). This module is
 * pure: it takes the markdown text and returns typed rows and bill drafts.
 * No IO, no Supabase, no React.
 *
 * Three row shapes live in that sheet:
 *
 *   A  May / June — one row holds two rooms, six value cells of number pairs
 *      (reading,elecUnits | waterUnits,totalUnits | elecBill,waste |
 *       rent,charge | prev,total | paid)
 *   B  July / August — `| July 2026 | Room 2 |` then eleven single values
 *   C  September / October — `| September 2026 Room 3 |` then eleven values,
 *      with October's `paid` cell blank (= nothing collected, not zero)
 *
 * The paper prices electricity AND water at one unit rate and prints their
 * sum in a single `elecBill` column: `elecBill = totalUnits × rate`, where
 * `totalUnits = elecUnits + waterUnits`. The stored bill keeps them as the
 * engine's two lines, split back out at that same rate so the lines still sum
 * to the paper's figure to the taka.
 *
 * Bill line labels come from BILL_LABELS (src/lib/engine) — never copied.
 */

import { BILL_LABELS } from '../src/lib/engine/index.ts';
import type { BillLine, BillStatus } from '../src/lib/types.ts';

export const SHEET_MONTHS = [
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
] as const;

export type SheetMonth = (typeof SHEET_MONTHS)[number];

export const MONTH_LABEL: Record<SheetMonth, string> = {
  '2026-05': 'May 2026',
  '2026-06': 'June 2026',
  '2026-07': 'July 2026',
  '2026-08': 'August 2026',
  '2026-09': 'September 2026',
  '2026-10': 'October 2026',
};

/** ৳ per unit on the paper: May was 9, June onward 10. */
export const EXPECTED_RATE: Record<SheetMonth, number> = {
  '2026-05': 9,
  '2026-06': 10,
  '2026-07': 10,
  '2026-08': 10,
  '2026-09': 10,
  '2026-10': 10,
};

/**
 * Sheet totals per month, straight off the paper (brief §Done when). These are
 * the sheet's `paid` column — the July room 4 override (below) is NOT in them.
 */
export const SHEET_TOTALS: Record<SheetMonth, { billed: number; paid: number }> = {
  '2026-05': { billed: 130905, paid: 41170 },
  '2026-06': { billed: 152475, paid: 59624 },
  '2026-07': { billed: 157711, paid: 78951 },
  '2026-08': { billed: 144269, paid: 70011 },
  '2026-09': { billed: 141048, paid: 52950 },
  '2026-10': { billed: 159288, paid: 0 },
};

/** Bills and collected rows the paper produces, per month. */
export const TARGET_COUNTS: Record<
  SheetMonth,
  { bills: number; ledger: number }
> = {
  '2026-05': { bills: 13, ledger: 8 },
  '2026-06': { bills: 14, ledger: 11 },
  '2026-07': { bills: 14, ledger: 13 },
  '2026-08': { bills: 14, ledger: 13 },
  '2026-09': { bills: 14, ledger: 10 },
  '2026-10': { bills: 15, ledger: 0 },
};

/**
 * The one row whose stored `paid_amount` differs from the paper's paid column:
 * July room 4's ৳2,951 carried debt was settled (owner decision). It is what
 * makes August room 4's `prev = 0` true.
 */
export const PAID_OVERRIDES: Record<string, number> = {
  '2026-07|4': 2951,
};

/**
 * September room 8 is vacant all year; a stray `90` sits in the electricity
 * cell while charge and total are 0. The brief accepts this one row as-is.
 */
export const KNOWN_VACANT_EXCEPTION = '2026-09|8';

export type SheetShape = 'A' | 'B' | 'C';

export interface SheetRow {
  month: SheetMonth;
  /** room number as written on the paper, 1…17 */
  room: number;
  /** 1-based line in the markdown file, for error messages */
  line: number;
  shape: SheetShape;
  reading: number | null;
  elecUnits: number | null;
  waterUnits: number | null;
  totalUnits: number | null;
  elecBill: number | null;
  waste: number | null;
  rent: number | null;
  charge: number | null;
  prev: number | null;
  total: number | null;
  /** null when the paid cell is blank — October: nothing collected */
  paid: number | null;
}

export interface SheetBillDraft {
  month: SheetMonth;
  /** '01' … '17' — the room number as stored and printed on the ref */
  roomNumber: string;
  lines: BillLine[];
  utilitiesTotal: number;
  total: number;
  paidAmount: number;
  status: BillStatus;
}

export interface MonthTotal {
  month: SheetMonth;
  label: string;
  /** every sheet row for the month, zero-total ones included */
  rows: SheetRow[];
  /** rows that become a bill (total ≠ 0) */
  bills: SheetRow[];
  /** Σ sheet `total` */
  billed: number;
  /** Σ sheet `paid` (July room 4 counted as 0) */
  paid: number;
  /** Σ stored paid_amount, July room 4 override included */
  paidWithOverrides: number;
  ledgerCount: number;
}

export function sheetKey(row: { month: string; room: number }): string {
  return `${row.month}|${row.room}`;
}

export function roomNumberOf(room: number): string {
  return String(room).padStart(2, '0');
}

export function paidAmountFor(row: SheetRow): number {
  const override = PAID_OVERRIDES[sheetKey(row)];
  if (override !== undefined) return override;
  return row.paid ?? 0;
}

export function billStatusOf(paid: number, total: number): BillStatus {
  return paid >= total ? 'paid' : paid > 0 ? 'partial' : 'due';
}

/** True for rows that are not bills: vacant room, owner's own unit, no tenancy. */
export function isZeroTotal(row: SheetRow): boolean {
  return (row.total ?? 0) === 0;
}

/** Rows that become stored bills — one per row whose total is non-zero. */
export function billRows(rows: SheetRow[]): SheetRow[] {
  return rows.filter((row) => !isZeroTotal(row));
}

// ---------------------------------------------------------------- parsing --

const HEADER = /মাস|মোট ব্যবহৃত|রুম নম্বর/;
const SEPARATOR = /^\|\s*-{3,}/;
const LABEL_PAIR =
  /(May|June|July|August|September|October) 2026\s+Room\s+(\d+)/g;
const MONTH_BY_LABEL = new Map<string, SheetMonth>(
  SHEET_MONTHS.map((month) => [MONTH_LABEL[month], month]),
);

/** Split a markdown table line into trimmed cells, dropping the outer blanks. */
function cellsOf(line: string): string[] {
  const out = line.split('|').map((cell) => cell.trim());
  while (out.length > 0 && out[0] === '') out.shift();
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out;
}

/** Every number written in one cell (a cell may hold a pair). */
function numbersOf(cell: string | undefined): number[] {
  return String(cell ?? '')
    .trim()
    .split(/\s+/)
    .filter((token) => token !== '')
    .map((token) => Number(token.replace(/[^0-9.-]/g, '')))
    .filter((value) => Number.isFinite(value));
}

function monthOf(label: string, line: number): SheetMonth {
  const month = MONTH_BY_LABEL.get(label);
  if (!month) throw new Error(`line ${line}: unknown month label "${label}"`);
  return month;
}

/**
 * Parse the sheet. Throws on any row it cannot read and on any self-check
 * failure except the one vacant September room 8 row the brief documents.
 */
export function parseLedgerSheet(markdown: string): SheetRow[] {
  const rows: SheetRow[] = [];
  const lines = markdown.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.startsWith('|')) continue;
    if (SEPARATOR.test(line)) continue;
    if (HEADER.test(line)) continue;

    const cells = cellsOf(line);
    if (cells.length < 3) continue;

    // Label cells first: either "May 2026 Room 1 May 2026 Room 2" in one cell,
    // or a month cell followed by a room cell (July onwards).
    const hits = [...cells[0].matchAll(LABEL_PAIR)];
    let labels = hits.map((hit) => ({
      month: monthOf(`${hit[1]} 2026`, index + 1),
      room: Number(hit[2]),
    }));
    let rest = cells.slice(1);
    const splitLabel = /^Room\s+\d+$/.test(cells[1] ?? '');
    if (labels.length === 0 && MONTH_BY_LABEL.has(cells[0]) && splitLabel) {
      labels = [
        { month: monthOf(cells[0], index + 1), room: Number(cells[1].replace(/\D/g, '')) },
      ];
      rest = cells.slice(2);
    }
    if (labels.length === 0) {
      throw new Error(`line ${index + 1}: no month/room label in "${cells[0]}"`);
    }

    const values = rest.filter((cell) => cell !== '');
    const lineNumber = index + 1;

    // Shape A (May / June): six cells, each holding one value per room — except
    // the first five, which hold a pair per room.
    if (values.length === 6) {
      const pairs = values.slice(0, 5).map((cell) => numbersOf(cell));
      const paid = numbersOf(values[5]);
      const expectPair = labels.length * 2;
      pairs.forEach((pair, cellIndex) => {
        if (pair.length !== expectPair) {
          throw new Error(
            `line ${lineNumber}: cell ${cellIndex + 1} has ${pair.length} numbers, expected ${expectPair}`,
          );
        }
      });
      if (paid.length !== labels.length) {
        throw new Error(
          `line ${lineNumber}: paid cell has ${paid.length} numbers, expected ${labels.length}`,
        );
      }
      labels.forEach((label, roomIndex) => {
        const at = roomIndex * 2;
        rows.push({
          month: label.month,
          room: label.room,
          line: lineNumber,
          shape: 'A',
          reading: pairs[0][at],
          elecUnits: pairs[0][at + 1],
          waterUnits: pairs[1][at],
          totalUnits: pairs[1][at + 1],
          elecBill: pairs[2][at],
          waste: pairs[2][at + 1],
          rent: pairs[3][at],
          charge: pairs[3][at + 1],
          prev: pairs[4][at],
          total: pairs[4][at + 1],
          paid: paid[roomIndex],
        });
      });
      continue;
    }

    // Shapes B / C (July onwards): one room per row, eleven values; October's
    // blank paid cell leaves ten.
    if (labels.length !== 1 || (values.length !== 11 && values.length !== 10)) {
      throw new Error(
        `line ${lineNumber}: unrecognised row (${labels.length} label(s), ${values.length} value(s))`,
      );
    }
    const v = values.map((cell) => numbersOf(cell)[0] ?? null);
    if (v.some((value) => value === null)) {
      throw new Error(`line ${lineNumber}: a value cell is not a number`);
    }
    const [reading, elecUnits, waterUnits, totalUnits, elecBill, waste, rent, charge, prev, total, paid] =
      v;
    rows.push({
      month: labels[0].month,
      room: labels[0].room,
      line: lineNumber,
      shape: splitLabel ? 'B' : 'C',
      reading,
      elecUnits,
      waterUnits,
      totalUnits,
      elecBill,
      waste,
      rent,
      charge,
      prev,
      total,
      paid: paid ?? null,
    });
  }

  assertSheetConsistent(rows);
  return rows;
}

/**
 * Every row must satisfy `charge = elecBill + waste + rent` and
 * `total = charge + prev`. The brief allows exactly one exception: September
 * room 8, vacant, with a stray 90 in the electricity cell and total 0.
 */
export function assertSheetConsistent(rows: SheetRow[]): void {
  const problems: string[] = [];
  for (const row of rows) {
    if (sheetKey(row) === KNOWN_VACANT_EXCEPTION) continue;
    const chargeSum = (row.elecBill ?? 0) + (row.waste ?? 0) + (row.rent ?? 0);
    if (chargeSum !== (row.charge ?? 0)) {
      problems.push(
        `line ${row.line} ${row.month} r${row.room}: charge ${row.charge} != elec+waste+rent ${chargeSum}`,
      );
    }
    if ((row.charge ?? 0) + (row.prev ?? 0) !== (row.total ?? 0)) {
      problems.push(
        `line ${row.line} ${row.month} r${row.room}: total ${row.total} != charge ${row.charge} + prev ${row.prev}`,
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(`sheet self-check failed:\n  ${problems.join('\n  ')}`);
  }
}

// ---------------------------------------------------------------- mapping --

/**
 * One row → the bill that should be stored for it. Throws when the row cannot
 * be stored faithfully: the line amounts must add up to the paper's total.
 */
export function toBillDraft(row: SheetRow): SheetBillDraft {
  if (isZeroTotal(row)) {
    throw new Error(
      `${sheetKey(row)}: zero-total row is not a bill (total ${row.total})`,
    );
  }

  const elecUnits = row.elecUnits ?? 0;
  const waterUnits = row.waterUnits ?? 0;
  const totalUnits = row.totalUnits ?? 0;
  const elecBill = row.elecBill ?? 0;
  const expectedRate = EXPECTED_RATE[row.month];

  let rate = 0;
  if (totalUnits > 0) {
    rate = elecBill / totalUnits;
    if (!Number.isInteger(rate)) {
      throw new Error(
        `${sheetKey(row)}: elecBill ${elecBill} / ${totalUnits} units is not a whole taka rate`,
      );
    }
    if (rate !== expectedRate) {
      throw new Error(
        `${sheetKey(row)}: rate ${rate} does not match the paper's ${expectedRate}`,
      );
    }
    if (elecUnits + waterUnits !== totalUnits) {
      throw new Error(
        `${sheetKey(row)}: ${elecUnits} + ${waterUnits} units != ${totalUnits} total units`,
      );
    }
  } else if (elecBill !== 0) {
    throw new Error(
      `${sheetKey(row)}: elecBill ${elecBill} with no units on the paper`,
    );
  }

  const lines: BillLine[] = [
    { kind: 'rent', label: BILL_LABELS.rent, amount: row.rent ?? 0 },
  ];

  const electricity = Math.round(elecUnits * rate);
  if (electricity !== 0) {
    lines.push({
      kind: 'electricity',
      label: BILL_LABELS.electricity,
      amount: electricity,
      detail: `${elecUnits} unit × ${rate}`,
    });
  }

  const water = Math.round(waterUnits * rate);
  if (water !== 0) {
    lines.push({
      kind: 'water',
      label: BILL_LABELS.water,
      amount: water,
      detail: `${waterUnits} unit × ${rate}`,
    });
  }

  if ((row.waste ?? 0) !== 0) {
    lines.push({ kind: 'waste', label: BILL_LABELS.waste, amount: row.waste ?? 0 });
  }

  if ((row.prev ?? 0) !== 0) {
    const prevDue: BillLine = {
      kind: 'prev_due',
      label: BILL_LABELS.prev_due,
      amount: row.prev ?? 0,
    };
    // May's carried figures are debt from before RentFlow existed: an OPENING
    // line, which the ledger carry must not subtract as a transfer.
    if (row.month === '2026-05') prevDue.opening = true;
    lines.push(prevDue);
  }

  const utilitiesTotal = electricity + water;
  if (utilitiesTotal !== elecBill) {
    throw new Error(
      `${sheetKey(row)}: split lines ${utilitiesTotal} != paper's elecBill ${elecBill}`,
    );
  }

  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  if (total !== row.total) {
    throw new Error(
      `${sheetKey(row)}: lines add up to ${total}, paper says ${row.total}`,
    );
  }

  const paidAmount = paidAmountFor(row);
  return {
    month: row.month,
    roomNumber: roomNumberOf(row.room),
    lines,
    utilitiesTotal,
    total,
    paidAmount,
    status: billStatusOf(paidAmount, total),
  };
}

/** Every bill the paper produces, in month/room order. */
export function toBillDrafts(rows: SheetRow[]): SheetBillDraft[] {
  return billRows(rows)
    .slice()
    .sort((a, b) => a.month.localeCompare(b.month) || a.room - b.room)
    .map((row) => toBillDraft(row));
}

/** Per-month figures over the sheet rows (before the paid override is applied). */
export function monthTotals(rows: SheetRow[]): MonthTotal[] {
  return SHEET_MONTHS.map((month) => {
    const monthRows = rows.filter((row) => row.month === month);
    const bills = billRows(monthRows);
    return {
      month,
      label: MONTH_LABEL[month],
      rows: monthRows,
      bills,
      billed: bills.reduce((sum, row) => sum + (row.total ?? 0), 0),
      paid: bills.reduce((sum, row) => sum + (row.paid ?? 0), 0),
      paidWithOverrides: bills.reduce((sum, row) => sum + paidAmountFor(row), 0),
      ledgerCount: bills.filter((row) => paidAmountFor(row) > 0).length,
    };
  });
}
