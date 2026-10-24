import type { Tenant } from './types';

/**
 * Small display helpers shared by the tenant + loan screens. Pure functions,
 * no IO. Money/number formatting goes through the language layer's `fmt.*`.
 */

/** 'রাহাত হোসেন' → 'রা' — avatar initials, matching the design canvas. */
export function initials(name: string): string {
  return name.trim().slice(0, 2);
}

/** Remaining amount on a bill, never negative (seed has a small overpayment). */
export function openAmount(total: number, paid: number): number {
  return Math.max(0, total - paid);
}

/** '2026-08' + (−1) → '2026-07' */
export function addMonths(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const total = year * 12 + (monthNumber - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Today's calendar month as 'YYYY-MM'. Local time — the owner's own month. */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Active tenant name per room, for room pickers / shift lists. */
export function tenantNameByRoom(tenants: Tenant[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const tenant of tenants) {
    if (tenant.roomId) map.set(tenant.roomId, tenant.name);
  }
  return map;
}
