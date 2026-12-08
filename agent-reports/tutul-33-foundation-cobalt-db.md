# Brief 33 Report — Foundation: Cobalt-Ivory Design System, English-First i18n, Admin Users/Property RPCs & Edge Function

Branch: `brief/tutul-33-foundation-cobalt-db` (commit `fdc42ac`)
Worktree: `D:\projects\rentflow-wt\tutul-33-foundation-cobalt-db`

## 1. What changed, file by file

- `index.html`: Set `<html lang="en">`, `<meta name="theme-color" content="#2A468E" />`, and loaded `Bricolage Grotesque` (600,700,800), `IBM Plex Sans` (400,500,600,700), `Noto Sans Bengali` (400,500,600,700), and `IBM Plex Mono` (400,500,600).
- `src/theme/tokens.css`: Preserved all Tailwind v4 `@theme` token names while remapping to the locked Cobalt-Ivory palette (`#f8fbe2`/`#eef2d4`/`#ffffff` surfaces, `#18264e`/`#4b5c82`/`#6b7a9d` ink, `#2a468e`/`#1e3570`/`#ebf0fa`/`#93a3cc` primary, `#047857`/`#ecfdf5` paid-only emerald, `#c92a2a`/`#fef2f2` danger, `#b45309`/`#fffbeb` warning, `#0b6992`/`#edf7fc` info, Cobalt-tinted shadows, `4px/8px/12px` radii, cerulean + citron body radial wash suppressed in `@media print`). Added `--color-accent`, `--color-accent-tint`, `--color-accent-ink`, `--color-info-accent`, `--color-hero`, `--font-display`, `--font-mono`, and `[data-lang="bn"]` font/line-height rules. `src/theme/print.css` and `src/theme/print-summary.css` untouched.
- `src/lib/i18n/storage.ts`: Changed `DEFAULT_LANG` from `'bn'` to `'en'`.
- `src/lib/i18n/provider.tsx`: Synced `document.documentElement.dataset.lang = lang` alongside `document.documentElement.lang = lang`.
- `src/lib/i18n/i18n.test.ts`: Updated default language expectations to `'en'` while continuing to verify both `'en'` and `'bn'` formatters, `t()`, persistence, and storage-unavailable fallback.
- `src/components/Button.tsx`: Upgraded to Cobalt-Ivory styling (`#2A468E` primary, `#1E3570` hover, `min-h-[44px]`, `#EBF0FA`/`#2A468E` secondary, `#C92A2A`/`#FEF2F2` danger, optional `size?: 'md' | 'sm'`), zero green brand hexes.
- `src/components/Sidebar.tsx`: Upgraded to `#18264E` rail, `#C7CE5B` / `#4B9CC2` brand mark and role accents, `#2A468E` + `3px #C7CE5B` inset bar active nav item, live `EN / বাংলা` segmented toggle (persisting via `onChangeLang` -> `repository.updateProfileLanguage`), `Super Admin` link, zero green brand hexes.
- `src/components/AppShell.tsx` & `src/components/BottomNav.tsx`: Upgraded mobile top bar to `#18264E` with live `EN / বাংলা` toggle next to `Admin` badge, `min-h-dvh`, Cobalt-Ivory active bottom nav pill (`#ECF6FB` / `#2A468E`), and Cobalt switcher sheet.
- `src/components/KpiCard.tsx`: Added optional `tone?: 'default' | 'paid' | 'due' | 'info' | 'accent'` prop with `font-display` tabular-nums styling while remaining backward-compatible.
- `src/components/StatusChip.tsx`: Updated semantic colors (`paid` `#047857`/`#ECFDF5`, `partial`/`due` `#B45309`/`#FFFBEB`, `overdue` `#C92A2A`/`#FEF2F2`, `loan`/`info` `#0B6992`/`#EDF7FC`).
- `src/components/{Input,Select,Sheet,PageHeader,RadioCard,MonthSelect,EmptyState,ErrorState}.tsx`: Updated to `8px`/`12px` radii, centered select chevron, Cobalt focus halo (`#2A468E`/`#C2D1EE`), Cobalt scrim, and `font-display` headings with zero unwrapped Bangla strings.
- `src/lib/types.ts`: Added `'building'` to `PropertyPlanName`, `'owner'` to `PropertyInvite['role']`, added `AdminUserMembership`, and extended `AdminUserSummary` with `isAdmin` and `memberships`.
- `src/lib/repository/types.ts`: Expanded `inviteMember` role to `PropertyRole`, added `AdminUpdateUserInput`, `AdminManageMembershipInput`, `AdminCreatePropertyInput`, `AdminCreateOrInviteUserInput`, `AdminCreateOrInviteUserResult`, and corresponding `RentFlowRepository` methods.
- `src/lib/repository/memory.ts` & `src/lib/repository/memory.test.ts`: Implemented full in-memory multi-user store, `adminListUsers` (with `isAdmin` + `memberships`), `adminUpdateUser` (with `LAST_ADMIN_REQUIRED`), `adminManageMembership` (with `LAST_OWNER_REQUIRED`), `adminCreateProperty`, and `adminCreateOrInviteUser` (`create` + `invite` + `'building'` plan + `'owner'` invite), plus tests.
- `src/lib/repository/supabase.ts` & `src/lib/repository/supabase.test.ts`: Updated `mapPlanName` (`'building'`), `mapInvite` (`'owner'`), `getProfileLanguage` (`'en'` default), `adminListUsers` (`rpc_admin_list_users`), `adminUpdateUser` (`rpc_admin_update_user`), `adminManageMembership` (`rpc_admin_manage_membership`), `adminCreateProperty` (`rpc_admin_create_property`), and `adminCreateOrInviteUser` (direct `property_invites` for `invite` when property given; `admin-create-user` Edge Function invocation with `ADMIN_EDGE_FN_UNAVAILABLE` fallback for `create`), plus `FakeDatabase` RPC mocks and tests.
- `supabase/schema.sql`: Updated `profiles.language` column default to `'en'` (idempotent `alter column`, existing rows untouched), idempotently recreated `properties_plan_name_check` (including `'building'`) and `property_invites_role_check` (including `'owner'`), and added `rpc_admin_list_users`, `rpc_admin_update_user`, `rpc_admin_manage_membership`, and `rpc_admin_create_property` (`SECURITY DEFINER`, `is_platform_admin()` checks, audit logging).
- `supabase/functions/admin-create-user/index.ts`: Created Deno Edge Function verifying caller JWT and `platform_admins` membership, supporting `mode: 'create' | 'invite'`, `profiles` upsert, optional `platform_admins` grant, optional property creation or `property_members` / `property_invites` linking, and `audit_logs` recording.

