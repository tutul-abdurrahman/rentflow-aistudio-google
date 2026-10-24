import { describe, expect, it } from 'vitest';
import { ADJUSTMENT_TYPE_LABELS, adjustmentTypeLabel } from './common';

/**
 * RentFlow — shared adjustment labels (src/lib/i18n/common.ts).
 *
 * The bill line's `detail` is DATA: it is persisted with the bill and never
 * rewritten. A units adjustment stores its unit count and the rate it was
 * priced at next to the type name ('<type name> · <units> × <rate>'), so the
 * display lookup has to translate the NAME and leave the numbers alone.
 */
describe('adjustmentTypeLabel', () => {
  it('translates a plain stored type name', () => {
    expect(adjustmentTypeLabel('bn', ADJUSTMENT_TYPE_LABELS.units)).toBe('অতিরিক্ত ইউনিট');
    expect(adjustmentTypeLabel('en', ADJUSTMENT_TYPE_LABELS.units)).toBe('Extra units');
    expect(adjustmentTypeLabel('en', ADJUSTMENT_TYPE_LABELS.charge)).toBe('One-time charge');
    expect(adjustmentTypeLabel('en', ADJUSTMENT_TYPE_LABELS.prev_due)).toBe('Previous due');
  });

  it('translates the type name of a compound detail and leaves the numbers alone', () => {
    expect(adjustmentTypeLabel('en', 'অতিরিক্ত ইউনিট · 10 × 7.5')).toBe(
      'Extra units · 10 × 7.5',
    );
    expect(adjustmentTypeLabel('bn', 'অতিরিক্ত ইউনিট · 10 × 7.5')).toBe(
      'অতিরিক্ত ইউনিট · 10 × 7.5',
    );
  });

  it('passes owner text through unchanged — it is never translated', () => {
    expect(adjustmentTypeLabel('en', 'নতুন কল')).toBe('নতুন কল');
    expect(adjustmentTypeLabel('bn', 'নতুন কল')).toBe('নতুন কল');
    // A compound detail whose name is owner text stays untouched too.
    expect(adjustmentTypeLabel('en', 'নতুন কল · 3 × 5')).toBe('নতুন কল · 3 × 5');
    expect(adjustmentTypeLabel('en', '')).toBe('');
  });
});
