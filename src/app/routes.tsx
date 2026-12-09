import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const Landing = lazy(() => import('../screens/00-landing'));
const Dashboard = lazy(() => import('../screens/02-dashboard'));
const Login = lazy(() => import('../screens/01-login'));
const Signup = lazy(() => import('../screens/05-signup'));
const ForgotPassword = lazy(() => import('../screens/06-forgot-password'));
const Onboarding = lazy(() => import('../screens/07-onboarding'));
const OnboardingSuccess = lazy(() => import('../screens/08-onboarding-success'));
const MeterEntry = lazy(() => import('../screens/03-meter-entry'));
const BillPreview = lazy(() => import('../screens/17-bill-preview'));
const ReceiptGridPrint = lazy(() => import('../screens/04-receipt-grid-print'));
const SingleReceipt = lazy(() => import('../screens/21-single-receipt'));
const ManualAdjustment = lazy(() => import('../screens/18-manual-adjustment'));
const CollectionDueList = lazy(() => import('../screens/19-collection-due-list'));
const PaymentSuccess = lazy(() => import('../screens/20-payment-success'));
const TenantList = lazy(() => import('../screens/09-tenant-list'));
const AddTenant = lazy(() => import('../screens/10-add-tenant'));
const VacatedArchive = lazy(() => import('../screens/15-vacated-archive'));
const TenantProfile = lazy(() => import('../screens/11-tenant-profile'));
const EditTenant = lazy(() => import('../screens/12-edit-tenant'));
const ShiftRoom = lazy(() => import('../screens/13-shift-room'));
const MoveOut = lazy(() => import('../screens/14-move-out'));
const TenantHistory = lazy(() => import('../screens/16-tenant-history'));
const IncomeExpenseList = lazy(() => import('../screens/26-income-expense-list'));
const AddIncomeExpense = lazy(() => import('../screens/27-add-income-expense'));
const CashflowSummary = lazy(() => import('../screens/28-cashflow-summary'));
const MonthlySummaryLedger = lazy(() => import('../screens/22-monthly-summary-ledger'));
const SettingsHub = lazy(() => import('../screens/29-settings-hub'));
const RoomsManagement = lazy(() => import('../screens/30-rooms-management'));
const PropertyManagement = lazy(() => import('../screens/31-property-management'));
const Profile = lazy(() => import('../screens/32-profile'));
const PendingApproval = lazy(() => import('../screens/34-pending-approval'));
const AdminDashboard = lazy(() => import('../screens/35-admin-dashboard'));
const TeamManagement = lazy(() => import('../screens/36-team-management'));
const AcceptInvite = lazy(() => import('../screens/37-accept-invite'));
const AuditLogs = lazy(() => import('../screens/38-audit-logs'));
const AddProperty = lazy(() => import('../screens/39-add-property'));

/** Which chrome a route renders. */
export type ShellKind = 'app' | 'bare';

export interface AppRoute {
  path: string;
  Component: LazyExoticComponent<ComponentType>;
  shell: ShellKind;
}

/**
 * Route table — lazy-loaded per screen so /welcome and /login stay fast on
 * mobile networks while /admin, app, and print routes load on demand.
 */
export const routes: AppRoute[] = [
  { path: '/', Component: Dashboard, shell: 'app' },
  { path: '/welcome', Component: Landing, shell: 'bare' },

  // auth / onboarding / governance
  { path: '/login', Component: Login, shell: 'bare' },
  { path: '/signup', Component: Signup, shell: 'bare' },
  { path: '/forgot-password', Component: ForgotPassword, shell: 'bare' },
  { path: '/onboarding', Component: Onboarding, shell: 'bare' },
  { path: '/onboarding/success', Component: OnboardingSuccess, shell: 'bare' },
  { path: '/pending-approval', Component: PendingApproval, shell: 'bare' },
  { path: '/admin', Component: AdminDashboard, shell: 'bare' },
  { path: '/invite/:token', Component: AcceptInvite, shell: 'bare' },
  { path: '/properties/new', Component: AddProperty, shell: 'bare' },

  // monthly cycle
  { path: '/bills/meters', Component: MeterEntry, shell: 'app' },
  { path: '/bills/preview', Component: BillPreview, shell: 'app' },
  { path: '/bills/print', Component: ReceiptGridPrint, shell: 'bare' },
  { path: '/bills/reprint/:tenantId?', Component: SingleReceipt, shell: 'bare' },
  { path: '/bills/adjustments', Component: ManualAdjustment, shell: 'app' },
  { path: '/collection', Component: CollectionDueList, shell: 'app' },
  { path: '/collection/success', Component: PaymentSuccess, shell: 'bare' },

  // tenants
  { path: '/tenants', Component: TenantList, shell: 'app' },
  { path: '/tenants/add', Component: AddTenant, shell: 'app' },
  { path: '/tenants/archive', Component: VacatedArchive, shell: 'app' },
  { path: '/tenants/:id', Component: TenantProfile, shell: 'app' },
  { path: '/tenants/:id/edit', Component: EditTenant, shell: 'app' },
  { path: '/tenants/:id/shift', Component: ShiftRoom, shell: 'app' },
  { path: '/tenants/:id/move-out', Component: MoveOut, shell: 'app' },
  { path: '/tenants/:id/history', Component: TenantHistory, shell: 'app' },

  // finance (permanently enabled)
  { path: '/finance', Component: IncomeExpenseList, shell: 'app' },
  { path: '/finance/add', Component: AddIncomeExpense, shell: 'app' },
  { path: '/finance/cashflow', Component: CashflowSummary, shell: 'app' },

  // summary
  { path: '/summary', Component: MonthlySummaryLedger, shell: 'app' },

  // settings & team
  { path: '/more', Component: SettingsHub, shell: 'app' },
  { path: '/settings/rooms', Component: RoomsManagement, shell: 'app' },
  { path: '/settings/property', Component: PropertyManagement, shell: 'app' },
  { path: '/settings/team', Component: TeamManagement, shell: 'app' },
  { path: '/settings/audit', Component: AuditLogs, shell: 'app' },
  { path: '/profile', Component: Profile, shell: 'app' },
];
