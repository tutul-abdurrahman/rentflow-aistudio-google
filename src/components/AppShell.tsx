import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useRepository } from '../app/repository'
import { cn } from '../lib/cn'
import { useI18n, type Lang } from '../lib/i18n'
import { useAsync } from '../lib/useAsync'
import type { Property } from '../lib/types'
import BottomNav, { type BottomNavVariant } from './BottomNav'
import Sheet from './Sheet'
import Sidebar, { type PropertyWithRole } from './Sidebar'

/**
 * App shell — sidebar at lg+, compact Cobalt-Navy mobile top bar + bottom nav below lg.
 * Content wrapper keeps handoff §6 gutter & column geometry.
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
    return 'bg-[#047857]'
  }
  if (prop.approvalStatus === 'pending') return 'bg-[#C7CE5B]'
  return 'bg-[#DC2626]'
}

export function AppShell({ children, navVariant }: AppShellProps) {
  const repository = useRepository()
  const { lang, setLang, t } = useI18n()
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

  const handleChangeLang = (next: Lang) => {
    setLang(next)
    void repository.updateProfileLanguage(next).catch(() => {})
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
        onChangeLang={handleChangeLang}
      />

      <div className="min-h-dvh overflow-x-hidden lg:pl-[264px]">
        {/* Mobile top bar (lg:hidden) — active property switcher + EN/বাংলা + Admin badge */}
        <div className="sticky top-0 z-30 min-h-[56px] border-b border-[#F8FBE2]/[0.13] bg-[#18264E] px-3 py-2 text-[#F8FBE2] sm:px-5 lg:hidden">
          <div className="mx-auto flex max-w-[48rem] items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileSwitcherOpen(true)}
              className="flex min-h-[36px] min-w-0 items-center gap-2 rounded-full border border-[#F8FBE2]/20 bg-[#213364] px-3 py-1.5 text-left transition-colors hover:border-[#4B9CC2]"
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
              <span className="truncate text-xs font-semibold text-[#F8FBE2]">
                {loading ? t('লোড হচ্ছে…', 'Loading…') : currentName}
              </span>
              <svg
                className="shrink-0 text-[#B8D4E6]"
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
              <div
                className="inline-flex items-center rounded-full border border-[#F8FBE2]/20 bg-[#213364] p-0.5"
                role="group"
                aria-label={t('ভাষা পরিবর্তন', 'Language switch')}
              >
                <button
                  type="button"
                  aria-pressed={lang === 'en'}
                  onClick={() => handleChangeLang('en')}
                  className={cn(
                    'min-h-[26px] rounded-full px-2 text-[11px] font-semibold transition-colors cursor-pointer',
                    lang === 'en'
                      ? 'bg-[#C7CE5B] text-[#18264E]'
                      : 'text-[#B8D4E6] hover:text-[#F8FBE2]',
                  )}
                >
                  EN
                </button>
                <button
                  type="button"
                  aria-pressed={lang === 'bn'}
                  onClick={() => handleChangeLang('bn')}
                  className={cn(
                    'min-h-[26px] rounded-full px-2 text-[11px] font-semibold transition-colors cursor-pointer',
                    lang === 'bn'
                      ? 'bg-[#C7CE5B] text-[#18264E]'
                      : 'text-[#B8D4E6] hover:text-[#F8FBE2]',
                  )}
                >
                  {t('বাংলা', 'বাংলা')}
                </button>
              </div>

              {isAdmin ? (
                <Link
                  to="/admin"
                  className="rounded-full border border-[#C7CE5B]/40 bg-[#C7CE5B]/15 px-2.5 py-1 text-xs font-semibold text-[#C7CE5B] hover:bg-[#C7CE5B]/25"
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
            <h2 className="font-display text-base font-bold text-ink">
              {t('প্রপার্টি নির্বাচন করুন', 'Select property')}
            </h2>
            <Link
              to="/properties/new"
              onClick={() => setMobileSwitcherOpen(false)}
              className="text-xs font-semibold text-[#2A468E] hover:text-[#1E3570]"
            >
              {t('+ নতুন প্রপার্টি', '+ Add property')}
            </Link>
          </div>

          <div className="divide-y divide-border rounded-[8px] border border-border">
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
                    selected ? 'bg-[#EBF0FA]' : 'hover:bg-surface-soft',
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
                    <span className="shrink-0 text-xs font-semibold text-[#2A468E]">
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
