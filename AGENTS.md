# RentFlow

Bangla-first rent & bill admin for a single Bangladesh property — meter-based
utility splitting, tenant & lease management, a loan sub-module, and
income/expense tracking.

## Docs

- `README.md` — run guide, stack, Supabase setup, repo layout.
- `PRODUCTION.md` — deployment, backup, maintenance, and the **locked business
  rules** (§4.1). Authoritative for what must not change.
- `LANGUAGE.md` — the Bangla/English layer: API, glossary, and the per-screen
  migration pattern.
- `docs/` — internal design notes and briefs. Gitignored on purpose: not published.

## Stack

React 19 · TypeScript · Vite 6 · Tailwind CSS v4 (`src/theme/tokens.css`) ·
Supabase (Postgres + Auth + RLS) · Vitest.

## Layout

```
src/
├── app/            router, shells, auth guard, repository provider
├── components/     design-system components (button, sheet, chips…)
├── lib/
│   ├── engine/     pure calc functions + unit tests — the source of money truth
│   ├── repository/ RentFlowRepository interface + memory impl + Supabase impl
│   ├── seed/       §9 canonical demo dataset
│   ├── format.ts   display formatting (Bangla numerals, month names, ৳)
│   └── types.ts    domain types
├── screens/        one component per screen (01…33, design numbering)
└── theme/          tokens.css (@theme port) + print CSS
supabase/schema.sql scripts/  apply-schema, create-owner, seed-demo, smoke-live
```

## Commands

```bash
npm run dev               # vite dev server
npm run build             # vite build
npm run typecheck         # tsc --noEmit
npm test                  # vitest run (engine + i18n + memory repository)
npm run check:untranslated # fail if a Bangla string escaped the t()/pick() wrapper
npm run verify            # typecheck + test + check:untranslated + build  ← run before merging
npm run preview           # serve dist/
```

## Rules

Read `PRODUCTION.md` §4.1 before touching money logic. The locked rules:

- Water split = used units ÷ (occupied rooms **+ 1**) — the owner bears one share.
- Per-room electricity = current − previous; negative is rejected.
- Bill = rent + (elec + water share) × rate + waste fee + adjustments +
  prev due + optional loan installment.
- Overpayment on a room is a credit in that room's next bill (negative
  `prev_due`, unclamped carry) — never a refund, never another room's relief.
- Rent belongs to the room, not the tenant; a rent change applies from the next
  calculation and never rewrites stored papers.
- "Occupied" means occupied **during the billed month** (tenancy intervals),
  never today's room status. Vacant rooms get no waste/water/electricity bill.
- Mid-month move-in rent is day-wise by default (property setting).
- Print-then-collect. Payments are ledger-only. No payment receipts.
- Corrections update the ledger **in place** — never regenerate bills.
- Stored bills are never rewritten when SETTINGS change later. A new rate
  applies from the next calculation; historical unit figures come from the
  stored bill's own `detail` strings, not today's rate.
- Rates are owner-entered. Never re-introduce presets (7.5 / 200).
- Engine math is the source of truth for every displayed number.

## Conventions

- `src/lib/engine` is pure — no IO, no React. Screens and repositories call it;
  they never re-derive money math.
- Money stays ASCII in the data layer. Bangla conversion happens at render time
  in `src/lib/format.ts`.
- One component per screen, numbered by the design. Shared components live in
  `src/components`.
- English is supported alongside Bangla via `src/lib/i18n` — see
  `LANGUAGE.md` for the pattern and the key list.

## Skills (.github/skills)

None yet.