## 2. Checks run & real output

Ran `npm run verify` (`tsc --noEmit -p tsconfig.json && vitest run && node scripts/check-untranslated.mjs && vite build`):
- `typecheck`: passed with 0 errors.
- `vitest run`: 8 test files passed (`126 passed | 21 skipped` — the 21 skipped are existing environment-gated tests in `scripts/ledger-sheet.test.ts`):
  - `src/lib/i18n/common.test.ts`: 3 passed
  - `src/lib/engine/engine.test.ts`: 41 passed
  - `scripts/ledger-sheet.test.ts`: 29 tests (8 passed, 21 skipped)
  - `src/lib/repository/supabase.test.ts`: 8 passed
  - `src/lib/repository/memory.test.ts`: 35 passed
  - `src/lib/i18n/i18n.test.ts`: 21 passed
  - `src/screens/18-manual-adjustment.test.ts`: 6 passed
  - `src/screens/19-collection-due-list.test.ts`: 4 passed
- `check:untranslated`: `untranslated-Bangla check OK — 198 accepted occurrence(s), baseline unchanged.`
- `vite build`: built cleanly (`dist/index.html 1.25 kB`, `dist/assets/index-Di0ru_hs.css 70.33 kB`, `dist/assets/index-C5iftpeV.js 1,018.62 kB`).

Verified file ownership & hex audit:
- `git diff --name-only HEAD~1` touches only files under `Owns`; `src/theme/print.css`, `src/theme/print-summary.css`, and all `src/screens/*` are untouched.
- No green/emerald brand hexes remain in `src/theme/tokens.css` or `src/components/*` (only semantic Paid-only `#047857` / `#ECFDF5` / `#A7F3D0`).

## 3. What I could not do, and why

- Did not apply `supabase/schema.sql` to a live Supabase instance or deploy `supabase/functions/admin-create-user` (no live DB credentials / deployment requested in this worktree brief; `apply-schema.mjs` table/policy counts remain satisfied with 14 tables and 26+ RLS policies).

## 4. Assumptions made

- In `AdminShell`/`Sidebar`, clicking the `EN / বাংলা` toggle updates the UI language immediately and calls `repository.updateProfileLanguage(next).catch(() => {})` so unauthenticated or offline contexts never error out.
- In `supabase.ts` `adminCreateOrInviteUser` with `mode: 'invite'` and `newProperty`, the property is initially created with `ownerId: adminId` via `rpc_admin_create_property` and a `'pending'` `property_invites` row (default `'owner'` role) is inserted so invite-link onboarding works immediately even before the Edge Function is deployed.

## 5. Skill candidate

None.
