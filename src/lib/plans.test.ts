import { describe, expect, it } from 'vitest';
import { financeCategoryLabel } from './financeCategories';
import { pick } from './i18n/translate';
import { calculatePlanPricing, normalizePlanKey } from './plans';

describe('unified pricing & plans', () => {
  it('maps 1-3 rooms to Starter (free for 6 months)', () => {
    for (const count of [1, 2, 3]) {
      const p = calculatePlanPricing(count);
      expect(p.plan).toBe('free');
      expect(p.monthly).toBe(0);
      expect(p.annual).toBe(0);
    }
  });

  it('maps 4-5 rooms to Building floor (৳199/mo, ৳1,990/yr)', () => {
    for (const count of [4, 5]) {
      const p = calculatePlanPricing(count);
      expect(p.plan).toBe('building');
      expect(p.isFloor).toBe(true);
      expect(p.monthly).toBe(199);
      expect(p.annual).toBe(1990);
      expect(p.annualSavings).toBe(398);
    }
  });

  it('maps 6+ rooms to Building per-room (৳35/room/mo, 2 months free yearly)', () => {
    const p15 = calculatePlanPricing(15);
    expect(p15.plan).toBe('building');
    expect(p15.isFloor).toBe(false);
    expect(p15.monthly).toBe(525);
    expect(p15.annual).toBe(5250);
    expect(p15.annualSavings).toBe(1050);
  });

  it('normalizes legacy plan keys into Starter or Building', () => {
    expect(normalizePlanKey('free')).toBe('free');
    expect(normalizePlanKey('building')).toBe('building');
    expect(normalizePlanKey('starter')).toBe('building');
    expect(normalizePlanKey('pro')).toBe('building');
    expect(normalizePlanKey('enterprise')).toBe('building');
  });
});

describe('finance category labels', () => {
  it('translates building, household, personal, and others categories', () => {
    const enT = (bn: string, en: string) => pick('en', bn, en);
    const bnT = (bn: string, en: string) => pick('bn', bn, en);

    expect(financeCategoryLabel('সংসার ও বাজার', enT)).toBe('Household & groceries');
    expect(financeCategoryLabel('পরিবার ও ব্যক্তিগত', enT)).toBe('Family & personal');
    expect(financeCategoryLabel('চিকিৎসা ও শিক্ষা', enT)).toBe('Medical & education');
    expect(financeCategoryLabel('অন্যান্য', enT)).toBe('Others');
    expect(financeCategoryLabel('অন্যান্য', bnT)).toBe('অন্যান্য');
  });
});
