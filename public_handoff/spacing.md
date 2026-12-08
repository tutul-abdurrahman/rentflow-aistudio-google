# Spacing

Base unit: `8px` (`4px, 8px, 12px, 16px, 20px, 24px, 32px, 48px, 64px, 72px, 96px`). Planned break: `28px` (`--space-gutter` desktop grid/card gutter) and `264px` (`--rail-width` persistent desktop sidebar rail).

| Recipe | Value |
|---|---|
| Card padding (`.rf-card` / `.rf-card--roomy` at `>=768px`) | `24px` (`--space-lg`) standard; `28px` (`--space-gutter`) roomy & auth cards |
| Section top / bottom — Track A Hero (`.rf-section--hero`) | `24px / 48px` mobile (`<1024px`); `48px / 72px` desktop (`>=1024px`) |
| Section top / bottom — Track A Standard (`.rf-section`) | `48px / 48px` mobile; `72px / 72px` desktop (`>=1024px`) |
| Section top / bottom — Track A Tight (`.rf-section--tight`) | `32px / 32px` (`--space-xl`) |
| Section top / bottom — Track A Pricing Turn (`.rf-section--turn`) | `48px / 48px` mobile; `96px / 96px` desktop (`--space-section-lg`) |
| Section top / bottom — Track B Workspace (`.rf-app-main`) | `16px` (`--space-md`, `84px` bottom clearance for mobile nav); `28px` (`--space-gutter`) at `>=1024px` |
| Form stack gap (`.rf-stack-md` / `.rf-field`) | `16px` between form fields; `6px` between label, input, and helper/error |
| Button height (`.rf-btn` / `.rf-btn--sm`) | `44px` standard; `36px` compact (`min-height`) |
| Input height (`.rf-input` / `.rf-select` / `.rf-stepper__input`) | `44px` (`min-height`) |
