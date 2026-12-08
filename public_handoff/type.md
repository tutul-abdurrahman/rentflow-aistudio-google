# Type

| Role | Family | Fallback | Size | Line-height | Tracking | Weight | Measure |
|---|---|---|---|---|---|---|---|
| Display (Hero H1, `.rf-hero-title`) | `'Bricolage Grotesque'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, -apple-system, sans-serif` | `clamp(1.875rem, 3.6vw, 3.25rem)` (`30px–52px`) | `1.08` (`1.24` in `bn`) | `-0.032em` (`-0.01em` in `bn`) | `700` (`600–800` loaded) | `text-wrap: balance` |
| Display (Section & Page H2, `.rf-h2` / `.rf-display`) | `'Bricolage Grotesque'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, -apple-system, sans-serif` | `clamp(1.5rem, 2.2vw, 2rem)` (`24px–32px`) | `1.14` (`1.24` in `bn`) | `-0.025em` (`-0.01em` in `bn`) | `700` | `68ch` max (`text-wrap: balance`) |
| Display (KPI & Price Figure, `.rf-kpi__value` / `.rf-price-figure`) | `'Bricolage Grotesque'` / `'IBM Plex Sans'` (`tabular-nums`) | `system-ui, sans-serif` | `clamp(1.625rem, 2.3vw, 2.25rem)` (`26px–36px`) | `1.15` (`1.05` price readout) | `-0.02em` / `-0.025em` | `700` | Single-line `tabular-nums` |
| Heading H3 (`.rf-h3`) | `'IBM Plex Sans'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, sans-serif` | `1.125rem` (`18px`) | `1.3` | `normal` | `700` | Card width |
| Lead (`.rf-lead`) | `'IBM Plex Sans'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, sans-serif` | `1.125rem` (`18px`) | `1.58` (`1.6` in `bn`) | `normal` | `400` | `52ch` (`text-wrap: pretty`) |
| Body (`.rf-body-copy` & default `body`) | `'IBM Plex Sans'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, -apple-system, sans-serif` | `0.9375rem`–`1rem` (`15px–16px`) | `1.5`–`1.6` (`1.6` in `[data-lang="bn"]`) | `normal` | `400`–`500` | `68ch` (`text-wrap: pretty`) |
| Label / Button / Table / Input (`.rf-label`, `.rf-btn`, `.rf-table`, `.rf-input`) | `'IBM Plex Sans'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, sans-serif` | `0.875rem` (`14px`) | `1.2` (btn) / `1.5` | `normal` | `500`–`600` | Single line / fluid |
| Micro / Chip / Helper / Table Head (`.rf-chip`, `.rf-help`, `.rf-eyebrow`) | `'IBM Plex Sans'` (`[data-lang="bn"]`: `'Noto Sans Bengali'`) | `system-ui, sans-serif` | `0.75rem` (`12px`; `11px` mobile nav / slip code) | `1.3`–`1.5` | `0.015em` (eyebrow) / `0.06em` (footer head) | `600`–`700` | `nowrap` on chips |
| Tabular Codes, Slips & Meter Figures (`.rf-mono`) | `'IBM Plex Mono'` | `ui-monospace, SFMono-Regular, monospace` | Inherits (`11px`–`22px`) | `1.2`–`1.5` | `normal` (`font-variant-numeric: tabular-nums`) | `400`, `500`, `600` (`700` bold figures) | `nowrap` on amounts |

License note: `[OPEN]` until Tutul confirms self-hosting vs Google Fonts CDN for `Bricolage Grotesque`, `IBM Plex Sans`, `Noto Sans Bengali`, and `IBM Plex Mono` (all distributed under SIL Open Font License 1.1; bundle verification required before production release).
