/**
 * RentFlow — feature switches (brief 26).
 *
 * The app ships as a 4-tab rent manager for one property. Loans and the
 * income/expense tracker stay in the codebase and in the database; they are
 * simply switched off here. Flip a flag back to `true` and the routes, nav
 * rows and table columns return with no other edit.
 *
 * Why `isOn()` and not `export const features = { loans: false }`:
 * a literal `false` lets TypeScript narrow the check away, so the guarded
 * branches can be tree-shaken out of the build. A function call keeps every
 * branch real and reviewable.
 */

export type FeatureFlag = 'loans' | 'finance' | 'billReady';

const FLAGS: Record<FeatureFlag, boolean> = {
  loans: false,
  finance: false,
  billReady: false,
};

/** True when the feature is switched on. The only place a flag is read. */
export function isOn(flag: FeatureFlag): boolean {
  return FLAGS[flag];
}
