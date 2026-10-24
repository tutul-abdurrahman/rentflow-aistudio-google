# RentFlow

Bangla-first rent & bill admin for a single Bangladesh property — meter-based
utility splitting, tenant & lease management, a loan sub-module, and
income/expense tracking. Built from the approved "Paper & Ink" design system.

The app is **bilingual**: Bangla is the default and English is a full alternate
— screens, the printed bill and the receipt all follow the selected language.
The language is picked on the first onboarding step or from **Profile →
Language**, and it is remembered in `localStorage` under `rentflow.lang`
(`bn` | `en`); Bangla is used when nothing is stored. See `LANGUAGE.md` for
the glossary, the `t()` pattern and the shared labels.

## Docs

- `README.md` — this file: how to run it.
- `PRODUCTION.md` — deployment, backup, maintenance and the locked business
  rules (§4.1). Read it before you touch production.
- `LANGUAGE.md` — the Bangla/English layer: API, glossary, per-screen pattern.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4 (design tokens mapped into `@theme` — `src/theme/tokens.css`)
- Supabase (Postgres + Auth with real email OTP)
- Vitest for the engine, language layer and repository unit tests

## Run

```bash
npm install
copy .env.example .env   # then fill in your Supabase values
npm run dev
```

`.env` needs:

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — anon/publishable key (safe for the browser)

Never put the `service_role` key in a `VITE_*` variable — it is server-side
only (`.env` is gitignored).

## Test & build

```bash
npm run typecheck      # tsc --noEmit
npm test               # calc engine + i18n + repository unit tests
npm run check:untranslated  # fail if a Bangla string escaped the t()/pick() wrapper
npm run verify         # typecheck + test + check:untranslated + build ← run before merging
npm run build          # production build (dist/)
npm run preview        # serve the production build locally
```

## Supabase setup

One-time, from the repo:

```bash
node --env-file=.env scripts/apply-schema.mjs        # tables + RLS (idempotent)
node --env-file=.env scripts/create-owner.mjs        # owner account + profile
npx tsx --env-file=.env scripts/seed-demo.mts        # §9 demo data (idempotent)
```

- Schema + policies: `supabase/schema.sql` (RLS: every table is locked to the
  signed-in owner via `owner_id = auth.uid()`).
- Auth: email + password login; email OTP for signup, forgot-password, and
  password change (real emails via Supabase Auth's built-in SMTP).
- The 6-digit OTP needs an email template that carries the code
  (`{{ .Token }}`) — Supabase's default templates send a link, not a code.
  See "Email templates" in `PRODUCTION.md` §1 before you test the password
  change.
- `scripts/seed-demo.mts` writes the canonical §9 dataset (property, rooms
  ১০২–১০৭, tenants incl. the archived শামীম, the July opening cycle + August
  papers, meters, loan, expenses). It uses the `service_role` key server-side
  and skips when the owner already has a property — it never duplicates data.
- `scripts/backfill-archived-room.mjs` recovers the room of a tenant archived
  before the final-month billing fix, so their last month is billed. It is a
  dry run unless `--apply` is passed, and it is idempotent:

```bash
node --env-file=.env scripts/backfill-archived-room.mjs          # dry run
node --env-file=.env scripts/backfill-archived-room.mjs --apply  # writes
```

Read-only live check (signs in with the anon key and asserts the August
figures through the repository):

```bash
npx tsx --env-file=.env scripts/smoke-live.mts
```

## Demo data

Persistence is live: with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` set and
the owner signed in, the app reads and writes Supabase through the anon-key
client (`src/lib/repository/supabase.ts`), with RLS scoping every row to the
owner. Without env it falls back to the in-memory repository seeded with the
canonical demo dataset (মিরপুর-১০ property, rooms ১০২–১০৭, আগস্ট ২০২৬ cycle) —
`src/lib/seed/demo.ts`. All displayed numbers are computed by the engine
(`src/lib/engine`), never hardcoded.

## Print screens

বিল প্রিন্ট (04), রিপ্রিন্ট (21), and the monthly ledger (22) use real
`@media print` rules. Preview them in a real browser (Ctrl+P, Margins: None)
— browser design tools cannot reliably emulate print.

## Repository layout

```
src/
├── app/            # router, shells, auth guard
├── components/     # design-system components (button, sheet, chips…)
├── lib/
│   ├── engine/     # pure calc functions + unit tests (source of truth)
│   ├── i18n/       # the language layer (provider, formatter, shared labels)
│   ├── repository/ # RentFlowRepository interface + memory + Supabase impl
│   ├── seed/       # §9 canonical demo dataset
│   └── supabase.ts # Supabase client
├── screens/        # one component per screen (01…33, design numbering)
└── theme/          # tokens.css (@theme port) + print CSS
supabase/           # schema.sql
scripts/            # apply-schema.mjs, backfill-archived-room.mjs,
                    # check-untranslated.mjs, create-owner.mjs, seed-demo.mts,
                    # smoke-live.mts, verify-fks.mjs
LANGUAGE.md          # the Bangla + English guide (glossary, t() pattern)
```
