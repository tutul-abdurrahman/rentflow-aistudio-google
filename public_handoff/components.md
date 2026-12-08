# Components

```text
Name: Button (.rf-btn: --primary, --secondary, --danger, --ghost, --on-dark; --sm compact)
Anatomy: height 44px standard / 36px compact; padding 0 18px standard / 0 12px compact; label 14px (12px compact) weight 600; icon 18px (.rf-icon--sm); radius 8px (--radius-control)
States: default, hover (--action-primary-hover / --action-secondary-hover / --money-out-bright), focus (2px solid #2A468E, offset 2px), active (translateY(1px) + --action-primary-pressed), disabled (opacity 0.58, --action-primary-disabled), loading (.rf-btn--loading with 15px .rf-spinner + label)
Do not: Use green/emerald fills on buttons; wrap button labels onto 2 lines; omit --sm only on desktop/compact toolbars where 44px tap targets are still met on mobile primary CTAs.
```

```text
Name: Language Toggle (.rf-lang-toggle, .rf-lang-toggle--dark)
Anatomy: height 36px outer pill (2px padding); inner buttons min-height 30px, padding 0 10px; label 12px weight 600; radius 999px (--radius-pill)
States: default (muted ink), hover, focus (--focus-ring), active/selected (.rf-lang-btn--active: #FFFFFF surface + #2A468E ink on light; #C7CE5B Citron-Olive + #162347 ink on dark)
Do not: Hide EN/বাংলা switch on mobile; let Bangla text clip by omitting [data-lang="bn"] line-height 1.6.
```

```text
Name: Text & Numeric Input (.rf-input, .rf-input--mono)
Anatomy: min-height 44px; padding 10px 12px; label 14px weight 600 (6px gap); helper/error 12px; radius 8px (--radius-control); 1px solid --color-line-strong
States: default, hover (border --color-info-accent), focus (border #2A468E + 3px --color-action-primary-ring halo), active, disabled (#F6F8EC bg, --color-text-faint), read-only (#F6F8EC bg, --color-text-muted), error (.rf-input--error: #DC2626 border, #FEF2F2 bg + .rf-field-error)
Do not: Allow meter current < previous without showing inline .rf-field-error; use sans numerals for money/meters (always .rf-input--mono with tabular-nums).
```

```text
Name: Centered-Chevron Select (.rf-select-wrap + .rf-select)
Anatomy: min-height 44px; padding 10px 38px 10px 12px; 8px × 8px CSS border-chevron centered at right 14px; label 14px; radius 8px
States: default, hover (border --color-info-accent), focus (border #2A468E + 3px ring), disabled (#F6F8EC), error (.rf-select--error)
Do not: Leave native browser chevron unstyled or let long option text overlap the right chevron.
```

```text
Name: Search & Filter Toolbar (.rf-toolbar, .rf-filter-chip)
Anatomy: outer card padding 16px, radius 12px, 1px hairline border; filter chips min-height 36px, padding 0 12px, label 12px weight 600, radius 999px
States: default (#FFFFFF bg, #8CC3DD border), hover (#ECF6FB bg, #4B9CC2 border), focus (--focus-ring), active/selected (.rf-filter-chip--active: #2A468E fill, #FFFFFF ink), disabled, empty ("Clear filters" recovery)
Do not: Drop filter/search toolbars off mobile screens; sort rooms alphabetically instead of natural order (01..15).
```

```text
Name: Room Stepper & Range Slider (.rf-stepper, .rf-range)
Anatomy: height 44px; 44px × 44px −/+ buttons (#ECF6FB bg, #2A468E ink, 18px bold); 72px wide center input (.rf-font-mono 18px bold); radius 8px; range slider height 24px with accent-color #2A468E
States: default, hover (--action-secondary-hover), focus (--focus-ring), active, disabled (opacity 0.45), error (inline .rf-field-error below slider)
Do not: Allow room count < 1 or > 500 without validation feedback; separate live BDT price output from stepper state.
```

```text
Name: Dashed-Line Ledger Breakdown (.rf-dashed-list, .rf-dashed-row, .rf-dashed-leader, .rf-dashed-total)
Anatomy: 9px vertical row gap; 14px label + 1px dashed --color-line-strong flex leader + nowrap tabular mono value; total row separated by 1.5px solid #162347 top rule with 22px bold mono value
States: default, read-only, error/due value (.rf-money-out), paid/credit value (.rf-money-in)
Do not: Wrap amounts across lines or omit leader lines between label and ৳ total.
```

```text
Name: Inline ? Micro-Disclosure (.rf-help-disclosure, <details>)
Anatomy: 20px × 20px circular trigger (#E9F5FA bg, #8CC3DD border, #1A6588 ink, 11px bold "?"); popover width min(290px, calc(100vw - 64px)), padding 10px 12px, radius 8px, --shadow-sheet
States: default, hover (solid #2A468E fill, #FFFFFF ink), focus (--focus-ring), active/expanded ([open] + @starting-style fade/slide)
Do not: Hide critical billing rules (owner +1 water share, day-wise pro-rata, bKash activation) inside distant modals when a 2-sentence ? disclosure explains them inline.
```

```text
Name: KPI Summary Card (.rf-kpi-strip, .rf-kpi)
Anatomy: padding 16px 24px; radius 12px; 1px hairline border; label 12px weight 600; value clamp(26px, 2.3vw, 36px) weight 700 tabular-nums; meta 12px; variants: neutral, --paid (Emerald), --due (True Red), --info (Cerulean), --citron (Citron-Olive)
States: default, loading (.rf-skeleton bars), error ("—"), empty (৳0)
Do not: Color neutral totals ("Total Billed") green; reserve --paid Emerald strictly for collected money.
```

