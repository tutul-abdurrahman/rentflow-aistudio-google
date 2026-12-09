import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { buttonClass } from '../components/Button';
import { SUPPORT_EMAIL_HREF, SUPPORT_WHATSAPP_HREF } from '../lib/contact';
import { useI18n, type Lang } from '../lib/i18n';
import {
  BUILDING_PLAN,
  STARTER_PLAN,
  calculatePlanPricing,
} from '../lib/plans';
import { supabase, supabaseConfigured } from '../lib/supabase';

function BrandMark({ dark = false }: { dark?: boolean }) {
  return (
    <span
      className={
        dark
          ? 'inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] border border-[#F8FBE2]/15 bg-[#213364] text-[#C7CE5B]'
          : 'inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.08)]'
      }
      aria-hidden="true"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 20V7l8-4 8 4v13" />
        <path d="M9 20v-7h6v7" />
        <path d="M9 9h6" />
      </svg>
    </span>
  );
}

function LangToggle({
  lang,
  setLang,
  t,
  dark = false,
  ariaLabel,
}: {
  lang: Lang;
  setLang: (next: Lang) => void;
  t: (bn: string, en: string) => string;
  dark?: boolean;
  ariaLabel: string;
}) {
  return (
    <div
      className={
        dark
          ? 'inline-flex items-center rounded-full border border-[#F8FBE2]/15 bg-[#213364] p-0.5'
          : 'inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] p-0.5'
      }
      role="group"
      aria-label={ariaLabel}
    >
      <button
        type="button"
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
        className={
          lang === 'en'
            ? dark
              ? 'min-h-[30px] cursor-pointer rounded-full bg-[#C7CE5B] px-2.5 text-xs font-semibold text-[#162347] transition-colors'
              : 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
            : dark
              ? 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]'
              : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
        }
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={lang === 'bn'}
        onClick={() => setLang('bn')}
        className={
          lang === 'bn'
            ? dark
              ? 'min-h-[30px] cursor-pointer rounded-full bg-[#C7CE5B] px-2.5 text-xs font-semibold text-[#162347] transition-colors'
              : 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
            : dark
              ? 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]'
              : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
        }
      >
        {t('বাংলা', 'বাংলা')}
      </button>
    </div>
  );
}

function CheckMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-0.5 shrink-0 text-[#2A468E]"
      aria-hidden="true"
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

function HelpDisclosure({
  ariaLabel,
  body,
  alignRight = false,
}: {
  ariaLabel: string;
  body: string;
  alignRight?: boolean;
}) {
  return (
    <details className="group relative inline-block">
      <summary
        aria-label={ariaLabel}
        className="inline-flex h-5 w-5 cursor-pointer list-none items-center justify-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] text-[11px] font-bold text-[#1A6588] select-none transition-colors hover:border-[#2A468E] hover:bg-[#2A468E] hover:text-white group-open:border-[#2A468E] group-open:bg-[#2A468E] group-open:text-white [&::-webkit-details-marker]:hidden"
      >
        ?
      </summary>
      <div
        className={`relative z-25 mt-2 w-[min(290px,calc(100vw-64px))] rounded-[8px] border border-[#8CC3DD] bg-white px-3 py-2.5 text-xs leading-relaxed text-[#4A5878] shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09),0_24px_48px_-18px_rgba(24,38,78,0.20)] sm:absolute sm:w-[290px] ${
          alignRight ? 'sm:right-0 sm:left-auto' : 'sm:left-0'
        }`}
      >
        {body}
      </div>
    </details>
  );
}

export default function Landing() {
  const { lang, setLang, t, fmt } = useI18n();

  const [hasSession, setHasSession] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roomInput, setRoomInput] = useState('15');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  useEffect(() => {
    let active = true;
    if (!supabaseConfigured) {
      return () => {
        active = false;
      };
    }

    supabase.auth.getSession().then(({ data }) => {
      if (active) setHasSession(Boolean(data.session?.user));
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setHasSession(Boolean(session?.user));
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const parsedRooms = Number.parseInt(roomInput, 10);
  const roomInvalid =
    Number.isNaN(parsedRooms) || parsedRooms < 1 || parsedRooms > 500;
  const rooms = roomInvalid
    ? Math.max(1, Math.min(500, Number.isNaN(parsedRooms) ? 1 : parsedRooms))
    : parsedRooms;

  const pricing = calculatePlanPricing(rooms);
  const isFree = pricing.plan === 'free';
  const isFloor = pricing.isFloor;
  const annualSavings = pricing.annualSavings;
  const displayedCost =
    billingCycle === 'annual' ? pricing.annual : pricing.monthly;

  function setRoomsClamped(next: number) {
    const clamped = Math.max(1, Math.min(500, next));
    setRoomInput(String(clamped));
  }

  return (
    <div id="top" className="min-h-dvh overflow-x-clip bg-[#FAFCEE] text-[#162347]">
      {/* 0. Sticky 64px Header + Responsive Mobile/Tablet Menu */}
      <header className="sticky top-0 z-40 border-b border-[rgba(22,35,71,0.11)] bg-[#F8FBE2]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-2 px-4 md:h-16 md:px-6 xl:px-7">
          <a
            href="#top"
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-display text-lg font-bold tracking-[-0.025em] text-[#162347]"
          >
            <BrandMark />
            <span>RentFlow</span>
          </a>

          <nav
            className="hidden items-center gap-6 lg:flex"
            aria-label={t('প্রধান মেনু', 'Primary navigation')}
          >
            <a
              href="#how-it-works"
              className="py-1.5 text-sm font-medium text-[#4A5878] transition-colors hover:text-[#2A468E]"
            >
              {t('কীভাবে কাজ করে', 'How it works')}
            </a>
            <a
              href="#cycle"
              className="py-1.5 text-sm font-medium text-[#4A5878] transition-colors hover:text-[#2A468E]"
            >
              {t('মাসিক ধাপ', 'Billing cycle')}
            </a>
            <a
              href="#pricing"
              className="py-1.5 text-sm font-medium text-[#4A5878] transition-colors hover:text-[#2A468E]"
            >
              {t('মূল্য তালিকা', 'Pricing')}
            </a>
            <a
              href="#faq"
              className="py-1.5 text-sm font-medium text-[#4A5878] transition-colors hover:text-[#2A468E]"
            >
              {t('প্রশ্নোত্তর', 'FAQ')}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            <LangToggle
              lang={lang}
              setLang={setLang}
              t={t}
              ariaLabel={t('ভাষা পরিবর্তন', 'Language toggle')}
            />
            {hasSession ? (
              <Link
                to="/"
                className={buttonClass({ variant: 'primary', size: 'sm' })}
              >
                {t('ড্যাশবোর্ড →', 'Dashboard →')}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className={buttonClass({
                    variant: 'secondary',
                    size: 'sm',
                    className: 'px-2.5 sm:px-3',
                  })}
                >
                  {t('লগ ইন', 'Log in')}
                </Link>
                <span className="hidden sm:inline-flex">
                  <Link
                    to="/signup"
                    className={buttonClass({ variant: 'primary', size: 'sm' })}
                  >
                    {t('ফ্রি শুরু', 'Start free')}
                  </Link>
                </span>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={
                mobileMenuOpen
                  ? t('মেনু বন্ধ করুন', 'Close menu')
                  : t('মেনু খুলুন', 'Open menu')
              }
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-white text-[#2A468E] transition-colors hover:bg-[#ECF6FB] lg:hidden"
            >
              {mobileMenuOpen ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <nav
            id="landing-mobile-menu"
            aria-label={t('মোবাইল মেনু', 'Mobile navigation')}
            className="border-t border-[rgba(22,35,71,0.11)] bg-[#FAFCEE] px-4 py-4 shadow-[0_12px_28px_-12px_rgba(24,38,78,0.2)] lg:hidden"
          >
            <div className="mx-auto flex max-w-[1280px] flex-col gap-1">
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-[8px] px-3 text-sm font-semibold text-[#162347] hover:bg-[#EBF0FA]"
              >
                {t('কীভাবে কাজ করে', 'How it works')}
              </a>
              <a
                href="#cycle"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-[8px] px-3 text-sm font-semibold text-[#162347] hover:bg-[#EBF0FA]"
              >
                {t('মাসিক ধাপ', 'Billing cycle')}
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-[8px] px-3 text-sm font-semibold text-[#162347] hover:bg-[#EBF0FA]"
              >
                {t('মূল্য তালিকা', 'Pricing')}
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-[8px] px-3 text-sm font-semibold text-[#162347] hover:bg-[#EBF0FA]"
              >
                {t('প্রশ্নোত্তর', 'FAQ')}
              </a>
              <div className="mt-2 grid grid-cols-1 gap-2 border-t border-[rgba(22,35,71,0.11)] pt-3 sm:grid-cols-2">
                {hasSession ? (
                  <Link
                    to="/"
                    onClick={() => setMobileMenuOpen(false)}
                    className={buttonClass({ variant: 'primary', fullWidth: true })}
                  >
                    {t('ড্যাশবোর্ড খুলুন →', 'Open Dashboard →')}
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={buttonClass({ variant: 'secondary', fullWidth: true })}
                    >
                      {t('লগ ইন', 'Log in')}
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setMobileMenuOpen(false)}
                      className={buttonClass({ variant: 'primary', fullWidth: true })}
                    >
                      {t('৩ রুম ফ্রি শুরু (৬ মাস) →', 'Start 3 Rooms Free →')}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </nav>
        ) : null}
      </header>

      <main>
        {/* 1. Hero — Cream-Ivory + Cerulean & Citron Radial Wash + Subtle Dot-Veil */}
        <section
          className="relative overflow-x-clip border-b border-[rgba(22,35,71,0.11)] bg-[#F8FBE2] py-6 pb-12 lg:py-10 lg:pb-[72px]"
          style={{
            backgroundImage:
              'radial-gradient(58% 68% at 78% 44%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 52% at 14% 16%, rgba(199, 206, 91, 0.16), transparent 68%), linear-gradient(180deg, transparent 74%, #FAFCEE 100%)',
          }}
        >
          {/* Subtle dot-veil mask — NO square graph-paper grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(circle at center, rgba(42, 70, 142, 0.055) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
              maskImage:
                'radial-gradient(ellipse 68% 64% at 72% 46%, #000 18%, transparent 74%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 64% at 72% 46%, #000 18%, transparent 74%)',
            }}
          />

          <div className="relative mx-auto grid w-full max-w-[1280px] grid-cols-1 items-center gap-8 px-4 md:px-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.22fr)] xl:px-7">
            {/* Left Thesis Column */}
            <div className="flex min-w-0 flex-col">
              <span className="inline-flex w-fit items-center gap-2 self-start rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-3 py-1 text-xs font-bold tracking-[0.015em] text-[#1A6588]">
                <span
                  className="h-[7px] w-[7px] shrink-0 rounded-full border border-[#565E0E] bg-[#C7CE5B]"
                  aria-hidden="true"
                />
                <span>
                  {t('বাংলাদেশ সাব-মিটার ও লেজার সাস', 'Bangladesh Sub-Meter & Ledger SaaS')}
                </span>
              </span>

              <h1 className="mt-4 font-display text-[clamp(1.875rem,3.6vw,3.25rem)] font-bold leading-[1.08] tracking-[-0.032em] text-[#162347] [text-wrap:balance]">
                <span>{t('১৫ রুমের বাড়ির মাসিক বিল শেষ করুন ', 'Close a 15-room building in ')}</span>
                <span className="whitespace-nowrap text-[#2A468E] underline decoration-[#C7CE5B] decoration-4 underline-offset-[6px]">
                  {t('মাত্র ১৫ মিনিটে।', '15 minutes flat.')}
                </span>
              </h1>

              <p className="mt-4 max-w-[52ch] text-[1.125rem] leading-[1.58] text-[#4A5878] [text-wrap:pretty]">
                {t(
                  'প্রতিটি সাব-মিটার ইউনিট, মালিকের ভাগসহ পানির বণ্টন এবং নগদ বা বিকাশ জমা—সবকিছু এক A4 ৬-স্লিপ ও ক্লাউড লেজারে, ঢাকা ও গাজীপুরের বাড়িওয়ালাদের জন্য।',
                  'Every sub-meter unit, owner-shared water split, and cash or bKash entry stays synced between your phone and 6-up A4 printed rent slips—built for Dhaka & Gazipur landlords.',
                )}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {hasSession ? (
                  <Link
                    to="/"
                    className={buttonClass({ variant: 'primary' })}
                  >
                    {t('ড্যাশবোর্ড খুলুন →', 'Open Dashboard →')}
                  </Link>
                ) : (
                  <Link
                    to="/signup"
                    className={buttonClass({ variant: 'primary' })}
                  >
                    {t('৩ রুম ফ্রি শুরু করুন →', 'Start 3 Rooms Free →')}
                  </Link>
                )}
                <a
                  href="#pricing"
                  className={buttonClass({ variant: 'secondary' })}
                >
                  {t('রুম অনুযায়ী খরচ দেখুন', 'Calculate room price')}
                </a>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#D7DD7E] bg-[#F6F8D8] px-2.5 py-0.5 text-xs font-semibold text-[#565E0E]">
                  {t('৩ রুম ৬ মাস ফ্রি', '3 rooms free · 6 months')}
                </span>
                <span className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-2.5 py-0.5 text-xs font-semibold text-[#1A6588]">
                  {t('১৪ দিনের বিল্ডিং ট্রায়াল', '14-day Building trial')}
                </span>
                <span className="inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
                  {t('বাংলা ও ইংরেজি', 'Bangla & English')}
                </span>
              </div>
            </div>

            {/* Right Layered Workspace + Floating Water Badge + Overlapping A4 Slip */}
            <div className="relative min-w-0 lg:pr-6 lg:pb-[156px]">
              <div className="grid grid-cols-1 overflow-hidden rounded-[16px] border border-[rgba(22,35,71,0.24)] bg-white shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09),0_24px_48px_-18px_rgba(24,38,78,0.20)] md:grid-cols-[152px_minmax(0,1fr)]">
                {/* Dark Cobalt-Navy mini rail */}
                <aside
                  className="flex flex-row flex-wrap items-center justify-between gap-3 bg-[#18264E] px-3 py-4 text-[#F8FBE2] md:flex-col md:items-stretch md:gap-4"
                  aria-label={t('জান্নাত ভিলা ওয়ার্কস্পেস নেভিগেশন', 'Jannat Villa workspace navigation')}
                >
                  <div>
                    <div className="rounded-[8px] border border-[#F8FBE2]/15 bg-[#253668] px-2.5 py-2">
                      <div className="text-xs font-bold leading-tight text-[#F8FBE2]">
                        {t('জান্নাত ভিলা', 'Jannat Villa')}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#B8D4E6]">
                        {t('ঢাকা · ১৫ রুম', 'Dhaka · 15 rooms')}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-row flex-wrap gap-1 md:flex-col">
                      <div className="flex items-center gap-2 rounded-[8px] bg-[#2A468E] px-2.5 py-1.5 text-xs font-semibold text-white shadow-[inset_3px_0_0_#C7CE5B]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                        <span>{t('সংক্ষেপ', 'Overview')}</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[#B8D4E6]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                        <span>{t('মিটার এন্ট্রি', 'Meter Entry')}</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[#B8D4E6]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                        <span>{t('বিল ও প্রিন্ট', 'Bills & Print')}</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[#B8D4E6]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                        <span>{t('রুম (১৫)', 'Rooms (15)')}</span>
                      </div>
                      <div className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-[#B8D4E6]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-85" aria-hidden="true" />
                        <span>{t('ক্যাশবুক', 'Cashbook')}</span>
                      </div>
                    </div>
                  </div>
                  <div className="hidden border-t border-[#F8FBE2]/15 pt-2.5 font-mono text-[11px] font-semibold text-[#C7CE5B] md:block">
                    {t('৳৫২৫/মাস · চালু', '৳525/mo · Active')}
                  </div>
                </aside>

                {/* Main Preview Pane */}
                <div className="min-w-0 bg-white px-[18px] pt-4 pb-5">
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <h2 className="font-display text-[0.9375rem] font-bold text-[#162347]">
                        {t('জান্নাত ভিলা · আগস্ট ২০২৬', 'Jannat Villa · August 2026')}
                      </h2>
                      <p className="text-xs text-[#4A5878]">
                        {t(
                          '১২টি ভাড়া · ৩টি খালি (০৬, ১২, ১৫ নম্বর ৳০)',
                          '12 occupied · 3 vacant (06, 12, 15 billed ৳0)',
                        )}
                      </p>
                    </div>
                    <a
                      href="#how-it-works"
                      className={buttonClass({ variant: 'secondary', size: 'sm' })}
                    >
                      {t('৬-স্লিপ A4 প্রিন্ট', 'Print 6-up A4')}
                    </a>
                  </div>

                  <div className="mb-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-[8px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] px-3 py-2.5">
                      <div className="text-[11px] font-semibold text-[#4A5878]">
                        {t('মোট বিল', 'Total Billed')}
                      </div>
                      <div className="mt-0.5 font-mono text-[0.9375rem] font-bold tabular-nums text-[#162347]">
                        {fmt.taka(164280)}
                      </div>
                    </div>
                    <div className="rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2.5">
                      <div className="text-[11px] font-semibold text-[#047857]">
                        {t('আদায় হয়েছে', 'Collected')}
                      </div>
                      <div className="mt-0.5 font-mono text-[0.9375rem] font-bold tabular-nums text-[#047857]">
                        {fmt.taka(138420)}
                      </div>
                    </div>
                    <div className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5">
                      <div className="text-[11px] font-semibold text-[#C92A2A]">
                        {t('মোট বকেয়া', 'Total Due')}
                      </div>
                      <div className="mt-0.5 font-mono text-[0.9375rem] font-bold tabular-nums text-[#C92A2A]">
                        {fmt.taka(25860)}
                      </div>
                    </div>
                  </div>

                  <div
                    className="overflow-hidden rounded-[8px] border border-[rgba(22,35,71,0.11)]"
                    aria-label={t('রুম ০১ থেকে ০৬ তালিকা', 'Sorted rooms 01 to 06')}
                  >
                    <div className="grid grid-cols-[38px_minmax(0,1fr)_auto_auto] items-center gap-2.5 bg-[#F3FAFD] px-3 py-2 text-xs">
                      <span className="inline-flex h-6 items-center justify-center rounded-[4px] bg-[#2A468E] font-mono text-[11.5px] font-bold text-white">
                        {fmt.digits('01')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#162347]">
                          {t('রাহাত হোসেন', 'Rahat Hossain')}
                        </div>
                        <div className="text-[11px] text-[#4A5878]">
                          {t('১২৩ ইউনিট বিদ্যুৎ · ৩৪ ইউনিট পানি', '123u elec · 34u water')}
                        </div>
                      </div>
                      <span className="text-right font-mono font-bold tabular-nums text-[#162347]">
                        {fmt.taka(10456)}
                      </span>
                      <span className="inline-flex items-center rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#C92A2A]">
                        {t('বকেয়া', 'Due')}
                      </span>
                    </div>

                    <div className="grid grid-cols-[38px_minmax(0,1fr)_auto_auto] items-center gap-2.5 border-t border-[rgba(22,35,71,0.11)] bg-white px-3 py-2 text-xs">
                      <span className="inline-flex h-6 items-center justify-center rounded-[4px] bg-[#F6F8EC] font-mono text-[11.5px] font-bold text-[#162347]">
                        {fmt.digits('02')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#162347]">
                          {t('সাব্বির আহমেদ', 'Sabbir Ahmed')}
                        </div>
                        <div className="text-[11px] text-[#4A5878]">
                          {t('৳১৩,১১২-এর মধ্যে ৳৭,০০০ জমা', '৳7,000 paid of ৳13,112')}
                        </div>
                      </div>
                      <span className="text-right font-mono font-bold tabular-nums text-[#C92A2A]">
                        {fmt.taka(6112)}
                      </span>
                      <span className="inline-flex items-center rounded-[4px] border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                        {t('আংশিক', 'Partial')}
                      </span>
                    </div>

                    <div className="grid grid-cols-[38px_minmax(0,1fr)_auto_auto] items-center gap-2.5 border-t border-[rgba(22,35,71,0.11)] bg-white px-3 py-2 text-xs">
                      <span className="inline-flex h-6 items-center justify-center rounded-[4px] bg-[#F6F8EC] font-mono text-[11.5px] font-bold text-[#162347]">
                        {fmt.digits('03')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#162347]">
                          {t('তানভীর ইসলাম', 'Tanvir Islam')}
                        </div>
                        <div className="text-[11px] text-[#4A5878]">
                          {t('-৳৫০০ অগ্রিম সমন্বয়', '-৳500 advance applied')}
                        </div>
                      </div>
                      <span className="text-right font-mono font-bold tabular-nums text-[#047857]">
                        {fmt.taka(10692)}
                      </span>
                      <span className="inline-flex items-center rounded-[4px] border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                        {t('পরিশোধিত', 'Paid')}
                      </span>
                    </div>

                    <div className="grid grid-cols-[38px_minmax(0,1fr)_auto_auto] items-center gap-2.5 border-t border-[rgba(22,35,71,0.11)] bg-white px-3 py-2 text-xs">
                      <span className="inline-flex h-6 items-center justify-center rounded-[4px] bg-[#F6F8EC] font-mono text-[11.5px] font-bold text-[#162347]">
                        {fmt.digits('06')}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#162347]">
                          {t('খালি রুম', 'Vacant Unit')}
                        </div>
                        <div className="text-[11px] text-[#4A5878]">
                          {t('পানি বা ময়লা বিল নেই', 'No water or waste share')}
                        </div>
                      </div>
                      <span className="text-right font-mono font-bold tabular-nums text-[#162347]">
                        {fmt.taka(0)}
                      </span>
                      <span className="inline-flex items-center rounded-[4px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] px-2 py-0.5 text-[11px] font-semibold text-[#4A5878]">
                        {t('খালি', 'Vacant')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Cerulean Water-Split Floating Indicator */}
              <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-[8px] border border-[#8CC3DD] bg-white px-3 py-2 text-xs font-semibold text-[#1A6588] shadow-[0_10px_24px_-8px_rgba(75,156,194,0.28)] lg:absolute lg:bottom-[18px] lg:left-4 lg:z-10 lg:mt-0">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-[#4B9CC2]"
                  aria-hidden="true"
                >
                  <path d="M12 2.5C12 2.5 5.5 10.2 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.2 12 2.5 12 2.5Z" />
                </svg>
                <span>
                  {t(
                    'পানি: ৪৪২ ইউনিট ÷ (১২ + ১ মালিক) = ৩৪ ইউনিট',
                    'Water: 442u ÷ (12 + 1 owner) = 34u',
                  )}
                </span>
              </div>

              {/* Overlapping Printable A4 Slip */}
              <article
                className="mt-3 flex w-full flex-col gap-1.5 rounded-[12px] border border-[#8CC3DD] border-t-[3px] border-t-[#2A468E] bg-white p-4 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] lg:absolute lg:right-0 lg:bottom-0 lg:z-20 lg:mt-0 lg:w-[304px] lg:shadow-[0_22px_46px_-12px_rgba(22,35,71,0.24),0_0_0_4px_rgba(248,251,226,0.88)]"
                aria-label={t('রুম ০১-এর প্রিন্টযোগ্য স্লিপ', 'Printable A4 rent slip for Room 01')}
              >
                <div className="mb-1 flex items-center justify-between gap-2 border-b border-dashed border-[rgba(22,35,71,0.24)] pb-2">
                  <span className="rounded-[4px] border border-[#8CC3DD] bg-[#ECF6FB] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#2A468E]">
                    RF-202608-01
                  </span>
                  <span className="rounded-[4px] border border-[#D7DD7E] bg-[#C7CE5B] px-2 py-0.5 text-xs font-semibold text-[#162347]">
                    {t('৬-স্লিপ A4', '6-up A4 Slip')}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#162347]">
                  {t('রুম ০১ · রাহাত হোসেন', 'Room 01 · Rahat Hossain')}
                </h3>
                <p className="mb-1 text-[11.5px] text-[#4A5878]">
                  {t('জান্নাত ভিলা · আগস্ট ২০২৬', 'Jannat Villa · Aug 2026')}
                </p>

                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 text-[#4A5878]">{t('রুম ভাড়া', 'Room rent')}</span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {fmt.taka(9000)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 text-[#4A5878]">
                      {t('বিদ্যুৎ (৩,২৪৫ → ৩,৩৬৮ · ১২৩×৳৮)', 'Elec (3,245 → 3,368 · 123u×৳8)')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {fmt.taka(984)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-[#4A5878]">
                      <span>{t('পানি (৩৪×৳৮ · +১ মালিক)', 'Water (34u × ৳8 · +1 owner)')}</span>
                      <HelpDisclosure
                        alignRight
                        ariaLabel={t('মালিকের +১ পানির ভাগ ব্যাখ্যা', 'Explain owner +1 water share')}
                        body={t(
                          'বাড়িওয়ালা নিজে ১টি পূর্ণ ভাগ (+১) বহন করেন। মোট ৪৪২ ইউনিট ÷ (১২টি ভাড়া রুম + ১ মালিক ভাগ) = প্রতি রুমে ৩৪ ইউনিট × ৳৮.০০ = ৳২৭২। খালি রুম ০৬, ১২ ও ১৫-তে বিল ৳০।',
                          'The building owner bears 1 full share (+1). 442 water units ÷ (12 occupied rooms + 1 owner) = 34u/room × ৳8.00 = ৳272. Vacant rooms 06, 12, and 15 pay ৳0.',
                        )}
                      />
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {fmt.taka(272)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 text-[#4A5878]">
                      {t('ময়লা ও সার্ভিস ফি', 'Waste & service fee')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {fmt.taka(200)}
                    </span>
                  </div>
                </div>

                <div className="mt-1.5 flex items-baseline justify-between gap-4 border-t-[1.5px] border-[#162347] pt-2">
                  <span className="text-sm font-bold text-[#162347]">
                    {t('মোট প্রদেয়', 'Total payable')}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="font-mono text-[1.375rem] font-bold tabular-nums text-[#162347]">
                      {fmt.taka(10456)}
                    </span>
                    <span className="inline-flex items-center rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#C92A2A]">
                      {t('বকেয়া', 'Due')}
                    </span>
                  </span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 2. Month-End Proof (#how-it-works) */}
        <section id="how-it-works" className="py-12 lg:py-[72px]">
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 xl:px-7">
            <div className="mb-8 flex max-w-[68ch] flex-col gap-2">
              <span className="inline-flex w-fit items-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-3 py-1 text-xs font-bold text-[#1A6588]">
                {t('মাস শেষের প্রমাণ', 'The Month-End Proof')}
              </span>
              <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#162347]">
                {t(
                  'স্লিপে মিটারের হিসাব থাকলে ভাড়াটের সাথে আর তর্ক হয় না।',
                  'Why tenants stop arguing when the slip shows the meter.',
                )}
              </h2>
              <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                {t(
                  'খাতায় লেখা আন্দাজ হিসাব থেকেই পানি ও বিদ্যুৎ বিল নিয়ে ঝামেলা শুরু হয়। রেন্টফ্লো প্রতিটি রিডিং এবং মালিকের পানির ভাগ সরাসরি স্লিপে দেখায়।',
                  "In Bangladeshi multi-unit houses, disputes start when water and sub-meter math live inside a scribbled khata. RentFlow prints every reading and the owner's water share directly on the slip.",
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[5fr_7fr] lg:gap-7">
              {/* Left 5fr: Paper Khata Friction */}
              <div className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] p-6">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-[4px] border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#C92A2A]">
                      {t('কাগজের খাতার ঝামেলা', 'Paper Khata Friction')}
                    </span>
                    <span className="text-xs font-semibold text-[#C92A2A]">
                      {t('অনুমানভিত্তিক হিসাব', 'Unverified estimate')}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap justify-between gap-2 rounded-[8px] border border-dashed border-[#FCA5A5] bg-white px-3 py-2.5 text-sm text-[#4A5878]">
                      <span>{t('রুম ০১ বিদ্যুৎ:', 'Room 01 Elec:')}</span>
                      <span className="font-semibold text-[#C92A2A] line-through">
                        {t('~৳১,১০০ (আগের রিডিং ভুলে গেছে)', '~৳1,100 (forgot prev reading)')}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 rounded-[8px] border border-dashed border-[#FCA5A5] bg-white px-3 py-2.5 text-sm text-[#4A5878]">
                      <span>{t('পানির বিল:', 'Water bill:')}</span>
                      <span className="font-semibold text-[#C92A2A] line-through">
                        {t('৩টি রুম খালি থাকলেও ফ্ল্যাট ৳৩৫০', '৳350 flat even when 3 rooms vacant')}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 rounded-[8px] border border-dashed border-[#FCA5A5] bg-white px-3 py-2.5 text-sm text-[#4A5878]">
                      <span>{t('আগের মাসের বকেয়া:', 'Last month balance:')}</span>
                      <span className="font-semibold text-[#C92A2A] line-through">
                        {t('দুইবার হাতের লেখায় কাটাকাটি', 'Rewritten by hand twice')}
                      </span>
                    </div>
                  </div>
                </div>

                <blockquote className="text-[0.9375rem] italic leading-[1.6] text-[#4A5878]">
                  {t(
                    '“আঙ্কেল, এই মাসে তো ৪তলার ৩টা রুম খালি—তাহলে আমার পানির বিল আবার বাড়ল কেন?”',
                    '“Uncle, 3 rooms on the 4th floor are empty this month—why did my water bill jump again?”',
                  )}
                </blockquote>
              </div>

              {/* Right 7fr: Engine-Verified Proof */}
              <div className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#8CC3DD] bg-gradient-to-b from-[#E9F5FA] via-white to-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#162347]">
                      {t('জান্নাত ভিলা · ইঞ্জিন যাচাইকৃত হিসাব', 'Jannat Villa · Engine-Verified Math')}
                    </h3>
                    <p className="text-xs text-[#4A5878]">
                      {t(
                        'মোট ১৫ রুম · ১২টি ভাড়া · ৩টি খালি (০৬, ১২, ১৫ নম্বর রুম ৳০)',
                        '15 total rooms · 12 occupied · 3 vacant (06, 12, 15 billed ৳0)',
                      )}
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-[4px] border border-[#D7DD7E] bg-[#C7CE5B] px-2.5 py-0.5 text-xs font-semibold text-[#162347]">
                    {t('শূন্য তর্কবিতর্ক', 'Zero disputes')}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('সাব-মিটার যাচাই (৩,৩৬৮ − ৩,২৪৫)', 'Sub-meter guard (3,368 − 3,245)')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {t('১২৩ ইউনিট × ৳৮.০০ = ৳৯৮৪', '123u × ৳8.00 = ৳984')}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="inline-flex flex-wrap items-center gap-1.5 text-[#4A5878]">
                      <span>{t('পানির মিটার (৪,৫০০ → ৪,৯৪২) ÷ (১২ + ১)', 'Water meter (4,500 → 4,942) ÷ (12 + 1)')}</span>
                      <HelpDisclosure
                        ariaLabel={t('খালি রুমের নিয়ম ব্যাখ্যা', 'Explain vacant rooms rule')}
                        body={t(
                          'ভাড়াটের চুক্তির তারিখ অনুযায়ী ওই মাসের খালি বা ভাড়া রুম স্বয়ংক্রিয়ভাবে নির্ধারিত হয়। খালি রুমে কোনো পানি, ময়লা বা বিদ্যুৎ বিল ওঠে না।',
                          'Occupancy is checked against tenancy dates for the billed month—never a manual checkbox. Vacant rooms never pay water, waste, or electricity.',
                        )}
                      />
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {t('৩৪ ইউনিট × ৳৮.০০ = ৳২৭২', '34u × ৳8.00 = ৳272')}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('রুম ০২ সাব্বির (৳১৩,১১২-এর মধ্যে ৳৭,০০০ জমা)', 'Room 02 Sabbir (৳7,000 paid of ৳13,112)')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#C92A2A]">
                      {t('বকেয়া ৳৬,১১২', 'Due ৳6,112')}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('রুম ০৩ তানভীর (৳৫০০ অগ্রিম ক্রেডিট)', 'Room 03 Tanvir (৳500 advance carry)')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#047857]">
                      {t('পরিশোধিত ৳১০,৬৯২', 'Paid ৳10,692')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(22,35,71,0.11)] pt-4">
                  <span className="text-xs text-[#4A5878]">
                    {t(
                      'নতুন রেট শুধু পরের মাসের বিলে প্রযোজ্য—পুরনো স্লিপ বদলায় না।',
                      'Owner-entered rates apply to future months only—past slips never rewrite.',
                    )}
                  </span>
                  <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 text-xs font-semibold text-[#1A6588]">
                    {t('সরাসরি সংশোধন', 'In-place corrections')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Monthly Billing Cycle (#cycle) */}
        <section id="cycle" className="py-10 lg:py-12">
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 xl:px-7">
            <div className="mb-8 flex max-w-[68ch] flex-col gap-2">
              <span className="inline-flex w-fit items-center rounded-full border border-[#D7DD7E] bg-[#F6F8D8] px-3 py-1 text-xs font-bold text-[#565E0E]">
                {t('মাসিক বিলিং ধাপ', 'Monthly Billing Cycle')}
              </span>
              <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#162347]">
                {t(
                  'সিঁড়ির মিটার থেকে মাস ক্লোজ করার ৪টি পরিষ্কার ধাপ।',
                  'Four steps from stairwell meters to closed month.',
                )}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.05fr_1.15fr_0.95fr_1.05fr] xl:gap-6">
              <article className="flex flex-col gap-2 rounded-[12px] border border-[rgba(22,35,71,0.11)] border-t-[3px] border-t-[#4B9CC2] bg-white p-6 shadow-[0_1px_2px_rgba(22,35,71,0.05)]">
                <span className="font-mono text-xs font-bold tracking-[0.04em] text-[#1A6588]">
                  {t('ধাপ ০১ · মিটার', 'STEP 01 · METERS')}
                </span>
                <h3 className="text-lg font-bold text-[#162347]">
                  {t('ঘুরে মিটার রিডিং লিখুন', 'Walk & read meters')}
                </h3>
                <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                  {t(
                    'কেয়ারটেকার রফিকুল ফোনে প্রতিটি রুমের বিদ্যুৎ ও বাড়ির পানির মিটার লিখবেন। আগের মাসের চেয়ে কম সংখ্যা লিখলে সাথে সাথে আটকে দেবে।',
                    "Caretaker Rafiqul enters each room's electricity reading and the main water meter on a 360px phone. Readings lower than last month are blocked automatically.",
                  )}
                </p>
              </article>

              <article className="flex flex-col gap-2 rounded-[12px] border border-[rgba(22,35,71,0.11)] border-t-[3px] border-t-[#C7CE5B] bg-white p-6 shadow-[0_1px_2px_rgba(22,35,71,0.05)]">
                <span className="font-mono text-xs font-bold tracking-[0.04em] text-[#565E0E]">
                  {t('ধাপ ০২ · প্রিভিউ', 'STEP 02 · PREVIEW')}
                </span>
                <h3 className="text-lg font-bold text-[#162347]">
                  {t('প্রিভিউ দেখে সমন্বয় করুন', 'Preview & adjust in place')}
                </h3>
                <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                  {t(
                    'মালিক রোকেয়া মাঝ-মাসের দিনভিত্তিক ভাড়া যাচাই করে প্রয়োজনে অ্যাডজাস্টমেন্ট যোগ করবেন—পুরনো বিল নতুন করে বানাতে হবে না।',
                    'Owner Rokeya checks day-wise mid-month rents and adds a one-off adjustment or opening due without regenerating stored bills.',
                  )}
                </p>
              </article>

              <article className="flex flex-col gap-2 rounded-[12px] border border-[rgba(22,35,71,0.11)] border-t-[3px] border-t-[#2A468E] bg-white p-6 shadow-[0_1px_2px_rgba(22,35,71,0.05)]">
                <span className="font-mono text-xs font-bold tracking-[0.04em] text-[#2A468E]">
                  {t('ধাপ ০৩ · প্রিন্ট', 'STEP 03 · PRINT')}
                </span>
                <h3 className="text-lg font-bold text-[#162347]">
                  {t('A4 কাগজে ৬-স্লিপ প্রিন্ট', 'Print 6-up A4')}
                </h3>
                <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                  {t(
                    'এক A4 পাতায় ৬টি পরিষ্কার স্লিপ প্রিন্ট করে টাকা তোলার আগে ভাড়াটেদের হাতে দিন।',
                    'Export 6 clean rent slips per A4 page and hand them to tenants before collection starts.',
                  )}
                </p>
              </article>

              <article className="flex flex-col gap-2 rounded-[12px] border border-[rgba(22,35,71,0.11)] border-t-[3px] border-t-[#059669] bg-white p-6 shadow-[0_1px_2px_rgba(22,35,71,0.05)]">
                <span className="font-mono text-xs font-bold tracking-[0.04em] text-[#047857]">
                  {t('ধাপ ০৪ · লেজার', 'STEP 04 · LEDGER')}
                </span>
                <h3 className="text-lg font-bold text-[#162347]">
                  {t('নগদ বা বিকাশ আদায় লিখুন', 'Collect & ledger')}
                </h3>
                <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                  {t(
                    'পূর্ণ, আংশিক বা অগ্রিম জমা খাতায় লিখুন। বেশি টাকা দিলে তা পরের মাসে শুধু ওই রুমের ক্রেডিট হিসেবে বাদ যাবে।',
                    'Mark full, partial, or advance payments in the ledger. Overpayments carry into next month as automatic credit for that room.',
                  )}
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 4. Interactive Per-Room Calculator & Plans (#pricing) */}
        <section
          id="pricing"
          className="border-y border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] py-12 lg:py-24"
        >
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 xl:px-7">
            <div className="mb-8 flex max-w-[68ch] flex-col gap-2">
              <span className="inline-flex w-fit items-center rounded-full border border-[#93ACDF] bg-[#E3EAF8] px-3 py-1 text-xs font-bold text-[#2A468E]">
                {t('রুম-ভিত্তিক মূল্য', 'Per-Room Pricing')}
              </span>
              <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#162347]">
                {t(
                  'শুধু যে কয়টি রুম চালান, সেই কয়টিরই দাম দিন।',
                  'Pay per room you manage. Never for empty seats.',
                )}
              </h2>
              <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                {t(
                  'মাত্র ২টি স্পষ্ট প্ল্যান—কোনো লুকানো ক্যাটাগরি নেই। ১–৩ রুমের জন্য স্টার্টার ৬ মাস ফ্রি, আর ৪–৫০০ রুমের জন্য প্রতি রুম মাসিক ৳৩৫ (সর্বনিম্ন ৳১৯৯/মাস)।',
                  'Just 2 clear plans with explicit room limits—no confusing tiers. Starter is free for 6 months (1–3 rooms), and Building Per-Room is ৳35/room/mo (৳199/mo floor for 4–5 rooms).',
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-[7fr_5fr] md:gap-7">
              {/* Interactive Calculator Controls (7fr) */}
              <div className="flex h-full flex-col justify-between gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      className="text-sm font-semibold text-[#162347]"
                      htmlFor="room-count-input"
                    >
                      {t(
                        'আপনার বাড়িতে কয়টি ভাড়া রুম আছে?',
                        'How many rooms are in your building?',
                      )}
                    </label>
                    <span className="text-xs text-[#4A5878]">
                      {t(
                        'শুধু ভাড়া দেওয়া রুম গুনুন—বাড়িওয়ালার নিজের ফ্ল্যাটের জন্য কোনো চার্জ নেই।',
                        'Count rentable rooms only—your own owner apartment never costs extra.',
                      )}
                    </span>
                  </div>

                  <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-[#8CC3DD] bg-white">
                    <button
                      type="button"
                      disabled={rooms <= 1}
                      onClick={() => setRoomsClamped(rooms - 1)}
                      aria-label={t('রুম সংখ্যা কমান', 'Decrease room count')}
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center bg-[#ECF6FB] text-lg font-bold text-[#2A468E] transition-colors hover:bg-[#DFF0F7] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      −
                    </button>
                    <input
                      id="room-count-input"
                      type="number"
                      min={1}
                      max={500}
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value)}
                      aria-label={t('রুম সংখ্যা', 'Room count')}
                      className={`h-11 w-[72px] border-x border-[#8CC3DD] bg-white text-center font-mono text-lg font-bold tabular-nums text-[#162347] focus:outline-none ${
                        roomInvalid ? 'bg-[#FEF2F2] text-[#C92A2A]' : ''
                      }`}
                    />
                    <button
                      type="button"
                      disabled={rooms >= 500}
                      onClick={() => setRoomsClamped(rooms + 1)}
                      aria-label={t('রুম সংখ্যা বাড়ান', 'Increase room count')}
                      className="inline-flex h-11 w-11 cursor-pointer items-center justify-center bg-[#ECF6FB] text-lg font-bold text-[#2A468E] transition-colors hover:bg-[#DFF0F7] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <input
                    id="room-range"
                    type="range"
                    min={1}
                    max={150}
                    value={Math.min(150, rooms)}
                    onChange={(e) => setRoomInput(e.target.value)}
                    aria-label={t('রুম সংখ্যা স্লাইডার', 'Room count slider')}
                    className="h-6 w-full cursor-pointer accent-[#2A468E]"
                  />
                  {roomInvalid ? (
                    <p className="mt-1 text-xs font-semibold text-[#C92A2A]">
                      {t(
                        '১ থেকে ৫০০-এর মধ্যে রুম সংখ্যা লিখুন।',
                        'Enter a room count between 1 and 500.',
                      )}
                    </p>
                  ) : null}
                </div>

                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label={t('নমুনা বাড়ির আকার', 'Sample building sizes')}
                >
                  {[
                    { count: 3, label: t('৩ রুম (স্টার্টার)', '3 rooms (Starter)') },
                    { count: 15, label: t('১৫ রুম (জান্নাত ভিলা)', '15 rooms (Jannat Villa)') },
                    { count: 24, label: t('২৪ রুম (গ্রিন ভিউ)', '24 rooms (Green View)') },
                    { count: 40, label: t('৪০ রুম', '40 rooms') },
                  ].map((preset) => {
                    const active = rooms === preset.count;
                    return (
                      <button
                        key={preset.count}
                        type="button"
                        onClick={() => setRoomsClamped(preset.count)}
                        className={
                          active
                            ? 'min-h-[36px] cursor-pointer rounded-full border border-[#2A468E] bg-[#2A468E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#213875]'
                            : 'min-h-[36px] cursor-pointer rounded-full border border-[#8CC3DD] bg-white px-3 text-xs font-semibold text-[#4A5878] transition-colors hover:border-[#4B9CC2] hover:bg-[#ECF6FB] hover:text-[#2A468E]'
                        }
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-[rgba(22,35,71,0.11)] pt-4 sm:grid-cols-2">
                  <div className="rounded-[8px] border border-[rgba(22,35,71,0.11)] bg-[#FAFCEE] p-3">
                    <p className="text-xs font-bold text-[#162347]">
                      {t(
                        `স্টার্টার (${fmt.digits(STARTER_PLAN.minRooms)}–${fmt.digits(STARTER_PLAN.maxRooms)} রুম)`,
                        `Starter (${STARTER_PLAN.minRooms}–${STARTER_PLAN.maxRooms} rooms)`,
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A5878]">
                      {t(
                        '৬ মাসের জন্য ৳০ (১টি প্রপার্টি, শুধু মালিক)।',
                        '৳0 for 6 months (1 property, Owner account).',
                      )}
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[#8CC3DD] bg-[#F3FAFD] p-3">
                    <p className="text-xs font-bold text-[#162347]">
                      {t(
                        `বিল্ডিং পার-রুম (${fmt.digits(BUILDING_PLAN.minRooms)}–${fmt.digits(BUILDING_PLAN.maxRooms)} রুম)`,
                        `Building Per-Room (${BUILDING_PLAN.minRooms}–${BUILDING_PLAN.maxRooms} rooms)`,
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A5878]">
                      {t(
                        '৪–৫ রুম ৳১৯৯/মাস ফ্লোর · ৬+ রুম প্রতিটিতে ৳৩৫/মাস।',
                        '4–5 rooms ৳199/mo floor · 6+ rooms ৳35/room/mo.',
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[rgba(22,35,71,0.11)] pt-4">
                  <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 text-xs font-semibold text-[#1A6588]">
                    {t('আনলিমিটেড টিম রোল', 'Unlimited team roles')}
                  </span>
                  <span className="inline-flex items-center rounded-[4px] border border-[#D7DD7E] bg-[#F6F8D8] px-2 py-0.5 text-xs font-semibold text-[#565E0E]">
                    {t('মাল্টি-প্রপার্টি সাপোর্ট', 'Multi-property ready')}
                  </span>
                  <span className="inline-flex items-center rounded-[4px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] px-2 py-0.5 text-xs font-semibold text-[#4A5878]">
                    {t('৬-আপ A4 ও লেজার প্রিন্ট', '6-up A4 & Ledger print')}
                  </span>
                </div>
              </div>

              {/* Live Price Card (5fr) — Monthly / Yearly switch directly on the card */}
              <aside
                className="flex h-full flex-col justify-between gap-4 rounded-[12px] border border-[#2A468E] bg-white p-6 shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09),0_24px_48px_-18px_rgba(24,38,78,0.20)] md:p-7"
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 text-xs font-semibold text-[#1A6588]">
                    {isFree
                      ? t('স্টার্টার (১–৩ রুম)', 'Starter (1–3 rooms)')
                      : t('বিল্ডিং পার-রুম (৪–৫০০ রুম)', 'Building Per-Room (4–500)')}
                  </span>
                  <span className="inline-flex items-center rounded-[4px] border border-[#D7DD7E] bg-[#F6F8D8] px-2 py-0.5 text-xs font-semibold text-[#565E0E]">
                    {isFree
                      ? t('৬ মাস ফ্রি', 'Free for 6 months')
                      : t('১৪ দিনের ট্রায়াল', '14-day full trial')}
                  </span>
                </div>

                {/* Monthly / Yearly Toggle directly on the Price Card */}
                {!isFree ? (
                  <div
                    className="inline-flex w-full items-center gap-1 rounded-[8px] border border-[#8CC3DD] bg-[#ECF6FB] p-1"
                    role="group"
                    aria-label={t('বিলিং সময়কাল', 'Billing interval')}
                  >
                    <button
                      type="button"
                      aria-pressed={billingCycle === 'monthly'}
                      onClick={() => setBillingCycle('monthly')}
                      className={
                        billingCycle === 'monthly'
                          ? 'inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-colors'
                          : 'inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] px-2.5 text-xs font-semibold text-[#4A5878] transition-colors'
                      }
                    >
                      {t('মাসিক', 'Monthly')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={billingCycle === 'annual'}
                      onClick={() => setBillingCycle('annual')}
                      className={
                        billingCycle === 'annual'
                          ? 'inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.05)] transition-colors'
                          : 'inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] px-2.5 text-xs font-semibold text-[#4A5878] transition-colors'
                      }
                    >
                      <span>{t('বার্ষিক', 'Yearly')}</span>
                      <span className="rounded-full border border-[#D7DD7E] bg-[#C7CE5B] px-2 py-0.5 text-[10px] font-bold text-[#162347]">
                        {t('২ মাস ফ্রি', '2 mo free')}
                      </span>
                    </button>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-display text-[clamp(1.625rem,2.3vw,2.25rem)] font-bold leading-[1.05] tracking-[-0.025em] tabular-nums text-[#162347]">
                    {fmt.taka(displayedCost)}
                  </span>
                  <span className="text-[0.9375rem] font-medium text-[#4A5878]">
                    {isFree
                      ? t('/ ৬ মাস', '/ 6 months')
                      : billingCycle === 'annual'
                        ? t('/ বছর', '/ year')
                        : t('/ মাস', '/ month')}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('রুম লিমিট (হতে–পর্যন্ত)', 'Allowed room limit')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {isFree
                        ? t('১ থেকে ৩ রুম', '1 to 3 rooms')
                        : t('৪ থেকে ৫০০ রুম', '4 to 500 rooms')}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('নির্বাচিত রুম', 'Rooms selected')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {t(
                        `${fmt.digits(rooms)}টি রুম`,
                        `${rooms} ${rooms === 1 ? 'room' : 'rooms'}`,
                      )}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-sm">
                    <span className="text-[#4A5878]">
                      {t('রেট হিসাব', 'Rate formula')}
                    </span>
                    <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                    <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
                      {isFree
                        ? t('৬ মাস পর্যন্ত ফ্রি', '৳0 for 6 months')
                        : isFloor
                          ? billingCycle === 'annual'
                            ? t('৳১,৯৯০/বছর ফ্লোর', '৳1,990/yr floor')
                            : t('৳১৯৯/মাস ফ্লোর', '৳199/mo floor')
                          : billingCycle === 'annual'
                            ? t(`${fmt.digits(rooms)} × ৳৩৫০/বছর`, `${rooms} × ৳350/yr`)
                            : t(`${fmt.digits(rooms)} × ৳৩৫/মাস`, `${rooms} × ৳35/mo`)}
                    </span>
                  </div>
                  {!isFree && billingCycle === 'annual' ? (
                    <div className="flex items-baseline gap-2.5 text-sm">
                      <span className="text-[#4A5878]">
                        {t('বার্ষিক সাশ্রয় (২ মাস ফ্রি)', 'Annual savings (2 mo free)')}
                      </span>
                      <span className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]" aria-hidden="true" />
                      <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#047857]">
                        -{fmt.taka(annualSavings)}{t('/বছর', '/yr')}
                      </span>
                    </div>
                  ) : null}
                </div>

                <Link
                  to={hasSession ? '/' : '/signup'}
                  className={buttonClass({ variant: 'primary', fullWidth: true })}
                >
                  {hasSession
                    ? t('ড্যাশবোর্ড খুলুন →', 'Open Dashboard →')
                    : isFree
                      ? t('৩ রুম ফ্রি শুরু করুন (৬ মাস)', 'Start 3 rooms free (6 mo)')
                      : t('১৪ দিনের ফ্রি ট্রায়াল শুরু করুন', 'Start 14-day free trial')}
                </Link>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(22,35,71,0.11)] pt-4">
                  <span className="text-xs text-[#4A5878]">
                    {t(
                      'যেকোনো সময় বিকাশ / নগদে চালু করুন',
                      'Activate anytime via bKash / Nagad',
                    )}
                  </span>
                  <HelpDisclosure
                    alignRight
                    ariaLabel={t('বিকাশ অ্যাক্টিভেশন ব্যাখ্যা', 'Explain bKash activation')}
                    body={t(
                      '১৪ দিনের ট্রায়াল বা স্টার্টার ৬ মাস শেষে আপনার প্রপার্টি কোড দিয়ে বিকাশ/নগদে পেমেন্ট করুন। সুপার অ্যাডমিন টিম দ্রুত অ্যাকাউন্ট সক্রিয় করে দেবে (সকাল ১০টা–রাত ১০টা)।',
                      'Send your property reference via bKash or Nagad after your 14-day trial or 6-month Starter period. Our Dhaka team verifies and activates your room limit in Super Admin within minutes (10am–10pm BST).',
                    )}
                  />
                </div>
              </aside>
            </div>

            {/* Two Unified Plan Cards (matching Super Admin 1-to-1, Monthly/Yearly toggle on Building card) */}
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-[5fr_7fr]">
              <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#162347]">
                          {t('স্টার্টার', 'Starter')}
                        </h3>
                        <span className="rounded-[4px] border border-[#D7DD7E] bg-[#F6F8D8] px-2 py-0.5 font-mono text-[11px] font-bold text-[#565E0E]">
                          {t('১ – ৩ রুম', '1 – 3 rooms')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4A5878]">
                        {t('ছোট বাড়ির জন্য ৬ মাস সম্পূর্ণ ফ্রি', 'Free for 6 months for small houses')}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-xl font-bold tabular-nums text-[#162347]">
                        {t('৳০', '৳0')}
                      </span>
                      <span className="block text-[11px] font-medium text-[#4A5878]">
                        {t('৬ মাসের জন্য', 'for 6 months')}
                      </span>
                    </div>
                  </div>

                  <ul className="flex flex-col gap-2.5 text-sm text-[#4A5878]">
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          'রুম লিমিট: ১ থেকে ৩টি রুম · ১টি প্রপার্টি (মালিক অ্যাকাউন্ট)',
                          'Room limit: 1 to 3 rooms · 1 property (Owner account)',
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          'সাব-মিটার হিসাব ও মালিকের পানির ভাগ',
                          'Sub-meter calculation + water owner share',
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          '৬-স্লিপ A4 প্রিন্ট ও ক্লাউড খাতা ব্যাকআপ',
                          '6-up A4 slip print & cloud ledger backup',
                        )}
                      </span>
                    </li>
                  </ul>
                </div>

                <Link
                  to={hasSession ? '/' : '/signup'}
                  className={buttonClass({ variant: 'secondary', fullWidth: true })}
                >
                  {t('৬ মাস ফ্রি শুরু করুন', 'Start 6 months free')}
                </Link>
              </article>

              <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#2A468E] bg-white p-6 shadow-[0_6px_16px_-4px_rgba(22,35,71,0.09),0_24px_48px_-18px_rgba(24,38,78,0.20)]">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#162347]">
                          {t('বিল্ডিং পার-রুম', 'Building Per-Room')}
                        </h3>
                        <span className="rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1A6588]">
                          {t('৪ – ৫০০ রুম', '4 – 500 rooms')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4A5878]">
                        {t(
                          'রুম অনুযায়ী সহজ মাসিক বা বাৎসরিক বিলিং · ১৪ দিনের ফ্রি ট্রায়াল',
                          'Simple per-room monthly or yearly billing · 14-day full trial',
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <div
                        className="inline-flex items-center gap-1 rounded-[8px] border border-[#8CC3DD] bg-[#ECF6FB] p-0.5"
                        role="group"
                        aria-label={t('বিল্ডিং প্ল্যান সময়কাল', 'Building plan billing toggle')}
                      >
                        <button
                          type="button"
                          aria-pressed={billingCycle === 'monthly'}
                          onClick={() => setBillingCycle('monthly')}
                          className={
                            billingCycle === 'monthly'
                              ? 'cursor-pointer rounded-[6px] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2A468E] shadow-xs'
                              : 'cursor-pointer rounded-[6px] px-2.5 py-1 text-[11px] font-semibold text-[#4A5878]'
                          }
                        >
                          {t('মাসিক', 'Monthly')}
                        </button>
                        <button
                          type="button"
                          aria-pressed={billingCycle === 'annual'}
                          onClick={() => setBillingCycle('annual')}
                          className={
                            billingCycle === 'annual'
                              ? 'cursor-pointer rounded-[6px] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2A468E] shadow-xs'
                              : 'cursor-pointer rounded-[6px] px-2.5 py-1 text-[11px] font-semibold text-[#4A5878]'
                          }
                        >
                          {t('বার্ষিক (২ মাস ফ্রি)', 'Yearly (2 mo free)')}
                        </button>
                      </div>
                      <span className="font-mono text-xl font-bold tabular-nums text-[#162347]">
                        {billingCycle === 'annual'
                          ? t('৳৩৫০ / রুম / বছর', '৳350 / room / yr')
                          : t('৳৩৫ / রুম / মাস', '৳35 / room / mo')}
                      </span>
                    </div>
                  </div>

                  <ul className="flex flex-col gap-2.5 text-sm text-[#4A5878]">
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          billingCycle === 'annual'
                            ? 'রুম লিমিট: ৪ থেকে ৫০০ রুম · ৪–৫ রুমের জন্য সর্বনিম্ন ৳১,৯৯০/বছর'
                            : 'রুম লিমিট: ৪ থেকে ৫০০ রুম · ৪–৫ রুমের জন্য সর্বনিম্ন ৳১৯৯/মাস',
                          billingCycle === 'annual'
                            ? 'Room limit: 4 to 500 rooms · ৳1,990/yr floor for 4–5 rooms'
                            : 'Room limit: 4 to 500 rooms · ৳199/mo floor for 4–5 rooms',
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          'একাধিক বাড়ি ও ম্যানেজার/কেয়ারটেকার রোল (কেয়ারটেকার আয়-ব্যয় দেখতে পারবেন না)',
                          'Multiple properties + Manager & Caretaker roles (hides Finance from caretakers)',
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckMark />
                      <span>
                        {t(
                          'আয়-ব্যয় (বাড়ি ও সংসার খরচ), ল্যান্ডস্কেপ লেজার ও ঢাকা সাপোর্ট',
                          'Building & household expense ledger, A4 landscape summary, and Dhaka support',
                        )}
                      </span>
                    </li>
                  </ul>
                </div>

                <Link
                  to={hasSession ? '/' : '/signup'}
                  className={buttonClass({ variant: 'primary', fullWidth: true })}
                >
                  {t('১৪ দিনের ফ্রি ট্রায়াল শুরু করুন', 'Start 14-day free trial')}
                </Link>
              </article>
            </div>
          </div>
        </section>

        {/* 5. Bangladesh Operational Trust */}
        <section className="py-12 lg:py-[72px]">
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 xl:px-7">
            <div className="mb-8 flex max-w-[68ch] flex-col gap-2">
              <span className="inline-flex w-fit items-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-3 py-1 text-xs font-bold text-[#1A6588]">
                {t('বাংলাদেশের বাস্তবতায় তৈরি', 'Built for Bangladesh Operations')}
              </span>
              <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#162347]">
                {t(
                  'ফোন হারালেও হিসাব নিরাপদ। কাগজেও নিখুঁত।',
                  'Safe even if a phone breaks. Exact on A4 paper.',
                )}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.15fr_0.95fr_0.9fr]">
              <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#8CC3DD] bg-gradient-to-b from-[#F3FAFD] via-white to-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]">
                <div className="flex flex-col gap-2">
                  <span className="inline-flex w-fit items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 text-xs font-semibold text-[#1A6588]">
                    {t('প্রিন্ট মান', 'Print Fidelity')}
                  </span>
                  <h3 className="text-lg font-bold text-[#162347]">
                    {t(
                      '৬-স্লিপ A4 ও ল্যান্ডস্কেপ মাসিক লেজার',
                      '6-up A4 slips & landscape monthly ledger',
                    )}
                  </h3>
                  <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                    {t(
                      'ফাইলে রাখার জন্য এক A4 কাগজে ৬টি স্লিপ অথবা পুরো মাসের ল্যান্ডস্কেপ রিপোর্ট প্রিন্ট করুন। আদায় সরাসরি লেজারে সংরক্ষিত হয়।',
                      'Print 6 tenant slips on one A4 sheet or a full building summary in landscape for your file folder. No payment receipts—collections update the ledger directly.',
                    )}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#4A5878]">
                  RF-202608-01 .. RF-202608-15
                </span>
              </article>

              <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#D7DD7E] bg-gradient-to-b from-[#FAFBE8] via-white to-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]">
                <div className="flex flex-col gap-2">
                  <span className="inline-flex w-fit items-center rounded-[4px] border border-[#D7DD7E] bg-[#F6F8D8] px-2 py-0.5 text-xs font-semibold text-[#565E0E]">
                    {t('তথ্য সুরক্ষা', 'Zero Data Loss')}
                  </span>
                  <h3 className="text-lg font-bold text-[#162347]">
                    {t(
                      'মালিক ও কেয়ারটেকারের ফোনে ক্লাউড ব্যাকআপ',
                      'Cloud backup across owner & caretaker phones',
                    )}
                  </h3>
                  <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                    {t(
                      'কেয়ারটেকারের ফোন হারিয়ে বা নষ্ট হয়ে গেলেও মিটার রিডিং, ভাড়াটের এনআইডি ও ২ বছরের পুরনো হিসাব নিরাপদ থাকে।',
                      "If a caretaker's Android phone is lost or replaced, your meter history, tenant NID records, and 2-year vacated archive stay intact in your account.",
                    )}
                  </p>
                </div>
                <span className="text-xs text-[#4A5878]">
                  {t('যেকোনো সময় CSV বা প্রিন্ট নিন', 'Export CSV or print anytime')}
                </span>
              </article>

              <article className="flex flex-col justify-between gap-4 rounded-[12px] border border-[#93ACDF] bg-gradient-to-b from-[#F2F5FC] via-white to-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)]">
                <div className="flex flex-col gap-2">
                  <span className="inline-flex w-fit items-center rounded-[4px] border border-[#93ACDF] bg-[#E3EAF8] px-2 py-0.5 text-xs font-semibold text-[#2A468E]">
                    {t('ঢাকা সাপোর্ট', 'Dhaka Support')}
                  </span>
                  <h3 className="text-lg font-bold text-[#162347]">
                    {t(
                      'ঢাকা সাপোর্ট টিম, সকাল ১০টা–রাত ১০টা',
                      'Dhaka Support Team, 10am–10pm BST',
                    )}
                  </h3>
                  <p className="text-[0.9375rem] leading-[1.6] text-[#4A5878]">
                    {t(
                      'সাব-মিটার সেটআপ, কেয়ারটেকার যোগ করা বা বিকাশ অ্যাক্টিভেশনের জন্য সরাসরি বাংলায় বা ইংরেজিতে কথা বলুন।',
                      'Reach us via WhatsApp or Email in Bangla or English when setting up sub-meters, inviting a caretaker, or confirming bKash activation.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <a
                    href={SUPPORT_WHATSAPP_HREF}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#8CC3DD] bg-white px-3 py-1.5 text-[#2A468E] transition-colors hover:bg-[#ECF6FB]"
                  >
                    {t('হোয়াটসঅ্যাপ সাপোর্ট ↗', 'WhatsApp Support ↗')}
                  </a>
                  <a
                    href={SUPPORT_EMAIL_HREF}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[rgba(22,35,71,0.16)] bg-white px-3 py-1.5 text-[#162347] transition-colors hover:border-[#4B9CC2] hover:text-[#2A468E]"
                  >
                    {t('ইমেইল সাপোর্ট ↗', 'Email Support ↗')}
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 6. Rule Explainers & FAQ (#faq) */}
        <section id="faq" className="py-10 lg:py-12">
          <div className="mx-auto w-full max-w-[780px] px-4 md:px-6 xl:px-7">
            <div className="mb-8 flex flex-col gap-2">
              <span className="inline-flex w-fit items-center rounded-full border border-[#D7DD7E] bg-[#F6F8D8] px-3 py-1 text-xs font-bold text-[#565E0E]">
                {t('নিয়মকানুন ও প্রশ্ন', 'Billing Rules & Questions')}
              </span>
              <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#162347]">
                {t(
                  'মাস শেষের আগেই সব প্রশ্নের উত্তর।',
                  'Every edge case handled before month-end.',
                )}
              </h2>
            </div>

            <div className="flex flex-col gap-3">
              {[
                {
                  open: true,
                  q: t(
                    'খালি রুমের জন্য কি পানি বা ময়লার বিল ধরতে হয়?',
                    'Do vacant rooms pay water or waste fees?',
                  ),
                  a: t(
                    'একদম না। রেন্টফ্লো ওই মাসের ভাড়াটের তারিখ যাচাই করে। রুম ০৬ আগস্ট মাসে খালি থাকলে তার পানি, ময়লা ও বিদ্যুৎ বিল ৳০ হবে এবং পানি শুধু ভাড়া ১২টি রুম ও ১টি মালিক ভাগে ভাগ হবে।',
                    'Never. RentFlow checks tenancy dates for the billed month. If Room 06 is vacant during August 2026, it receives ৳0 for water, waste, and electricity, and water splits across the 12 occupied rooms plus 1 owner share.',
                  ),
                },
                {
                  open: false,
                  q: t(
                    'মাসের মাঝখানে নতুন ভাড়াটে উঠলে ভাড়া কীভাবে হবে?',
                    'How does mid-month move-in rent work?',
                  ),
                  a: t(
                    'ডিফল্টভাবে দিনভিত্তিক হিসাব চালু থাকে। ১৬ আগস্ট কেউ উঠলে মাসের বাকি দিনগুলোর ভাড়া স্বয়ংক্রিয়ভাবে হিসাব হবে—চাইলে প্রপার্টি সেটিংস থেকে পুরো মাসের নিয়মও চালু রাখা যায়।',
                    'Day-wise pro-rata calculation is enabled by default. If a tenant moves in on 16 August, RentFlow charges for the remaining days of the month automatically—and you can switch to full-month billing in Property Settings if your house uses a flat rule.',
                  ),
                },
                {
                  open: false,
                  q: t(
                    'কোনো ভাড়াটে অগ্রিম বেশি টাকা দিলে কী হবে?',
                    'What happens when a tenant pays extra in advance?',
                  ),
                  a: t(
                    'অতিরিক্ত টাকা শুধু ওই রুমের লেজারে নেগেটিভ পূর্বের বকেয়া (অগ্রিম ক্রেডিট) হিসেবে থাকে এবং পরের মাসের বিল থেকে স্বয়ংক্রিয়ভাবে কমে যায়।',
                    "Overpayments stay strictly on that room's ledger as a negative previous due (advance credit) and automatically reduce that room's next monthly bill—never issued as a cash refund or shifted to another room.",
                  ),
                },
                {
                  open: false,
                  q: t(
                    'পুরনো মাসের বিল না বদলে কি ভুল বা সমন্বয় ঠিক করা যায়?',
                    'Can I fix a meter or adjustment without changing older bills?',
                  ),
                  a: t(
                    'হ্যাঁ। সংশোধন শুধু বর্তমান লেজারে সরাসরি আপডেট হয়, আগে তৈরি বিল নতুন করে বদলায় না। বিদ্যুৎ বা ময়লার রেট পরিবর্তন করলে শুধু পরবর্তী বিলে কার্যকর হয়।',
                    'Yes. Corrections update the current ledger in place without regenerating stored monthly bills. Changing electricity or waste rates applies strictly from the next calculation forward.',
                  ),
                },
                {
                  open: false,
                  q: t(
                    'বিকাশ বা নগদ পেমেন্ট ও অ্যাক্টিভেশন কীভাবে হয়?',
                    'How do bKash / Nagad payment and activation work?',
                  ),
                  a: t(
                    '১–৩টি রুমের জন্য স্টার্টার প্ল্যান ৬ মাস সম্পূর্ণ ফ্রি, আর ৪+ রুমের বাড়ির জন্য ১৪ দিনের পূর্ণ ট্রায়াল রয়েছে। পরে আপনার প্রপার্টি কোডসহ বিকাশ বা নগদে পেমেন্ট করলে ঢাকার টিম সাথে সাথেই রুম লিমিট চালু করে দেবে।',
                    'Starter (1–3 rooms) is free for 6 months, and Building Per-Room (4–500 rooms) starts with a 14-day full trial. When ready, pay via bKash or Nagad using your property code—our Dhaka team verifies and activates your room limit and billing period immediately.',
                  ),
                },
              ].map((item, idx) => (
                <details
                  key={idx}
                  open={item.open}
                  className="group rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white px-6 py-4 transition-colors open:border-[#4B9CC2]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-[#162347] [&::-webkit-details-marker]:hidden">
                    <span>{item.q}</span>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] text-xs font-bold text-[#1A6588] transition-colors group-open:border-[#2A468E] group-open:bg-[#2A468E] group-open:text-white"
                    >
                      ?
                    </span>
                  </summary>
                  <div className="mt-3 border-t border-[rgba(22,35,71,0.11)] pt-3 text-sm leading-[1.6] text-[#4A5878]">
                    {item.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 7. Deep Cobalt-Navy (#18264E) 4-Column Footer with #C7CE5B Top Border */}
      <footer className="border-t-[3px] border-[#C7CE5B] bg-[#18264E] py-12 pb-8 text-[#F8FBE2]">
        <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 xl:px-7">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:gap-7">
            <div>
              <a
                href="#top"
                className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[-0.025em] text-[#F8FBE2]"
              >
                <BrandMark dark />
                <span>RentFlow</span>
              </a>
              <p className="mt-3 max-w-[34ch] text-sm leading-[1.6] text-[#B8D4E6]">
                {t(
                  'বাংলাদেশের বাড়িওয়ালাদের জন্য সাব-মিটার বিলিং, ৬-স্লিপ A4 প্রিন্ট এবং নগদ ও বিকাশ লেজার ব্যবস্থাপনা।',
                  'Sub-meter utility splitting, 6-up A4 rent slips, and cash/bKash ledger accounting for single and multi-building Bangladesh landlords.',
                )}
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.06em] text-[#C7CE5B]">
                {t('প্রোডাক্ট', 'Product')}
              </h3>
              <ul className="flex flex-col gap-2.5 text-sm">
                <li>
                  <a href="#how-it-works" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('কীভাবে কাজ করে', 'How it works')}
                  </a>
                </li>
                <li>
                  <a href="#cycle" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('মাসিক ধাপ', 'Billing cycle')}
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('মূল্য তালিকা', 'Pricing')}
                  </a>
                </li>
                {hasSession ? (
                  <li>
                    <Link to="/" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                      {t('ড্যাশবোর্ড খুলুন →', 'Open Dashboard →')}
                    </Link>
                  </li>
                ) : (
                  <>
                    <li>
                      <Link to="/login" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                        {t('লগ ইন', 'Log in')}
                      </Link>
                    </li>
                    <li>
                      <Link to="/signup" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                        {t('১৪ দিনের ফ্রি ট্রায়াল শুরু করুন', 'Start 14-day free trial')}
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.06em] text-[#C7CE5B]">
                {t('বিলিং নিয়ম', 'Billing Rules')}
              </h3>
              <ul className="flex flex-col gap-2.5 text-sm">
                <li>
                  <a href="#how-it-works" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('মালিক +১ পানির ভাগ', 'Owner +1 water share')}
                  </a>
                </li>
                <li>
                  <a href="#faq" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('দিনভিত্তিক মাঝ-মাসের ভাড়া', 'Day-wise move-in rent')}
                  </a>
                </li>
                <li>
                  <a href="#cycle" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('৬-স্লিপ A4 প্রিন্ট লেআউট', '6-up A4 print layout')}
                  </a>
                </li>
                <li>
                  <a href="#faq" className="text-[#B8D4E6] transition-colors hover:text-[#F8FBE2]">
                    {t('সরাসরি লেজার সংশোধন', 'In-place ledger edits')}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.06em] text-[#C7CE5B]">
                {t('সাপোর্ট — ঢাকা', 'Support — Dhaka')}
              </h3>
              <ul className="flex flex-col gap-2.5 text-sm text-[#F8FBE2]">
                <li>{t('সকাল ১০:০০ – রাত ১০:০০ (BST)', '10:00 AM – 10:00 PM BST')}</li>
                <li>{t('ঢাকা, বাংলাদেশ', 'Dhaka, Bangladesh')}</li>
                <li className="flex flex-wrap items-center gap-3">
                  <a
                    href={SUPPORT_WHATSAPP_HREF}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#B8D4E6] underline-offset-4 transition-colors hover:text-[#F8FBE2] hover:underline"
                  >
                    {t('হোয়াটসঅ্যাপ সাপোর্ট', 'WhatsApp Support')}
                  </a>
                  <span className="text-[#B8D4E6]/50" aria-hidden="true">·</span>
                  <a
                    href={SUPPORT_EMAIL_HREF}
                    className="text-[#B8D4E6] underline-offset-4 transition-colors hover:text-[#F8FBE2] hover:underline"
                  >
                    {t('ইমেইল সাপোর্ট', 'Email Support')}
                  </a>
                </li>
                <li>{t('বিকাশ ও নগদ ম্যানুয়াল অ্যাক্টিভেশন', 'bKash & Nagad manual activation')}</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#F8FBE2]/15 pt-6 text-xs text-[#B8D4E6]">
            <span>
              {t(
                '© ২০২৬ রেন্টফ্লো · সময় অঞ্চল: Asia/Dhaka (UTC+6)',
                '© 2026 RentFlow · Timezone: Asia/Dhaka (UTC+6)',
              )}
            </span>
            <LangToggle
              lang={lang}
              setLang={setLang}
              t={t}
              dark
              ariaLabel={t('ফুটার ভাষা পরিবর্তন', 'Footer language toggle')}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}
