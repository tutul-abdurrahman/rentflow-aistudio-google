import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Button, { buttonClass } from '../components/Button';
import Input from '../components/Input';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';

/**
 * 01 — লগ ইন (bare shell, Cobalt-Ivory Design System).
 * Email + password login preserving Supabase auth flow.
 */

function AuthTopBar() {
  const { lang, setLang, t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3">
      <Link
        to="/welcome"
        className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-[-0.025em] text-[#162347]"
      >
        <span
          className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] bg-[#2A468E] text-white shadow-[0_1px_2px_rgba(22,35,71,0.08)]"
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
        <span>RentFlow</span>
      </Link>

      <div
        className="inline-flex items-center rounded-full border border-[#8CC3DD] bg-[#ECF6FB] p-0.5"
        role="group"
        aria-label={t('ভাষা পরিবর্তন', 'Language toggle')}
      >
        <button
          type="button"
          aria-pressed={lang === 'en'}
          onClick={() => setLang('en')}
          className={
            lang === 'en'
              ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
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
              ? 'min-h-[30px] cursor-pointer rounded-full bg-white px-2.5 text-xs font-semibold text-[#2A468E] shadow-[0_1px_2px_rgba(22,35,71,0.06)] transition-colors'
              : 'min-h-[30px] cursor-pointer rounded-full px-2.5 text-xs font-semibold text-[#4A5878] transition-colors hover:text-[#162347]'
          }
        >
          {t('বাংলা', 'বাংলা')}
        </button>
      </div>
    </div>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  if (off) {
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
        aria-hidden="true"
      >
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <path d="m1 1 22 22" />
      </svg>
    );
  }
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
      aria-hidden="true"
    >
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : '/';
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!email.trim() || !password) {
      setError(
        t(
          'ইমেইল আর পাসওয়ার্ড দুটোই দিন।',
          'Enter both your email and password.',
        ),
      );
      return;
    }

    setSubmitting(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSubmitting(false);

    if (authError) {
      setError(
        t(
          'ইমেইল বা পাসওয়ার্ড আমাদের তথ্যের সাথে মেলেনি। ক্যাপস লক দেখুন বা পাসওয়ার্ড রিসেট করুন।',
          'The email or password does not match our records. Check caps lock or reset your password.',
        ),
      );
      return;
    }

    navigate(safeRedirect, { replace: true });
  }

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-8"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <AuthTopBar />

        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
            {t('আপনার বিল্ডিং ডেস্কে সাইন ইন করুন', 'Sign in to your building desk')}
          </h1>
          <p className="text-xs text-[#4A5878]">
            {t(
              'মালিক, ম্যানেজার বা কেয়ারটেকারের ইমেইল ও পাসওয়ার্ড দিন।',
              'Enter your owner, manager, or caretaker email and password.',
            )}
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-1.5 rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-3 text-sm text-[#C92A2A]"
          >
            <p className="font-semibold">{t('লগ ইন করা যায়নি', 'Could not log in')}</p>
            <p className="text-xs leading-relaxed">{error}</p>
            <p className="text-xs text-[#4A5878]">
              <Link
                to="/forgot-password"
                className="font-semibold text-[#2A468E] hover:text-[#1E3570]"
              >
                {t('পাসওয়ার্ড রিসেট করুন →', 'Reset your password →')}
              </Link>
            </p>
          </div>
        ) : null}

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <Input
            label={t('ইমেইল ঠিকানা', 'Email address')}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
          />

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="text-sm font-semibold text-[#162347]"
              >
                {t('পাসওয়ার্ড', 'Password')}
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-[#2A468E] transition-colors hover:text-[#1E3570]"
              >
                {t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="********"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError(null);
                }}
                className="min-h-[44px] flex-1 rounded-[8px] border border-border-strong bg-white px-3.5 py-2.5 text-sm text-[#162347] shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors placeholder:text-ink-faint hover:border-[#4B9CC2] focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE] sm:text-base"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword
                    ? t('পাসওয়ার্ড লুকান', 'Hide password')
                    : t('পাসওয়ার্ড দেখান', 'Show password')
                }
                aria-pressed={showPassword}
                className="min-h-[44px] px-3"
              >
                <EyeIcon off={showPassword} />
              </Button>
            </div>
          </div>

          <Button type="submit" fullWidth disabled={submitting} className="mt-1">
            {submitting ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
                  aria-hidden="true"
                />
                {t('সাইন ইন হচ্ছে…', 'Signing in…')}
              </>
            ) : (
              t('সাইন ইন করুন', 'Sign in')
            )}
          </Button>
        </form>

        <div className="flex flex-col gap-3 border-t border-[rgba(22,35,71,0.11)] pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#4A5878]">
              {t('নতুন বাড়িওয়ালা?', 'New landlord?')}
            </span>
            <Link
              to={
                redirectParam
                  ? `/signup?redirect=${encodeURIComponent(redirectParam)}`
                  : '/signup'
              }
              className={buttonClass({ variant: 'secondary', size: 'sm' })}
            >
              {t('অ্যাকাউন্ট খুলুন', 'Create account')}
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#4A5878]">
            <Link
              to="/welcome"
              className="transition-colors hover:text-[#2A468E]"
            >
              {t('← রেন্টফ্লো মূল পাতায় ফিরুন', '← Back to RentFlow overview')}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
