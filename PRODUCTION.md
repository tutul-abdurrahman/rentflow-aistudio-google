# RentFlow — Production Guide

Deployment, backup, maintenance, and what the AI Studio production pass should
do (stage by stage). The run guide lives in `README.md`.

## 1. Deploying

The app is a static Vite build + Supabase backend (Postgres, Auth, RLS).
Any static host works; Cloudflare Pages/Workers assets is the default choice.

1. `npm run build` — outputs `dist/`.
2. Host `dist/` and set the build-time env vars:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. In Supabase → Authentication → URL Configuration, add the production URL
   to Site URL / Redirect URLs (OTP email links point there).
4. First deploy after schema setup:

   ```bash
   node --env-file=.env scripts/apply-schema.mjs     # idempotent
   node --env-file=.env scripts/create-owner.mjs     # owner account
   npx tsx --env-file=.env scripts/seed-demo.mts     # §9 demo data (idempotent)
   node --env-file=.env scripts/verify-fks.mjs       # tenant FKs are RESTRICT
   ```

Persistence is live: the app talks to Supabase through the anon-key client in
`src/lib/supabase.ts` wrapped by `src/lib/repository/supabase.ts`. RLS scopes
every row to `owner_id = auth.uid()`, so the signed-in owner sees only their
data. The in-memory repository remains the fallback when env is absent.

`scripts/seed-demo.mts` re-seeds only when the owner has no property (it never
duplicates a live dataset). `scripts/verify-fks.mjs` confirms the tenant FKs on
bills / ledger_entries / loans are `ON DELETE RESTRICT`, so tenant deletion can
never orphan financial history.

The `service_role` key is needed only by those scripts (server-side). It must
never reach the browser bundle.

`.env.production` (committed) bakes the two PUBLIC values
(`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`) into every production build,
so AI Studio / CI deploys connect even without a secrets store. The anon key
is public by design — RLS (`owner_id = auth.uid()`) locks each row to the
signed-in owner, so it cannot read any other owner's data. Owner credentials
and the `service_role` key stay out of every committed file.

After the first deploy, add the production URL to Supabase → Authentication →
URL Configuration (Site URL + Redirect URLs), so signup/password-reset OTP
email links point to the live app instead of localhost.

### Email templates — a 6-digit OTP needs `{{ .Token }}`

Screen 32 (Profile) asks for a 6-digit code and checks it with
`verifyOtp({ email, token, type: 'email' })` (`src/screens/32-profile.tsx:230`).
It asks Supabase for that mail with
`signInWithOtp({ email, options: { shouldCreateUser: false } })`
(`src/screens/32-profile.tsx:204`), which posts to `/auth/v1/otp` with no
email type — so Supabase sends the magic-link email (the template the
dashboard lists as "Magic link or OTP"). That template's default body
carries `{{ .ConfirmationURL }}`, a LINK, not `{{ .Token }}`, the 6-digit
code. Until the template is changed, the mail arrives with a link only, the
six boxes never fill, and the step looks broken.

Fix it in the dashboard: **Authentication → Email Templates → "Magic link or
OTP"** → put `{{ .Token }}` in the body next to `{{ .ConfirmationURL }}`.
Keep the link: with both in the mail, the owner can use either one.

- The signup code (`src/screens/05-signup.tsx:263`) and the reset code
  (`src/screens/06-forgot-password.tsx:306`) come from the *Confirm sign up*
  and *Reset password* templates. The owner account is created with
  `email_confirm: true` (`scripts/create-owner.mjs:41`), so the owner never
  needs the signup code.
- **A missing template is not a dead end.** Screen 06 is built around the
  link: it reads the recovery token out of the URL and jumps straight to the
  new-password step, with no OTP box involved
  (`src/screens/06-forgot-password.tsx:195-233`). The magic link also signs
  the owner in — the client is created with `detectSessionInUrl: true`
  (`src/lib/supabase.ts:57`) — but screen 32's six-box step only moves on a
  successful `verifyOtp`, so the link does not fill it.
- **Rate limit:** the built-in mailer allows **2 emails per hour** for the
  whole project, and one address cannot ask for a new code again within 60
  seconds. That is why a second "Send OTP" fails. Custom SMTP (e.g. Resend)
  raises the limit — Authentication → Emails.

## 2. Data & backups

- Supabase free tier has no point-in-time recovery. Monthly (or after any
  heavy month-end), export the data: Supabase dashboard → Table Editor, or a
  `pg_dump` of the public schema.
- The important business data is `bills`, `ledger_entries`, `tenants`,
  `meter_readings`, `loans`, `finance_entries`, `adjustments`.
- All tables carry `owner_id` + RLS (`owner_id = auth.uid()`); no
  cross-owner access is possible.

## 3. Maintenance

- **Free tier pauses after ~1 week of inactivity.** Any login or dashboard
  visit counts as activity. A weekly login (or the owner's normal monthly
  usage) keeps the project awake. If it pauses: Supabase dashboard → Restore.
- **OTP emails**: the built-in mailer allows **2 emails/hour** for the whole
  project, and one address can ask for a new code only every 60 seconds.
  Fine for a single owner. To raise the limit, configure custom SMTP
  (e.g. Resend) in Authentication → Emails.
