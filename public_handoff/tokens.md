# Tokens

Source of truth: `design-output/design-system/tokens.css` (Layer 1 `--p-*` primitives + Layer 2 semantic tokens; zero `@media` or component CSS inside `tokens.css`).

| Token | Value | Used for |
|---|---|---|
| `--color-bg` | `#FAFCEE` (`--p-neutral-50`) | Calm Cream-Ivory desk canvas for Track B app & `/admin` |
| `--color-bg-hero` | `#F8FBE2` (`--p-neutral-25`) | Subtle Cream-Ivory wash for Track A hero & auth shell |
| `--color-surface` | `#FFFFFF` (`--p-neutral-0`) | Raised cards, ledger tables, drawers, printable A4 slips |
| `--color-surface-inset` | `#F6F8EC` (`--p-neutral-100`) | Inset cards, table headers, vacant room cards, drawer footers |
| `--color-surface-subtle` | `#E4E8D5` (`--p-neutral-200`) | Loading skeleton shimmer mid-stop |
| `--color-surface-header` | `rgba(248, 251, 226, 0.90)` (`--p-alpha-header-glass`) | Sticky Track A marketing header with `backdrop-filter: blur(12px)` |
| `--color-rail-bg` | `#18264E` (`--p-neutral-800`) | Desktop sidebar rail, mobile app bar, `/admin` topbar, Track A footer, toasts |
| `--color-rail-surface` | `#253668` (`--p-neutral-700`) | Property switcher button & dark-surface button/toggle background |
| `--color-text` | `#162347` (`--p-neutral-900`) | Primary architectural navy ink |
| `--color-text-muted` | `#4A5878` (`--p-neutral-600`) | Secondary body copy, subtitles, table headers |
| `--color-text-faint` | `#6E7B96` (`--p-neutral-500`) | Disabled input text & faint metadata |
| `--color-text-on-brand` | `#FFFFFF` (`--p-neutral-0`) | Text on Cobalt-Navy primary CTAs, active rail items, and Cerulean swatches |
| `--color-rail-text` | `#F8FBE2` (`--p-neutral-25`) | Primary text on `#18264E` rail, `/admin` topbar, and footer |
| `--color-rail-muted` | `#B8D4E6` (`--p-neutral-400`) | Muted links and labels inside `#18264E` rail, tabs, and footer |
| `--color-line` | `rgba(22, 35, 71, 0.11)` (`--p-alpha-line`) | 1px card, table, and divider hairlines |
| `--color-line-strong` | `rgba(22, 35, 71, 0.24)` (`--p-alpha-line-strong`) | Input borders, dashed slip cut borders, dashed ledger leaders |
| `--color-grid-line` | `rgba(42, 70, 142, 0.055)` (`--p-alpha-grid`) | Masked dot-veil behind hero workspace (`28px × 28px`) |
| `--color-rail-line` | `rgba(248, 251, 226, 0.13)` (`--p-alpha-rail-line`) | Hairlines inside `#18264E` rail, `/admin` topbar, and footer |
| `--color-rail-hover` | `rgba(248, 251, 226, 0.08)` (`--p-alpha-rail-hover`) | Hover fill for rail navigation items |
| `--color-rail-active` | `#2A468E` (`--p-primary-600`) | Active desktop rail item background (with 3px `--color-accent` inset bar) |
| `--color-scrim` | `rgba(22, 35, 71, 0.48)` (`--p-alpha-scrim`) | Modal / slide-over drawer backdrop |
| `--color-action-primary` | `#2A468E` (`--p-primary-600`) | Primary CTA fill, active filter chip, headline underline, focus outline |
| `--color-action-primary-hover` | `#213875` (`--p-primary-700`) | Primary CTA hover fill |
| `--color-action-primary-pressed` | `#192B5C` (`--p-primary-800`) | Primary CTA active/pressed fill |
| `--color-action-primary-tint` | `#F2F5FC` (`--p-primary-50`) | Table row & list row hover fill; cobalt trust card top wash |
| `--color-action-primary-soft` | `#E3EAF8` (`--p-primary-100`) | Cobalt chip & Owner role badge background |
| `--color-action-primary-ring` | `#C2D1EE` (`--p-primary-200`) | Input focus halo (`3px`) & secondary active fill |
| `--color-action-primary-border` | `#93ACDF` (`--p-primary-300`) | Cobalt chip & Owner role badge border |
| `--color-action-primary-disabled` | `#C8CFE0` (`--p-neutral-300`) | Disabled primary CTA fill |
| `--color-action-secondary-bg` | `#ECF6FB` (`--p-info-150`) | Cerulean-tinted secondary button, billing switch, stepper button, active bottom nav |
| `--color-action-secondary-hover` | `#DFF0F7` (`--p-info-200`) | Secondary button & stepper hover fill |
| `--color-action-secondary-border` | `#8CC3DD` (`--p-info-300`) | Secondary button, filter chip, back button, and stepper border |
| `--color-action-secondary-ink` | `#2A468E` (`--p-primary-600`) | Secondary button, room badge, and stepper ink |
| `--color-focus` | `#2A468E` (`--p-primary-600`) | Keyboard `:focus-visible` color |
| `--focus-ring` | `2px solid var(--color-focus)` | Keyboard `:focus-visible` ring |
| `--focus-offset` | `2px` | Keyboard `:focus-visible` offset |
| `--color-accent` | `#C7CE5B` (`--p-accent-400`) | Citron-Olive headline underline, footer top border, active rail/tab indicator, solid trial pill |
| `--color-accent-ink` | `#162347` (`--p-neutral-900`) | Ink directly on `#C7CE5B` Citron-Olive |
| `--color-accent-bg` | `#F6F8D8` (`--p-accent-100`) | Soft Citron surface (trial alert, caretaker role badge, KPI card) |
| `--color-accent-tint` | `#FAFBE8` (`--p-accent-50`) | Citron trust card top gradient stop |
| `--color-accent-border` | `#D7DD7E` (`--p-accent-300`) | Soft Citron chip, alert, and caretaker badge border |
| `--color-accent-text` | `#565E0E` (`--p-accent-700`) | Readable dark olive text on `#F6F8D8` |
| `--color-info` | `#1A6588` (`--p-info-700`) | Deep Cerulean AA text on `#E9F5FA` (water split, manager role, info chips) |
| `--color-info-accent` | `#4B9CC2` (`--p-info-400`) | Cerulean accent stroke, hover border, water drop icon |
| `--color-info-bg` | `#E9F5FA` (`--p-info-100`) | Info chip, alert, KPI, and manager badge background |
| `--color-info-tint` | `#F3FAFD` (`--p-info-50`) | Selected hero workspace row & cerulean trust card wash |
| `--color-info-border` | `#8CC3DD` (`--p-info-300`) | Info chip, floating water pill, floating slip, and `?` popover border |
| `--color-money-in` | `#047857` (`--p-success-700`) | **Paid / Money In ONLY** text |
| `--color-money-in-accent` | `#059669` (`--p-success-600`) | Collection progress bar fill & step 04 top border |
| `--color-money-in-bg` | `#ECFDF5` (`--p-success-100`) | Paid chip, alert, and KPI card background |
| `--color-money-in-border` | `#A7F3D0` (`--p-success-200`) | Paid chip, alert, and KPI card border |
| `--color-money-out` | `#C92A2A` (`--p-danger-600`) | **Due / Error / Destructive** AA text & danger button label |
| `--color-money-out-bright` | `#DC2626` (`--p-danger-500`) | Danger hover fill & error input border |
| `--color-money-out-bg` | `#FEF2F2` (`--p-danger-100`) | Due KPI, error banner, paper khata panel, danger button background |
| `--color-money-out-tint` | `#FFF8F8` (`--p-danger-50`) | Meter row inline error background |
| `--color-money-out-border` | `#FCA5A5` (`--p-danger-300`) | Due/error surface & danger button border |
| `--color-money-pending` | `#B45309` (`--p-warning-600`) | Pending / Partial / Rate-warning text |
| `--color-money-pending-bg` | `#FEF3C7` (`--p-warning-100`) | Partial / Pending chip & rate-warning banner background |
| `--color-money-pending-border` | `#FDE68A` (`--p-warning-200`) | Partial / Pending chip & banner border |
| `--color-hero-wash-cerulean` | `rgba(75, 156, 194, 0.13)` | Hero & auth shell upper-right atmospheric radial wash |
| `--color-hero-wash-citron` | `rgba(199, 206, 91, 0.16)` | Hero & auth shell lower-left atmospheric radial wash |
| `--space-2xs` .. `--space-section-lg` | `4px, 8px, 12px, 16px, 24px, 28px, 32px, 48px, 64px, 72px, 96px` | Spacing ladder (`8px` base + `28px` gutter) |
| `--rail-width` / `--topbar-height` / `--mobile-bar-height` / `--container-max` | `264px` / `64px` / `56px` / `1280px` | Shell geometry |
| `--font-display` / `--font-sans` / `--font-bn` / `--font-mono` | `Bricolage Grotesque` / `IBM Plex Sans` / `Noto Sans Bengali` / `IBM Plex Mono` | Font stacks |
| `--text-xs` .. `--text-hero` | `0.75rem` .. `clamp(1.875rem, 3.6vw, 3.25rem)` | Fluid & fixed type scale |
| `--radius-chip` / `--radius-control` / `--radius-card` / `--radius-panel` / `--radius-pill` | `4px` / `8px` / `12px` / `16px` / `999px` | Shape ladder |
| `--shadow-sm` / `--shadow-card` / `--shadow-sheet` / `--shadow-slip` / `--shadow-cerulean` | Cobalt-tinted (`rgba(22, 35, 71, …)`) | Zero-black elevation shadows |
| `--ease-standard` / `--motion-hover` / `--motion-enter` | `cubic-bezier(0.2, 0, 0, 1)` / `120ms` / `180ms` | Interaction timing |
| `--icon-size` / `--icon-stroke` | `24px` / `1.75px` | SVG icon grid & stroke |
