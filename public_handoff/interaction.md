# Interaction

| Thing | Hover | Focus ring | Active | Duration | Easing | Reduced motion |
|---|---|---|---|---|---|---|
| Primary button (`.rf-btn--primary`) | Fill `#213875`, border `#213875` | `2px` / `2px` / `#2A468E` | Fill `#192B5C`, `translateY(1px)` | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Secondary button (`.rf-btn--secondary`) | Fill `#DFF0F7`, border `#4B9CC2` | `2px` / `2px` / `#2A468E` | Fill `#C2D1EE`, `translateY(1px)` | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Danger button (`.rf-btn--danger`) | Fill `#DC2626`, border `#DC2626`, text `#FFFFFF` | `2px` / `2px` / `#2A468E` | `translateY(1px)` | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Input / Select (`.rf-input`, `.rf-select`) | Border `#4B9CC2` | Border `#2A468E` + `0 0 0 3px #C2D1EE` | Border `#2A468E` | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Filter chip (`.rf-filter-chip`) | Fill `#ECF6FB`, border `#4B9CC2`, text `#2A468E` | `2px` / `2px` / `#2A468E` | Active fill `#2A468E`, text `#FFFFFF` | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Rail & Admin tab (`.rf-rail__item`, `.rf-subnav__tab`) | Fill `rgba(248, 251, 226, 0.08)`, text `#F8FBE2` | `2px` / `2px` / `#2A468E` | Active `#2A468E` + `3px` `#C7CE5B` bar (rail) / `2px` `#C7CE5B` bottom border (subnav) | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Inline `?` popover (`.rf-help-disclosure`) | Trigger `#2A468E`, text `#FFFFFF` | `2px` / `2px` / `#2A468E` | Open: `@starting-style` `opacity: 0; translateY(-4px)` → `1; 0` | `180ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Slide-over drawer / Bottom sheet (`.rf-drawer`) | — | Focus trapped inside `[role="dialog"]` | Right slide-over (`>=768px`) / bottom sheet (`<768px`) | `180ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Table & List rows (`.rf-table tr`, `.rf-list-row`) | Row surface `#F2F5FC` | `2px` / `2px` / `#2A468E` on row actions | — | `120ms` | `cubic-bezier(0.2, 0, 0, 1)` | `transition-duration: 0.01ms` |
| Loading spinner & skeleton (`.rf-spinner`, `.rf-skeleton`) | — | — | Continuous `360deg` spin (`700ms linear`) / shimmer (`1.4s ease-in-out`) | `700ms` / `1400ms` | `linear` / `ease-in-out` | `animation-duration: 0.01ms; iteration-count: 1` |

What may animate: `opacity` and `transform` only — except color/border/background transitions (`120ms` via `--ease-standard`) on interactive controls and `--skeleton` background-position shimmer. `html { scroll-behavior: auto; }` is enforced under `@media (prefers-reduced-motion: reduce)`.
