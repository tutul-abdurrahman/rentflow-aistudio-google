# Report — Brief 36 (Core Billing, Collection, Ledger & Print Screens — Cobalt-Ivory Overhaul)

## 1. What changed, file by file
- `src/screens/02-dashboard.tsx`: Replaced the dark-teal hero (`from-[#122633] via-[#133840] to-[#0D6258]`, `emerald-*`) with Deep Cobalt-Navy (`from-[#18264E] via-[#213364] to-[#2A468E]`, `#4B9CC2` / `#C7CE5B` progress bar and accents, `#047857` Emerald strictly on Paid/Collected status, `#C92A2A` True Red on Due), updated header/action/shortcut styling to Cobalt-Ivory (`#EBF0FA`, `#8CC3DD`, `#F6F8D4`), and ensured `dueList` renders in natural numeric room order (`localeCompare(..., { numeric: true })`) in both the dashboard list and notification sheet.
- `src/screens/03-meter-entry.tsx`: Applied natural numeric room sorting (`sortedRooms`), updated the locked-month banner and water meter card (`÷ (occupied + 1)`) to Cerulean-tinted Cobalt-Ivory surfaces (`#EDF7FC`, `#8CC3DD`, `#E9F5FA`), and styled room number badges with `#EBF0FA` / `#2A468E`.
- `src/screens/04-receipt-grid-print.tsx`: Updated the `.no-print` toolbar to Deep Cobalt-Navy (`#18264E`) with `#C7CE5B` Citron primary print CTA, sorted printed slips naturally by room number, styled receipt reference in `#2A468E` monospace, and preserved `.print-04`, `.print-stage`, `.print-sheet`, `.receipt-grid`, `.receipt`, and `print.css` 6-up A4 geometry.
- `src/screens/17-bill-preview.tsx`: Added Cobalt-Cerulean top accent bar (`from-[#2A468E] to-[#4B9CC2]`), semantic Paid (`#047857` / `#ECFDF5`) and Due (`#C92A2A` / `#FEF2F2`) KPI cells, natural numeric room sorting on bill cards/table and vacant room list, Cobalt-Ivory hover/badge tokens, and `buttonClass` on sheet CTA.
- `src/screens/18-manual-adjustment.tsx`: Replaced `sortOrder`/lexicographical room sorting with natural numeric room sorting, styled info callout (`#EDF7FC` / `#8CC3DD`), adjustment type badges (`#2A468E`, `#C92A2A`, `#0B6992`), error text (`#C92A2A`), and cancel link via `buttonClass`, while keeping `priceUnitsAdjustment` and all test contracts intact.
- `src/screens/19-collection-due-list.tsx`: Replaced the legacy `#095E54` / `#118B7C` / `#0B6A5F` Collect button gradient with Cobalt-Navy primary (`#2A468E` / `#1E3570`), added Cobalt-Cerulean top accent bar and semantic Paid (`#047857`) / Due (`#C92A2A`) summary styling, Cobalt-Ivory avatar/reminder/payments controls, and natural numeric room sorting.
- `src/screens/20-payment-success.tsx`: Updated confirmation badge and amount strictly to Paid Emerald (`#047857` / `#ECFDF5`), added Paid/Partial status pill, `#C92A2A` vs `#047857` remaining due styling, tabular numerals, and `buttonClass` for primary/secondary CTAs while preserving the print-then-collect flow.
- `src/screens/21-single-receipt.tsx`: Updated the `.no-print` toolbar to Deep Cobalt-Navy (`#18264E`) with `#C7CE5B` Citron print CTA, styled receipt reference in `#2A468E` monospace, and preserved `.print-21`, `.print-stage`, `.print-sheet`, `.receipt-frame`, and `print.css` single-slip A4 geometry.
- `src/screens/22-monthly-summary-ledger.tsx`: Replaced the `#149A89` / `#0B6A5F` top accent bar with Cobalt-Cerulean (`from-[#2A468E] to-[#4B9CC2]`), applied Paid Emerald (`#047857`) and Due True Red (`#C92A2A`) semantics to summary and table cells, ensured natural numeric room sorting on ledger rows and filter options, and preserved `body.print-summary`, `.ledger-card`, `.ledger-scroll`, `.ledger-table`, `.no-print`, `.print-only`, and CSV export.

## 2. Verification & Output
Command run: `npm run verify` (after final edits, before commit)
- `tsc --noEmit -p tsconfig.json`: passed (exit 0)
- `vitest run`: 8 test files passed (`126 passed | 21 skipped` — `21 skipped` are pre-existing environment-gated tests in `scripts/ledger-sheet.test.ts`), including `src/screens/18-manual-adjustment.test.ts` (6/6 passed) and `src/screens/19-collection-due-list.test.ts` (4/4 passed).
- `node scripts/check-untranslated.mjs`: `untranslated-Bangla check OK — 198 accepted occurrence(s), baseline unchanged.`
- `vite build`: built cleanly (`157 modules transformed`, `dist/index.html`, `dist/assets/index-DY3jwJcy.css`, `dist/assets/index-DTL7RyLN.js`).
- Grep check across all 9 owned screens for `0D7A6D|095E54|118B7C|0B6A5F|149A89|122633|133840|0D6258|emerald-`: 0 matches found.
- Committed on `brief/tutul-36-billing-print-cobalt` (`9368d68`).

## 3. Could not do / blockers
None.

## 4. Assumptions
- Kept existing entries in `scripts/untranslated-baseline.json` intact (all new copy wrapped in `t(bn, en)`) so `npm run check:untranslated` passes without touching `scripts/untranslated-baseline.json`.
- Used `asciiDigits(...).localeCompare(..., undefined, { numeric: true, sensitivity: 'base' })` (matching `09-tenant-list.tsx`) for natural numeric room sorting across all owned screens.

## 5. Skill candidate
None.
