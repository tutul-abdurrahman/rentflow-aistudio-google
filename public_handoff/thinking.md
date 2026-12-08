# Thinking — Do Not Normalize These Decisions

1. **Cobalt-Ivory 4-band palette (`#F8FBE2` / `#C7CE5B` / `#4B9CC2` / `#2A468E`) is locked:** Never drift back to bottle-green brand surfaces, dark gradient hero boxes, or Tailwind indigo/violet defaults.
2. **Emerald (`#047857`) is strictly for Paid/Collected/Active money states:** Never tint buttons, backgrounds, navigation rails, or marketing containers green.
3. **True Vermillion Red (`#C92A2A` text / `#DC2626` borders) is locked for Due/Error/Danger:** Never substitute magenta-pink (`#B0175F`) where South Asian landlords expect clear red.
4. **Natural numeric room sorting is mandatory everywhere:** Rooms (`01, 02… 15`) always sort numerically in `tenant-list`, `dashboard`, `bill-preview`, `collection-due-list`, `rooms-management`, and `monthly-summary-ledger` — never alphabetically by tenant name.
5. **Preserve A4 print truth:** `src/theme/print.css` (`2×3` 6-up slip grid on `receipt-grid-print`) and `src/theme/print-summary.css` (A4 landscape `monthly-summary-ledger`) must keep their exact page geometry and zero screen shadows when printing.
6. **Per-room pricing is transparent and manual-first:** 3 rooms free forever, `৳199/mo` floor for 4–5 rooms, `৳35/room/mo` from 6 rooms up, annual `2 months free` (`10× monthly`), 14-day full trial, and manual bKash/Nagad + Super Admin activation (no v1 card checkout).
7. **Super Admin `/admin` Users view must never hide relationships:** Keep inline `Property · Role` badges visible per user row, keep all 3 filters (Property, Role, Status/Admin) + Edit User + Add/Invite User & Create Property drawers accessible in one place.
8. **Zero generic UI filler:** Keep Wise-style dashed fee/bill breakdowns, Basecamp-style inline `?` rule explainers (`÷ (occupied + 1)`), tabular numbers (`tabular-nums`), and English-first copy with live `EN / বাংলা` switching.
