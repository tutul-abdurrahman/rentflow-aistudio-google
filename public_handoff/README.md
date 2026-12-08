# README

| Field | Value |
|---|---|
| Project | RentFlow — Multi-Property Rent, Sub-Meter Utility & Ledger SaaS (Marketing Site `/welcome`, SaaS Property App, and Platform Super Admin `/admin`) |
| Track | hybrid (Track A: Public Marketing & Per-Room Pricing + Track B: Authenticated SaaS App & `/admin` Governance) |
| Primary device | Desktop-first `1280px+` for Marketing, Month-end Printing/Ledgers, and `/admin`; Mobile-first `360px` adaptation for stairwell meter entry & on-spot collection |
| Canvas path | `design-output/` (36 semantic HTML screens under `design-output/screens/*.html` + `design-output/components/index.html`) |
| Tokens path | `design-output/design-system/tokens.css` (plus `design-output/design-system/ui.css`) |
| Real stack owner | Studio dev team (`React 19`, `TypeScript`, `Vite 6`, `Tailwind CSS v4`, `Supabase` Postgres/Auth/RLS, `Vitest`; preserve `src/lib/engine`, `src/theme/print.css`, and `src/theme/print-summary.css`) |
| How to open | Run `npx serve design-output` from repository root and open `/components/index.html` or `/screens/landing.html` (use the `EN / বাংলা` header toggle to verify bilingual layout) |
