# Flows

## Flow 1: Track A Marketing (`/welcome` + `#pricing`) & Onboarding / Multi-Property Access

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `landing.html` | Evaluate RentFlow value (sub-meter proof, `+1` water split, 6-up A4 slip) & calculate per-room price | Interactive room stepper/slider (`1–500` rooms) & Monthly/Annual toggle update `৳0` (`1–3` rooms), `৳199` floor (`4–5` rooms), or `rooms × ৳35/mo` (`6+` rooms) and `% of avg rent` live | error (invalid room count) / offline (static calc works) / success (`Start 14-day free trial` CTA) |
| 2 | `signup.html` | Create landlord account (name, email/phone, password, OTP verify) | Validates inputs, creates auth account, sends verification OTP, routes to building setup | loading / error (duplicate email or bad OTP) / success |
| 3 | `login.html` | Sign in via email & password | Authenticates session; routes to active property `dashboard.html`, `pending-approval.html`, or `admin-dashboard.html` | loading / error (credential mismatch banner) / success |
| 4 | `forgot-password.html` | Recover forgotten account password | Sends reset link/OTP to email and confirms new password update | loading / error (unrecognized email) / success |
| 5 | `onboarding.html` | Set up first building, total rooms, electricity rate, waste fee, water rule, and mid-month rule | Creates building in `pending` state with owner-entered utility rules (no forced presets) | loading / error (missing/negative rates) / success |
| 6 | `onboarding-success.html` | Confirm building submission and review trial/bKash instructions | Displays building summary, 14-day trial window, and bKash/Nagad activation reference | success |
| 7 | `pending-approval.html` | Check approval/subscription status (`pending`, `rejected`, or `expired`) | Shows status chip, reviewer rejection reason or renewal due (`bKash/Nagad` ref), and manual refresh check | loading / error / denied (`rejected`/`expired` gate) / success |
| 8 | `accept-invite.html` | Manager or Caretaker opens team invite link (`/invite/:token`) | Validates invite token, displays building + assigned role (`manager`/`caretaker`), attaches membership on accept | loading / error (expired/revoked token) / denied / success |
| 9 | `add-property.html` | Existing owner registers an additional building | Creates 2nd+ building under owner account, adds to property switcher, routes to approval/workspace | loading / error / success |

## Flow 2: Monthly Billing Cycle & A4 6-Up Printing

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `dashboard.html` | Glance monthly `Total Billed`, `Collected`, `Total Due`, `Occupancy`, progress bar, and priority due rooms | Renders month selector, KPI strip, 4-step cycle strip, and naturally sorted priority due list with quick `Collect` drawer | empty (0 rooms) / loading / error (retry banner) / offline / denied (`Finance` hidden for Caretaker) / success |
| 2 | `meter-entry.html` | Walk rooms on phone/desktop entering electricity readings and building main water meter | Validates `current >= previous` inline (unless meter reset is ticked), computes `used ÷ (occupied + 1 owner)` live, locks vacant rooms at `৳0` | empty (no occupied rooms) / loading / error (lower reading blocked inline + global alert) / offline (draft preserved) / success |
| 3 | `bill-preview.html` | Verify engine-calculated bills and dashed utility math before printing | Lists all occupied rooms sorted naturally (`01..15`), shows dashed math + `?` water disclosure, supports `Unlock month` with consequence confirmation | empty / loading / error / denied (read-only if locked/caretaker) / success |
| 4 | `manual-adjustment.html` | Add one-off credit, extra units, damage/repair charge, or opening due in place | Appends adjustment line to active bill/ledger **without regenerating stored bills** | loading / error (invalid amount) / success |
| 5 | `receipt-grid-print.html` | Print A4 Portrait 2×3 6-up monthly rent slips | Renders `src/theme/print.css` exact 2×3 sheets (`210mm × 297mm`, `margin: 0`, dashed cut lines, `RF-202608-01`..`14`), excludes vacant rooms | empty (no bills to print) / success (`window.print()`) |