- **The 6-digit code needs a template**: Supabase's default email templates
  send a link, not a code. See "Email templates" in §1 before you test the
  password change.
- **Monthly routine** (the app enforces print-then-collect):
  1. ০৩ মিটার এন্ট্রি → ১৭ প্রিভিউ → ০৪ প্রিন্ট (collect later)
  2. During the month: ১৯ আদায় → ২০ লেজারে রেকর্ড
  3. Corrections: ১৮ সমন্বয় (in place — never regenerate bills)
  4. Next month's leftover due flows from the ledger automatically.

## 4. What the AI Studio pass should do (stages)

Tutul will point Google AI Studio at this repo for the production pass.
Recommended stage order — each stage is reviewable separately:

**Snapshot for the pass:** the LIVE database is intentionally empty (Tutul
wipes demo data before going live — `scripts/reset-property.mjs`). Do not
re-seed demo data as if it were real; `scripts/seed-demo.mts` exists only for
local testing. A fresh owner sees the onboarding flow (ভাষা → বাড়ির তথ্য →
রুম ও রেট) and rates/waste fee are NEVER preset — the owner enters them.

1. **Read the rules first**: `src/lib/engine/index.ts` doc comments +
   `src/lib/repository/types.ts` cycle semantics. Locked business rules:
   - Water split = used units ÷ (occupied rooms + 1) — owner bears one share.
   - Per-room electricity = current − previous, negative rejected.
   - Bill = rent + (elec + water share) × rate + waste fee + adjustments +
     prev due + optional loan installment.
   - Advance / overpayment becomes a CREDIT on that room's next bill: the
     carry is `billed − paid − transferred` per room and is NOT clamped, so a
     negative `prev_due` reduces the next bill's total. A credit on one room
     never cancels another room's due (`বাকি` clamps per bill at 0). There is
     no refund flow.
   - Rent belongs to the ROOM, not the tenant: a new tenant is billed the
     room's rent at bill time, so a rent change takes effect from the next
     calculation and never rewrites stored papers.
   - Mid-month move-in rent: day-wise by default (property setting).
   - Vacant rooms get no waste/water/electricity bill.
   - Print-then-collect; payments are ledger-only; no payment receipts;
     corrections update the ledger in place — never regenerate.
   - Stored bills are never rewritten when SETTINGS change later (a new rate
     applies from the next calculation); unit figures on screens derive from
     the stored bill's own engine `detail` strings, not today's rate.
   - Rates are owner-entered — never re-introduce presets (7.5/200).
   - Engine math is the source of truth for every displayed number; labels
     state their basis (e.g. 'বকেয়া' clamp-sum vs 'নিট বাকি' net).
2. **Engine hardening**: edge cases, decimal safety, property-test the pure
   functions. Do NOT change locked rules.
3. **Security review**: RLS policies in `supabase/schema.sql`, auth flows in
   `src/screens/01/05/06/32`, env handling. The anon key is public by design.
4. **UX polish**: loading/empty/error states, focus order, print output.
   Keep the "Paper & Ink" tokens (`src/theme/tokens.css`) — one palette, one
   typeface (Noto Sans Bengali), Bengali numerals via `src/lib/format.ts`,
   and the polished conversational copy (প্রিন্ট করুন, সেভ করুন — not ছাপুন,
   সংরক্ষণ).
5. **Improvement candidates — status as of 2026-10-24:**
   - **Screen 18 prices a unit adjustment at the CURRENT property rate.**
     Still true: `18-manual-adjustment.tsx:170` reads
     `const rate = property?.electricityRate ?? 0` and line 178 multiplies
     the unit count by it, so a correction on an old month is priced at
     today's rate. Pricing at the bill's own rate is being fixed in a
     parallel branch — verify in the current branch before you touch this.
   - **Screens 22 and 26 offer months that have no data.** Both build the
     picker from the calendar — `22-monthly-summary-ledger.tsx:128` and
     `26-income-expense-list.tsx:215` (`Array.from({ length: 12 }, …)`) —
     instead of `repo.listDataMonths()`. Screen 03 already filters its
     picker with it (`03-meter-entry.tsx:119` → `monthPickerOptions` in
     `src/lib/screen-month.ts`), and screen 02 offers only cash months whose
     previous month has papers (`02-dashboard.tsx:463`). The 22/26 fix is
     being made in a parallel branch — verify in the current branch.
6. **Deploy polish**: PWA shell, offline meter-entry draft, CSV export.

After the pass: the returned changes must keep `npm run verify` exit 0 (it
runs the type check, the tests, the untranslated-string gate and the build),
and must not break any locked rule above — run it by Tutul, who merges through
his manager session.

## 5. Known resolved debts

- Canvas demo numbers (৳২,২০০ utility, ৳৫৭,৯৯৮ cycle total, ৳৫২,৮০০ dashboard
  snapshot) were superseded at build start: the engine recomputes everything
  and the dashboard derives from the ledger. Demo seed numbers follow the
  locked water rule ÷(occupied + 1).
- Login is email + password (Tutul confirmed email-only); OTP flows cover
  signup, forgot-password, and password change.
