import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useRepository } from '../app/repository'
import { cn } from '../lib/cn'
import { useI18n } from '../lib/i18n'
import { useAsync } from '../lib/useAsync'
import type { Property } from '../lib/types'
import BottomNav, { type BottomNavVariant } from './BottomNav'
import Sheet from './Sheet'
import Sidebar, { type PropertyWithRole } from './Sidebar'

/**
 * App shell — sidebar at lg+, compact property switcher bar + bottom nav below lg.
 * Content wrapper is handoff §6 verbatim (gutter px-3 / sm:px-5 / lg:px-8,
 * tablet column max-w-3xl, desktop 6xl → 7xl).
 */
export interface AppShellProps {
  children: ReactNode
  /** override the bottom nav variant for this screen (default: all five tabs) */
  navVariant?: BottomNavVariant
}

function statusDotClass(prop: Property): string {
  if (
    prop.approvalStatus === 'approved' &&
    prop.subscriptionStatus !== 'expired' &&
    prop.subscriptionStatus !== 'suspended'
  ) {
    return 'bg-success'
  }
  if (prop.approvalStatus === 'pending') return 'bg-warning'
  return 'bg-danger'
}

export function AppShell({ children, navVariant }: AppShellProps) {
  const repository = useRepository()
  const { t } = useI18n()
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false)

  const { data: shellData, loading } = useAsync(async () => {
    const [property, properties, role, isAdmin] = await Promise.all([
      repository.getProperty(),
      repository.listMyProperties().catch(() => [] as PropertyWithRole[]),
      repository.getMyRole().catch(() => null),
      repository.isPlatformAdmin().catch(() => false),
    ])
    const activeId = repository.getActivePropertyId()
    const activeProperty =
      properties.find((p) => p.id === activeId) ?? properties[0] ?? null
    return { property, properties, activeProperty, role, isAdmin }
  }, [repository])

  const handleSwitchProperty = (id: string) => {
    repository.setActivePropertyId(id)
    setMobileSwitcherOpen(false)
    window.location.assign('/')
  }

  const property = shellData?.property
  const properties = shellData?.properties ?? []
  const activeProperty = shellData?.activeProperty ?? null
  const role = shellData?.role ?? activeProperty?.role ?? null
  const isAdmin = shellData?.isAdmin ?? false
  const currentName = activeProperty?.name || property?.name || '—'

  return (
    <>
      <Sidebar
        ownerName={property?.ownerName}
        propertyName={property?.name}
        loading={loading}
        properties={properties}
        activeProperty={activeProperty}
        role={role}
        isAdmin={isAdmin}
        onSwitchProperty={handleSwitchProperty}
      />

      <div className="min-h-dvh overflow-x-hidden lg:pl-[264px]">
        {/* Mobile top bar (lg:hidden) — active property switcher + admin badge */}
        <div className="sticky top-0 z-30 border-b border-border bg-surface-raised/95 px-3 py-2.5 backdrop-blur-sm sm:px-5 lg:hidden">
          <div className="mx-auto flex max-w-[48rem] items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileSwitcherOpen(true)}
              className="flex min-w-0 items-center gap-2 rounded-pill border border-border bg-surface-soft px-3 py-1.5 text-left transition-colors hover:border-border-strong"
            >
              {activeProperty ? (
                <span
                  className={cn(
                    'h-2 w-2 shrink-0 rounded-full',
                    statusDotClass(activeProperty),
                  )}
                  aria-hidden="true"
                />
              ) : null}
              <span className="truncate text-xs font-semibold text-ink">
                {loading ? t('লোড হচ্ছে…', 'Loading…') : currentName}
              </span>
              <svg
                className="shrink-0 text-ink-faint"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {isAdmin ? (
                <Link
                  to="/admin"
                  className="rounded-pill bg-primary-tint px-2.5 py-1 text-xs font-semibold text-primary"
                >
                  {t('অ্যাডমিন', 'Admin')}
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        <main className="mx-auto w-full px-3 pb-32 sm:px-5 md:max-w-[48rem] lg:max-w-[72rem] lg:px-8 lg:pb-16 xl:max-w-[80rem]">
          {children}
        </main>
      </div>

      <BottomNav variant={navVariant} />

      <Sheet
        open={mobileSwitcherOpen}
        onClose={() => setMobileSwitcherOpen(false)}
        ariaLabel={t('প্রপার্টি পরিবর্তন', 'Switch property')}
      >
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">
              {t('প্রপার্টি নির্বাচন করুন', 'Select property')}
            </h2>
            <Link
              to="/properties/new"
              onClick={() => setMobileSwitcherOpen(false)}
              className="text-xs font-semibold text-primary hover:text-primary-hover"
            >
              {t('+ নতুন প্রপার্টি', '+ Add property')}
            </Link>
          </div>

          <div className="divide-y divide-border rounded-md border border-border">
            {properties.map((prop) => {
              const selected = activeProperty?.id === prop.id
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => {
                    if (selected) setMobileSwitcherOpen(false)
                    else handleSwitchProperty(prop.id)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors',
                    selected ? 'bg-primary-tint/50' : 'hover:bg-surface-soft',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'h-2.5 w-2.5 shrink-0 rounded-full',
                        statusDotClass(prop),
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {prop.name}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {prop.role === 'owner'
                          ? t('মালিক', 'Owner')
                          : prop.role === 'manager'
                            ? t('ম্যানেজার', 'Manager')
                            : t('কেয়ারটেকার', 'Caretaker')}
                      </p>
                    </div>
                  </div>
                  {selected ? (
                    <span className="shrink-0 text-xs font-semibold text-primary">
                      {t('সক্রিয়', 'Active')}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>
      </Sheet>
    </>
  )
}

/** No-nav shell for auth / onboarding / print / success screens. */
export function BareShell({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh">{children}</div>
}

export default AppShell
