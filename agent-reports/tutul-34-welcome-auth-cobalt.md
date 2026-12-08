# Brief 34 Report — Public `/welcome` Landing & Pricing + Cobalt-Ivory Auth/Onboarding Overhaul

## 1. What changed, file by file
- `src/app/routes.tsx`: Imported `Landing` from `../screens/00-landing` and registered `{ path: '/welcome', Component: Landing, shell: 'bare' }`.
- `src/app/App.tsx`: Added `'/welcome'` to `PUBLIC_BARE_PATHS` so `/welcome` renders in `BareLayout` without requiring authentication.
- `src/app/AuthGuard.tsx`: Updated unauthenticated redirect logic so `!userId` on `location.pathname === '/'` redirects to `'/welcome'`, while explicit protected routes keep redirecting to `/login?redirect=...`.
- `src/screens/00-landing.tsx` (new): Built the bilingual (`EN / বাংলা`) public `/welcome` marketing & per-room pricing screen matching `design-output/screens/landing.html` (sticky header with session-aware `Open Dashboard → /` CTA when signed in, Cream-Ivory hero with radial Cerulean/Citron wash + dot-veil and zero square grid, Jannat Villa layered preview + Room 01 dashed slip + `?` water-split disclosure, Paper Khata vs Engine Proof pair, 4-step monthly cycle strip, interactive per-room calculator with `1–3` free `৳0` / `4–5` `৳199` floor / `6+` `৳35/room/mo` / annual `2 months free` / equal-height summary card / `?` bKash & Nagad disclosure, Starter Free vs Building Per-Room cards, Bangladesh trust cards, collapsible FAQ `<details>`, and `#18264E` 4-column footer with `#C7CE5B` top border).
- `src/screens/01-login.tsx`: Overhauled to Cobalt-Ivory card shell (`#F8FBE2` radial-washed ground, `#2A468E` brand mark, live `EN / বাংলা` pill toggle, True Red inline alert banner, Cobalt password visibility button, and back-to-`/welcome` link) while preserving `supabase.auth.signInWithPassword` and redirect handling.
- `src/screens/05-signup.tsx`: Overhauled to Cobalt-Ivory 2-step card + success state with live `EN / বাংলা` pill toggle, step progress badge, 6-digit OTP inputs, and preserved `signUp` / `verifyOtp` / `resend` Supabase logic.
- `src/screens/06-forgot-password.tsx`: Overhauled to Cobalt-Ivory 3-step recovery card + confirmation state with live `EN / বাংলা` pill toggle and preserved `resetPasswordForEmail` / `exchangeCodeForSession` / `verifyOtp` / `updateUser` / `signOut` logic.
- `src/screens/07-onboarding.tsx`: Overhauled to Cobalt-Ivory 3-step setup wizard (`Language → Property details → Rooms & rates`) with live `EN / বাংলা` pill toggle, `midMonthRule` and `waterSplitRule` selectors + `?` owner `+1` disclosure, room stepper + plan hint, and preserved `createProperty` / `updateProperty` / `addRoom` logic.
- `src/screens/08-onboarding-success.tsx`: Overhauled to Cobalt-Ivory summary card with live `EN / বাংলা` pill toggle, dashed property/rate breakdown, bKash/Nagad activation guide with property reference code, and status-aware CTA (`/pending-approval` vs `/`).
- `src/screens/34-pending-approval.tsx`: Overhauled to Cobalt-Ivory gate card with live `EN / বাংলা` pill toggle, property status chip (`Pending` / `Rejected` / `Expired` / `Suspended`), rejection reason box, bKash/Nagad & Dhaka Support dashed card, manual refresh notice, property switcher, and sign-out action.
- `src/screens/37-accept-invite.tsx`: Overhauled to Cobalt-Ivory invite card with live `EN / বাংলা` pill toggle and preserved Supabase session check + `repo.acceptInvite(token)` flow.
- `src/screens/39-add-property.tsx`: Overhauled to Cobalt-Ivory multi-property creation card with live `EN / বাংলা` pill toggle, back-to-dashboard link, water split rule selector, and preserved `repo.createProperty` flow.

## 2. What I ran and its real output
- `npm run verify`:
  - `npm run typecheck` (`tsc --noEmit -p tsconfig.json`): passed (0 errors).
  - `npm run test` (`vitest run`): 8 test files passed, 126 passed, 21 skipped (`scripts/ledger-sheet.test.ts` live-sheet tests).
  - `npm run check:untranslated` (`node scripts/check-untranslated.mjs`): `untranslated-Bangla check OK — 198 accepted occurrence(s), baseline unchanged.`
  - `npm run build` (`vite build`): `158 modules transformed`, built `dist/` cleanly in 3.95s.
- Legacy brand style grep across all 12 owned files (`#149A89`, `#0B6A5F`, `#0D7A6D`, `emerald`): 0 matches.
- Commit on `brief/tutul-34-welcome-auth-cobalt`: `c36602d` (`feat(brief-34): add /welcome landing & Cobalt-Ivory auth/onboarding overhaul`), `git status` clean.

## 3. What I could not do, and why
- Live browser screenshot/visual verification on dev port `5174` and live Supabase Auth / OTP round-trips were not executed in this worker pass (no live Supabase env or browser automation run was requested in the worker checks).

## 4. Assumptions I made
- Preserved `scripts/untranslated-baseline.json` untouched as instructed; wrapped all Bangla strings (including `বাংলা` toggle labels and `৳` prefixes) in `t(bn, en)` inside the owned screens so `check:untranslated` passes with baseline unchanged.
- In `src/screens/00-landing.tsx`, the room range slider uses `min={1}` and `max={150}` as specified in the prompt/brief decisions while the numeric room input and `+/-` stepper allow `1..500` rooms (matching `landing.html` validation).
- In `src/screens/07-onboarding.tsx`, added `waterSplitRule`, `waterFixedFee`, and `midMonthRule` controls matching `design-output/screens/onboarding.html` while keeping `repo.createProperty` / `repo.updateProperty` backward-compatible.

## 5. Skill candidate
- None.