```text
Name: Status & Money Polarity Chip (.rf-chip: --paid, --due, --pending, --info, --citron, --citron-solid, --cobalt, --pill)
Anatomy: padding 3px 8px (10px horizontal for --pill); font 12px weight 600 line-height 1.3; radius 4px (--radius-chip) or 999px (--pill only)
States: default, read-only (static semantic indicator)
Do not: Use --paid Emerald for anything except Paid/Collected/Active positive money/approval confirmation; never use pink-red for Due.
```

```text
Name: Inline Property + Role Badge Stack (.rf-role-stack, .rf-role-badge: default Owner, --manager, --caretaker)
Anatomy: flex-wrap 6px gap; badge padding 3px 8px; font 12px; radius 4px; Owner (#E3EAF8 / #2A468E), Manager (#E9F5FA / #1A6588), Caretaker (#F6F8D8 / #565E0E); paired with Platform Admin .rf-chip--cobalt
States: default, read-only, inactive suffix "(Disabled)"
Do not: Hide a user's linked properties or roles behind a row click in /admin Users; render badges inline in both desktop table and 360px cards.
```

```text
Name: Room Card (.rf-room-grid, .rf-room-card, .rf-room-card--vacant, .rf-room-num)
Anatomy: padding 16px; radius 12px; room badge 34px+ × 26px mono (#ECF6FB bg, #8CC3DD border, #2A468E ink, radius 4px); vacant variant uses #F6F8EC bg and 1px dashed border
States: default, hover (border --color-info-accent), vacant (dashed inset)
Do not: Sort rooms out of natural numeric order (01, 02.. 15).
```

```text
Name: Meter Entry Row (.rf-meter-list, .rf-meter-row, .rf-meter-row--error)
Anatomy: padding 16px; radius 12px; 1-col mobile / 4-col grid >=768px (1.4fr info, 0.9fr input, 1fr delta chip, auto action); 44px mono numeric input
States: default, focus, error (.rf-meter-row--error: #FCA5A5 border, #FFF8F8 bg when current < previous), read-only (vacant room locked at ৳0), loading
Do not: Allow submission while any occupied room has current < previous without meter-reset confirmation.
```

```text
Name: Data Table (.rf-table-wrap, .rf-table, .rf-table--sticky-first)
Anatomy: container radius 12px, overflow-x auto; th padding 12px 16px (#F6F8EC bg, 12px weight 600); td padding 14px 16px (14px); right-aligned mono .rf-col-num
States: default, hover (row fill #F2F5FC), loading (skeleton rows), empty (.rf-empty block outside table)
Do not: Keep sticky-first-column active inside print-summary.css (@media print sets position: static).
```

```text
Name: Slide-Over Drawer & Mobile Bottom Sheet (.rf-drawer-backdrop--overlay, .rf-drawer)
Anatomy: desktop >=768px right slide-over width min(500px, 100%) (max-width 520px), height 100dvh, left radius 12px; mobile <768px bottom sheet max-height 92dvh, top radius 12px; header/footer padding 16px 24px; body padding 24px
States: closed (hidden), open (scrim rgba(22,35,71,0.48)), focus (trapped inside dialog, Escape/✕ closes), loading (submit lock), error (inline .rf-field-error / .rf-alert--due)
Do not: Nest a 4th-level page route when a slide-over drawer (Edit User, Record Payment, Edit Governance, Approve/Reject) handles the action cleanly.
```

```text
Name: Track B Desktop App Rail & Mobile Shell (.rf-app-shell, .rf-rail, .rf-mobile-bar, .rf-bottom-nav)
Anatomy: desktop >=1024px left rail width 264px, min-height 100dvh (never 100vh), #18264E bg, active item #2A468E + 3px #C7CE5B inset bar; mobile <1024px sticky 56px top bar (#18264E) + fixed 5-slot BottomNav (min-height 48px/item, 11px label)
States: default, hover (--color-rail-hover), focus (--focus-ring), active (--color-rail-active / --color-action-secondary-bg on mobile)
Do not: Exceed 5 items in .rf-bottom-nav on mobile; show Finance link to Caretaker role; use 100vh instead of 100dvh.
```

```text
Name: Super Admin Topbar & Subnav (.rf-admin-topbar, .rf-subnav, .rf-subnav__tab)
Anatomy: #18264E header min-height 64px; horizontal scrollable 4-tab subnav (min-height 42px, padding 8px 14px, 14px weight 500) with 2px #C7CE5B active underline
States: default, hover (#F8FBE2 text), focus (--focus-ring), active (.rf-subnav__tab--active)
Do not: Mix tenant operational sidebar navigation into /admin; always provide Back to App + EN/বাংলা + Log out.
```

```text
Name: Empty, Error, Skeleton & Toast States (.rf-empty, .rf-error, .rf-skeleton, .rf-toast, .rf-alert)
Anatomy: .rf-empty padding 32px, 1px dashed #4B9CC2 border, #FFFFFF bg, radius 12px; .rf-error padding 32px, 1px solid #FCA5A5, #FEF2F2 bg, radius 12px; .rf-skeleton height 14px, radius 4px, shimmer 1.4s; .rf-toast padding 12px 16px, #18264E bg, #F8FBE2 text, radius 8px
States: empty (actionable CTA), error (retry/consequence copy), loading (shimmer), status/toast (role="status")
Do not: Leave blank white space on empty search/queues or write vague error messages without recovery actions.
```