## Flow 3: Collection, In-Place Correction & Month-End Ledger

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `collection-due-list.html` | Filter rooms (`All`, `Due`, `Partial`, `Paid`), search, send WhatsApp reminder, record cash/bKash/Nagad payment, or void mistaken entry | Opens `Record Payment` slide-over drawer (handles partial, full, or advance overpayment carry as negative `prev_due`), or `Payments & Void` drawer requiring void reason | empty (all rooms paid / 0 search hits) / loading / error (missing void reason) / success |
| 2 | `payment-success.html` | Confirm ledger payment saved | Displays recorded amount, payment method, updated room balance or next-month advance credit carry, and return/reprint links (no payment receipt issued) | success |
| 3 | `single-receipt.html` | Reprint one tenant's monthly bill slip | Renders single printable A4 slip (`src/theme/print.css`) with dashed breakdown and collector signature line | empty / success (`window.print()`) |
| 4 | `monthly-summary-ledger.html` | Audit full monthly building ledger, filter by room, export CSV, or print A4 landscape | Displays sticky-first-column room ledger table + totals and prints via `src/theme/print-summary.css` (`A4 landscape`, `10mm` margin, `~20` rows/page) | empty / loading / error / success |

## Flow 4: Tenant Lifecycle (Sorted Naturally by Room Number)

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `tenant-list.html` | Browse active tenants and vacant rooms in strict natural room order (`01..15`) | Search by room number or tenant name (supports EN & Bangla digits), filter (`All`, `Occupied`, `Vacant`), link to vacated archive | empty (0 search matches / 0 rooms) / loading / error / success |
| 2 | `add-tenant.html` | Move a new tenant into a vacant room | Validates vacant room selection, phone, NID, deposit, and move-in date; previews `day_wise` pro-rata first-month rent | loading / error (room already occupied / invalid date) / success |
| 3 | `tenant-profile.html` | Inspect tenant standing, deposit, NID, emergency contact, and room ledger | Shows room card, balance chip, contact details, and lifecycle action bar (`Edit`, `Shift Room`, `Move Out`, `History`, `Reprint Slip`) | loading / error / denied (caretaker edit bounds) / success |
| 4 | `edit-tenant.html` | Update tenant phone, NID, emergency contact, or deposit notes | Saves metadata changes in place without altering room rent or stored bills | loading / error / success |
| 5 | `shift-room.html` | Move an active tenant from current room to another vacant room | Closes current room tenancy interval and opens target room interval cleanly | empty (no vacant rooms available) / loading / error / success |
| 6 | `move-out.html` | Settle deposit against open due/credit and archive tenant | Calculates net refund/balance across 3 resolution modes (`Deduct due`, `Settled in cash`, `Hold/carry`), warns of permanent consequences, frees room | loading / error (missing move-out date) / success |
| 7 | `vacated-archive.html` | Search 2-year read-only vacated tenant archive | Displays closed tenancies, move-out dates, deposit resolutions, and links to individual timelines | empty (0 archived tenants) / loading / error / success |
| 8 | `tenant-history.html` | Audit chronological timeline for one tenant | Lists `HistoryEvent` rows (move-in, bills, payments, room shifts, move-out) newest/chronological with amounts | empty / loading / error / success |

