import type { I18n } from './i18n';
import type { PropertyPlanName } from './types';

export type CanonicalPlanKey = 'free' | 'building';

export interface PlanDefinition {
  key: CanonicalPlanKey;
  minRooms: number;
  maxRooms: number;
  defaultRoomLimit: number;
  freeMonths?: number;
  perRoomMonthly: number;
  minFloorMonthly: number;
  floorMaxRooms: number;
}

export const STARTER_PLAN: PlanDefinition = {
  key: 'free',
  minRooms: 1,
  maxRooms: 3,
  defaultRoomLimit: 3,
  freeMonths: 6,
  perRoomMonthly: 0,
  minFloorMonthly: 0,
  floorMaxRooms: 3,
};

export const BUILDING_PLAN: PlanDefinition = {
  key: 'building',
  minRooms: 4,
  maxRooms: 500,
  defaultRoomLimit: 20,
  perRoomMonthly: 35,
  minFloorMonthly: 199,
  floorMaxRooms: 5,
};

export const CANONICAL_PLANS: readonly PlanDefinition[] = [
  STARTER_PLAN,
  BUILDING_PLAN,
];

/** Map legacy stored plan names ('starter' | 'pro' | 'enterprise') onto the 2 unified plans. */
export function normalizePlanKey(
  planName: PropertyPlanName | string | undefined,
): CanonicalPlanKey {
  return planName === 'free' ? 'free' : 'building';
}

export function getPlanDefinition(
  planName: PropertyPlanName | string | undefined,
): PlanDefinition {
  return normalizePlanKey(planName) === 'free' ? STARTER_PLAN : BUILDING_PLAN;
}

export function calculatePlanPricing(
  rooms: number,
  planOverride?: CanonicalPlanKey,
): {
  plan: CanonicalPlanKey;
  isFloor: boolean;
  monthly: number;
  annual: number;
  annualSavings: number;
} {
  const clamped = Math.max(1, Math.min(500, Math.round(rooms || 1)));
  const plan: CanonicalPlanKey =
    planOverride ?? (clamped <= STARTER_PLAN.maxRooms ? 'free' : 'building');

  if (plan === 'free') {
    return {
      plan: 'free',
      isFloor: false,
      monthly: 0,
      annual: 0,
      annualSavings: 0,
    };
  }

  const effectiveRooms = Math.max(BUILDING_PLAN.minRooms, clamped);
  const isFloor = effectiveRooms <= BUILDING_PLAN.floorMaxRooms;
  const monthly = isFloor
    ? BUILDING_PLAN.minFloorMonthly
    : effectiveRooms * BUILDING_PLAN.perRoomMonthly;
  const annual = monthly * 10; // 2 months free
  const annualSavings = monthly * 2;

  return {
    plan: 'building',
    isFloor,
    monthly,
    annual,
    annualSavings,
  };
}

export function planOptionLabel(
  plan: CanonicalPlanKey,
  t: I18n['t'],
): string {
  if (plan === 'free') {
    return t(
      'স্টার্টার (১–৩ রুম · ৬ মাস ফ্রি)',
      'Starter (1–3 rooms · Free 6 mo)',
    );
  }
  return t(
    'বিল্ডিং পার-রুম (৪–৫০০ রুম · ৳৩৫/রুম/মাস)',
    'Building Per-Room (4–500 rooms · ৳35/room/mo)',
  );
}

export function planShortLabel(
  planName: PropertyPlanName | string | undefined,
  t: I18n['t'],
): string {
  return normalizePlanKey(planName) === 'free'
    ? t('স্টার্টার (১–৩ রুম)', 'Starter (1–3 rooms)')
    : t('বিল্ডিং পার-রুম (৪–৫০০)', 'Building (4–500 rooms)');
}

export function planLimitRangeLabel(
  plan: CanonicalPlanKey,
  t: I18n['t'],
  digits: (v: string | number) => string,
): string {
  const def = plan === 'free' ? STARTER_PLAN : BUILDING_PLAN;
  return t(
    `${digits(def.minRooms)} থেকে ${digits(def.maxRooms)} রুম`,
    `${def.minRooms} to ${def.maxRooms} rooms`,
  );
}
