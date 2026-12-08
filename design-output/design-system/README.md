# RentFlow Design System (`Cobalt-Ivory Treasury Desk`)

## 1. Typography & Font Licensing Note
- **Display Face:** `Bricolage Grotesque` (`600`, `700`, `800`) — Track A marketing headings and Track B page titles (`-0.03em` tracking). *Distributed under SIL Open Font License 1.1 — verify font package license before production bundling.*
- **UI & Ledger Sans:** `IBM Plex Sans` (`400`, `500`, `600`, `700`) — Track A body, Track B operational tables, forms, and `/admin`. *Distributed under SIL Open Font License 1.1.*
- **Bangla Companion:** `Noto Sans Bengali` (`400`, `500`, `600`, `700`) — Activated automatically in `[data-lang="bn"]` / `:lang(bn)` with `line-height: 1.6` so Bengali ascenders, matras, and conjuncts never clip inside buttons, chips, or table rows. *Distributed under SIL Open Font License 1.1.*
- **Tabular Codes & Meter Readings:** `IBM Plex Mono` (`400`, `500`, `600`) with `font-variant-numeric: tabular-nums` for `৳` currency columns, sub-meter deltas, and slip IDs (`RF-202608-01`). *Distributed under SIL Open Font License 1.1.*

## 2. Locked 4-Band Palette Architecture
1. **Cream-Ivory Ground:** `#F8FBE2` subtle hero/highlight canvas wash; `#FAFCEE` calm Track B desk canvas; `#F6F8EC` inset surface; `#FFFFFF` crisp raised ledger cards and printable A4 slips.
2. **Citron-Olive Accent (`#C7CE5B`):** Warm single-line headline underline, active trial/feature badges, and `#F6F8D8` soft surface tints (`#565E0E` dark olive text on `#F6F8D8`; `#162347` deep navy ink directly on `#C7CE5B`).
3. **Cerulean Ocean Blue (`#4B9CC2`):** Secondary accents/borders, `#E9F5FA` soft cerulean info surfaces (`#1A6588` deep cerulean AA text), tinted secondary buttons (`#ECF6FB` bg, `#2A468E` ink, `#8CC3DD` border, `#DFF0F7` hover), and water-split / meter indicators.
4. **Deep Cobalt-Navy (`#2A468E`):** Primary brand action color (`#2A468E` solid fill, `#213875` hover, `#192B5C` active) and deep architectural navy ink/rail (`#162347` primary text, `#18264E` sidebar rail & Track A footer, `#4A5878` muted text).

### Semantic Money Polarity (Non-Negotiable)
- **Due / Warning / Destructive (True Red):** `#C92A2A` text / `#DC2626` borders & indicators on `#FEF2F2` (border `#FCA5A5`). Zero pink cast.
- **Paid / Money In (Emerald):** `#047857` on `#ECFDF5` (border `#A7F3D0`) — **strictly reserved for Paid / Collected money status ONLY**. Zero green brand coat anywhere.
- **Pending / Partial (Warm Citron-Amber):** `#B45309` on `#FEF3C7` (border `#FDE68A`).

## 3. Mandatory CSS Import Order
Every HTML canvas screen and the component gallery imports **only** these two stylesheets in strict order:

```html
<link rel="stylesheet" href="../design-system/tokens.css" />
<link rel="stylesheet" href="../design-system/ui.css" />
```

- `tokens.css` defines Layer 1 (`/* PRIMITIVES */ :root`) and Layer 2 (`/* TOKENS */ :root`) variables only (zero `@media` or component rules).
- `ui.css` defines all layout shells, Option 1's layered multi-pane workspace + overlapping printable A4 slip hero, Track B & `/admin` shared components, dashed ledger breakdowns, `?` disclosures, and state primitives (`empty`, `error`, `skeleton`, `toast`). Zero raw hexes in `ui.css`.
- Screen files contain zero component or chrome `<style>` blocks and zero hardcoded hex values.

## 4. Opening the Component Gallery
Open `design-output/components/index.html` via any local static server so fonts and relative links resolve cleanly:

```sh
npx serve design-output
# then open http://localhost:3000/components/index.html
```

Use the **`EN / বাংলা`** toggle in the header to verify English and Bangla rendering across all components and states.

## 5. Verified Contrast Ratios (WCAG 2.1)
Measured directly from the locked hex values:

| Pair | Foreground | Background | Ratio | Grade |
| --- | --- | --- | --- | --- |
| Primary Navy Ink on Cream-Ivory Hero | `#162347` | `#F8FBE2` | **14.56 : 1** | AAA |
| Primary Navy Ink on Calm Desk Canvas | `#162347` | `#FAFCEE` | **14.81 : 1** | AAA |
| Primary Navy Ink on Raised Card / Slip | `#162347` | `#FFFFFF` | **15.38 : 1** | AAA |
| Muted Navy Ink on Calm Desk Canvas | `#4A5878` | `#FAFCEE` | **6.84 : 1** | AA (AAA Large) |
| Muted Navy Ink on Raised Card | `#4A5878` | `#FFFFFF` | **7.10 : 1** | AAA |
| White on Cobalt-Navy Primary CTA | `#FFFFFF` | `#2A468E` | **8.88 : 1** | AAA |
| White on Cobalt-Navy Hover | `#FFFFFF` | `#213875` | **11.13 : 1** | AAA |
| Cobalt-Navy on Cerulean-Tinted Secondary | `#2A468E` | `#ECF6FB` | **8.09 : 1** | AAA |
| Deep Navy Ink directly on Citron-Olive | `#162347` | `#C7CE5B` | **9.09 : 1** | AAA |
| Dark Olive Ink on Soft Citron Tint | `#565E0E` | `#F6F8D8` | **6.44 : 1** | AA (AAA Large) |
| Deep Cerulean Info on Soft Cerulean Tint | `#1A6588` | `#E9F5FA` | **5.80 : 1** | AA |
| True Red Due Text on Soft Red Tint | `#C92A2A` | `#FEF2F2` | **4.99 : 1** | AA |
| True Red Bright Value on White Card | `#DC2626` | `#FFFFFF` | **4.83 : 1** | AA |
| Emerald Paid ONLY on Soft Emerald Tint | `#047857` | `#ECFDF5` | **5.21 : 1** | AA |
| Warm Amber Pending on Amber Tint | `#B45309` | `#FEF3C7` | **4.51 : 1** | AA |
| Cream-Ivory Text on Cobalt-Navy Rail/Footer | `#F8FBE2` | `#18264E` | **13.95 : 1** | AAA |
| Citron-Olive Accent on Cobalt-Navy Rail | `#C7CE5B` | `#18264E` | **8.70 : 1** | AAA |
