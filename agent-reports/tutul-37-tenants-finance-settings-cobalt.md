# Brief 37 Report — Tenants, Finance & Settings Screens (Cobalt-Ivory Overhaul)

## 1. What changed (file by file)
- `src/screens/09-tenant-list.tsx`: Replaced legacy `#095E54`/`#118B7C`/`#0B6A5F` active filter chips and `#CBEAE5` avatar gradient with Cobalt-Ivory styling (`#2A468E` active pill, `#EBF0FA` avatar tint, `#047857` Paid/Active-only badge, `#C92A2A` True Red due badge, `#B45309` Amber partial badge, `#4B9CC2` dashed vacant border). Preserved natural room-number sorting (`01, 02… 15`) on both occupied tenants and vacant rooms.
- `src/screens/10-add-tenant.tsx`: Applied Cobalt-Ivory card/input/button/alert styling, `tabular-nums` money/date display, and natural room-number sorting on the vacant room selector.
- `src/screens/11-tenant-profile.tsx`: Updated identity/financials/history cards, Cobalt avatars (`#EBF0FA`/`#2A468E`), True Red (`#C92A2A`) move-out tile and due total, Emerald (`#047857`) settled/active badges, and `tabular-nums` alignment.
- `src/screens/12-edit-tenant.tsx`: Applied Cobalt-Ivory cards, buttons, and focus/border states.
- `src/screens/13-shift-room.tsx`: Added natural room-number sorting on room options, Cobalt-Ivory room selector cards (`#2A468E`/`#EBF0FA`), `tabular-nums` rent display, and True Red (`#C92A2A`) destructive confirmation action.
- `src/screens/14-move-out.tsx`: Applied Cobalt-Ivory cards and `tabular-nums` financial breakdown, added True Red (`#C92A2A` / `#FEF2F2`) permanent move-out consequences alert, and updated CTA/confirmation sheet to True Red destructive styling.
- `src/screens/15-vacated-archive.tsx`: Updated search/filter chips to Deep Cobalt (`#2A468E` active), Cobalt-Ivory archive cards, and True Red delete confirmation action.
- `src/screens/16-tenant-history.tsx`: Updated Cobalt timeline markers (`#2A468E`), Cobalt avatar tint, Emerald (`#047857`) payment amounts, and `tabular-nums` alignment.
- `src/screens/26-income-expense-list.tsx`: Styled Income KPI/rows strictly in Emerald (`#047857` / `#ECFDF5`), Expense strictly in True Red (`#C92A2A` / `#FEF2F2`), Net & filter tabs/actions in Cobalt (`#2A468E`), removed duplicate unreachable `filtered.length === 0` branch, and applied `tabular-nums`.
- `src/screens/27-add-income-expense.tsx`: Applied Cobalt-Ivory inputs/cards/buttons, semantic Income (`#047857`/`#ECFDF5`) and Expense (`#C92A2A`/`#FEF2F2`) radio cards, and `tabular-nums`.
- `src/screens/28-cashflow-summary.tsx`: Updated KPI cards, SVG chart bars (`#047857` income / `#C92A2A` expense), formula card, and category breakdowns to Cobalt-Ivory semantic colors with `tabular-nums`.
- `src/screens/29-settings-hub.tsx`: Applied Cobalt-Ivory row/icon styling, Citron-Olive (`#C7CE5B`) Super Admin badge & room-count chip, natural room range computation, and added `'building'` plan label alongside `'free'`/`'starter'`/`'pro'`/`'enterprise'` with subscription status badge.
- `src/screens/30-rooms-management.tsx`: Enforced natural room-number sorting (`01, 02… 15`), added plan capacity bar with `'building'` plan label support, applied Cobalt-Ivory buttons/cards/sheets and Citron future-cycle notice, and kept True Red vacant-room delete controls.
- `src/screens/31-property-management.tsx`: Applied Cobalt-Ivory section cards, inputs, Cobalt switch/save buttons, Citron locked-rule banner (`Never rewrites stored bills`), and `tabular-nums` inputs.
- `src/screens/32-profile.tsx`: Applied Cobalt-Ivory avatar/cards/buttons, Cobalt active language toggle, `tabular-nums` phone/OTP fields, and True Red sign-out controls.
- `src/screens/36-team-management.tsx`: Applied Cobalt-Ivory cards/badges (`owner`, `manager`, `caretaker`), active/pending count chips, permission boundaries summary card, and True Red revoke/disable actions.
- `src/screens/38-audit-logs.tsx`: Applied Cobalt-Ivory card/shadow, Cerulean (`#0B6992`/`#EDF7FC`) action pill, monospace detail text, and `tabular-nums` timestamps.

## 2. Checks run & real output
- `npm run verify` (`tsc --noEmit -p tsconfig.json && vitest run && node scripts/check-untranslated.mjs && vite build`):
  - `typecheck`: passed with 0 errors.
  - `vitest run`: 8 test files passed, 126 tests passed, 21 skipped (`scripts/ledger-sheet.test.ts`).
  - `check:untranslated`: `untranslated-Bangla check OK — 198 accepted occurrence(s), baseline unchanged.`
  - `vite build`: `157 modules transformed`, `built in 4.98s`.
- Legacy brand token grep on `src/screens`: 0 matches remaining in any of the 17 owned files.
- Git commit on `brief/tutul-37-tenants-finance-settings-cobalt`: `efc4d94`.

## 3. Could not do / blockers
- None. Note: `node_modules` was linked via directory junction (`cmd /c mklink /J node_modules D:\projects\rentflow-aistudio-google\node_modules`) to run verification in the worktree (untracked/ignored by git).

## 4. Assumptions
- Kept existing `scripts/untranslated-baseline.json` untouched and wrapped all newly added Bangla UI copy in `t(bn, en)` so `check:untranslated` stayed green without modifying baseline entries.
- Kept existing `rentflow` data/repository contracts and route paths (`/more`, `/tenants`, `/finance`, `/settings/*`, etc.) unchanged while aligning the visual system to `design-output/screens/*.html` and `public_handoff/color.md`.

## 5. Skill candidate
- None.