## Flow 5: Property Finance, Rooms, Team & Settings

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `income-expense-list.html` | Track non-rent building income and expenses (`Owner` / `Manager` only) | Displays summary KPIs, category filter chips, and searchable entry list; blocked/hidden for `Caretaker` | empty (0 entries) / loading / error / denied (Caretaker role block) / success |
| 2 | `add-income-expense.html` | Log building repair, caretaker salary, utility bill, or misc income | Validates type, category, amount, date, and note; saves `FinanceEntry` | loading / error / denied (Caretaker) / success |
| 3 | `cashflow-summary.html` | Compare monthly billed vs collected vs expenses vs net cashflow | Renders multi-month cashflow ledger table and net surplus/deficit bars | empty / loading / error / denied (Caretaker) / success |
| 4 | `settings-hub.html` | Navigate building configuration, rooms, team, audit logs, and personal profile | Groups building rules (`Rooms`, `Utility Rules`, `Team`) and account links (`Profile`, `Audit Logs`, `+ Add Property`) | denied (restricted cards hidden/locked for Caretaker) / success |
| 5 | `rooms-management.html` | Add vacant rooms, edit monthly room rent, or delete vacant rooms within `roomLimit` | Enforces `roomsUsed / roomLimit` capacity bar, natural room sort `01..15`, and named-consequence delete confirmation; rent edits apply next cycle only | empty / loading / error (room limit reached / duplicate room no.) / success |
| 6 | `property-management.html` | Update electricity rate, waste fee, water split rule, and mid-month rule | Displays persistent warning that changes apply to future calculations only (never rewrites stored bills) | loading / error (negative rate) / denied (non-owner) / success |
| 7 | `team-management.html` | Invite `Manager` or `Caretaker`, copy invite link, revoke pending invite, or toggle member status | Shows active member role badges, pending invites list, and invite form with role permission matrix | empty (no team members) / loading / error / denied / success |
| 8 | `audit-logs.html` | Inspect building-level financial, payment void, and settings mutation history | Filterable chronological audit log with actor, timestamp (BST), action tag, and target diff | empty / loading / error / success |
| 9 | `profile.html` | Update personal name, phone, default `EN / বাংলা` language, password, or sign out | Saves profile preferences across active session | loading / error / success |

## Flow 6: Platform Super Admin Governance (`/admin`)

| Step | Screen file | User intent | System response | States |
|---|---|---|---|---|
| 1 | `admin-dashboard.html` (Tab 1: `Overview & Pending`) | Triage newly registered buildings waiting for activation | Renders 4-KPI strip (`Total properties`, `Pending approvals`, `Approved active`, `Total users`) + Pending Approval Queue with `Approve` drawer (plan, room limit, subscription status, end date) and `Reject` drawer (required reason) | empty (0 pending) / loading (skeleton KPIs & rows) / error (missing rejection reason / RPC retry) / denied (Non-Admin view) / success (toast banner) |
| 2 | `admin-dashboard.html` (Tab 2: `All Properties`) | Search/filter all buildings and update governance/subscription after bKash/Nagad payment | Search input + approval status chips (`All`, `Pending`, `Approved`, `Rejected`, `Suspended`), multi-column table (`Property`, `Owner`, `Plan & Rooms`, `Approval`, `Subscription`), and `Edit Governance` slide-over drawer | empty (no matching properties) / loading / error / success |
| 3 | `admin-dashboard.html` (Tab 3: `Users`) | Find any user, view linked properties & roles inline, edit user/roles, or add/invite user + create property | Search (name/email/phone) + 3 dropdown filters (property, role: `owner`/`manager`/`caretaker`, status: `admin`/`active`/`disabled`). Desktop table & 360px stacked cards display inline property+role badges (`Jannat Villa · Owner`) and `Platform Admin` chip. Opens `Edit User & Memberships` drawer (name, phone, EN/BN, account status, `is_admin` checkbox with last-admin guard, add/remove property memberships) and `+ Add / Invite User & Property` drawer (`Invite by Email` vs `Create User Now` with temp password + `Existing Property` vs `+ Create New Property Inline`) | empty (no matching users) / loading / error (missing required fields / validation) / success (toast + live table refresh) |
| 4 | `admin-dashboard.html` (Tab 4: `Audit Logs`) | Trace every governance, approval, user, and role change | Search input + category chips (`All`, `Property Reviews`, `Users & Roles`) + chronological table (`Time (BST)`, `Actor`, `Action`, `Target & Summary`) | empty / loading / error / success |
