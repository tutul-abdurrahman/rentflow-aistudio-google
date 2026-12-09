import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Button, { buttonClass } from '../components/Button';
import Input from '../components/Input';
import { useI18n, type I18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';

/**
 * 05 — নতুন অ্যাকাউন্ট (bare shell, Cobalt-Ivory Design System).
 * Email + password signup with 6-digit OTP verification via Supabase Auth.
 */

const OTP_LENGTH = 6;

function otpLabels(t: I18n['t']): string[] {
  return [
    t('ওটিপি প্রথম সংখ্যা', 'OTP first digit'),
    t('ওটিপি দ্বিতীয় সংখ্যা', 'OTP second digit'),
    t('ওটিপি তৃতীয় সংখ্যা', 'OTP third digit'),
    t('ওটিপি চতুর্থ সংখ্যা', 'OTP fourth digit'),
    t('ওটিপি পঞ্চম সংখ্যা', 'OTP fifth digit'),
    t('ওটিপি ষষ্ঠ সংখ্যা', 'OTP sixth digit'),
  ];
}

function authErrorMessage(message: string, t: I18n['t']): string {
  const lower = message.toLowerCase();
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return t(
      'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
      'Too many attempts. Please try again in a few minutes.',
    );
  }
  if (lower.includes('already') || lower.includes('registered')) {
    return t(
      'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। লগ ইন করুন।',
      'An account already exists with this email. Log in instead.',
    );
  }
  if (lower.includes('password')) {
    return t(
      'পাসওয়ার্ড দুর্বল। অন্তত ৬ অক্ষরের পাসওয়ার্ড দিন।',
      'The password is too weak. Use at least 6 characters.',
    );
  }
  if (lower.includes('email')) {
    return t('ইমেইল ঠিকানা সঠিক নয়।', 'The email address is not valid.');
  }
  return t(
    'কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।',
    'Something went wrong. Please try again.',
  );
}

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

export default function Signup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const { t, fmt } = useI18n();
  const otpLabelList = otpLabels(t);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [otp, setOtp] = useState<string[]>(() => Array(OTP_LENGTH).fill(''));
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendNote, setResendNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  function focusOtp(index: number) {
    requestAnimationFrame(() => otpRefs.current[index]?.focus());
  }

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!email.trim()) {
      setFormError(t('ইমেইল দিন।', 'Enter your email.'));
      return;
    }
    if (password.length < 6) {
      setFormError(
        t('অন্তত ৬টি অক্ষরের পাসওয়ার্ড দিন।', 'Use a password of at least 6 characters.'),
      );
      return;
    }
    if (password !== confirm) {
      setFormError(
        t(
          'দুটো পাসওয়ার্ড এক নয়, আবার লিখুন।',
          'The two passwords do not match. Type them again.',
        ),
      );
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    setSubmitting(false);

    if (error) {
      setFormError(authErrorMessage(error.message, t));
      return;
    }
    if (data.session) {
      if (safeRedirect) {
        navigate(safeRedirect, { replace: true });
        return;
      }
      setStep(3);
      return;
    }
    setStep(2);
    focusOtp(0);
  }

  function handleOtpChange(index: number, event: ChangeEvent<HTMLInputElement>) {
    const digits = event.target.value.replace(/[^\d]/g, '');
    setOtpError(null);
    setResendNote(false);
    if (!digits) {
      setOtp((prev) => prev.map((value, i) => (i === index ? '' : value)));
      return;
    }
    if (digits.length > 1) {
      const next = [...otp];
      for (let i = 0; i < OTP_LENGTH; i += 1) {
        next[i] = digits[i] ?? next[i];
      }
      setOtp(next);
      focusOtp(Math.min(digits.length, OTP_LENGTH - 1));
      return;
    }
    setOtp((prev) => prev.map((value, i) => (i === index ? digits : value)));
    if (index < OTP_LENGTH - 1) focusOtp(index + 1);
  }

  function handleOtpKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !otp[index] && index > 0) {
      focusOtp(index - 1);
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const token = otp.join('');
    if (token.length !== OTP_LENGTH) {
      setOtpError(t('৬ সংখ্যার ওটিপি দিন।', 'Enter the 6-digit OTP.'));
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token,
      type: 'signup',
    });
    setSubmitting(false);
    if (error) {
      setOtpError(
        t(
          'ওটিপি মিলছে না বা মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।',
          'That 6-digit code did not match or expired. Try again or resend.',
        ),
      );
      return;
    }
    if (safeRedirect) {
      navigate(safeRedirect, { replace: true });
      return;
    }
    setStep(3);
  }

  async function handleResend() {
    setOtpError(null);
    setResendNote(false);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) {
      setOtpError(authErrorMessage(error.message, t));
      return;
    }
    setOtp(Array(OTP_LENGTH).fill(''));
    setResendNote(true);
    focusOtp(0);
  }

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-8"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[460px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <AuthTopBar />

        {step !== 3 ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-[4px] border border-[#D7DD7E] bg-[#C7CE5B] px-2.5 py-0.5 text-xs font-semibold text-[#162347]">
                {step === 1
                  ? t(
                      `ধাপ ${fmt.digits(1)} / ${fmt.digits(2)} · মালিকের তথ্য`,
                      'Step 1 of 2 · Owner details',
                    )
                  : t(
                      `ধাপ ${fmt.digits(2)} / ${fmt.digits(2)} · ইমেইল ওটিপি`,
                      'Step 2 of 2 · Email OTP',
                    )}
              </span>
              <span className="text-xs font-medium text-[#4A5878]">
                {step === 1 ? t('অ্যাকাউন্ট', 'Account') : t('যাচাই', 'Verify')}
              </span>
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <span
                className={`h-1 flex-1 rounded-full ${step >= 1 ? 'bg-[#2A468E]' : 'bg-[rgba(22,35,71,0.11)]'}`}
              />
              <span
                className={`h-1 flex-1 rounded-full ${step >= 2 ? 'bg-[#2A468E]' : 'bg-[rgba(22,35,71,0.11)]'}`}
              />
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
                {t('১–৩ রুম ৬ মাস ফ্রি দিয়ে শুরু করুন', 'Start with 3 rooms free for 6 months')}
              </h1>
              <p className="text-xs leading-relaxed text-[#4A5878]">
                {t(
                  '৪–৫০০ রুমের বাড়ির জন্য ১৪ দিনের সম্পূর্ণ ফ্রি ট্রায়াল—কোনো কার্ড লাগবে না। ইমেইলে ৬ সংখ্যার ওটিপি যাবে।',
                  'Building Per-Room (4–500 rooms) includes a 14-day full trial. No card required. We will send a 6-digit OTP to your email.',
                )}
              </p>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSendOtp} noValidate>
              <Input
                label={t('ইমেইল ঠিকানা', 'Email address')}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (formError) setFormError(null);
                }}
              />

              <div>
                <label
                  htmlFor="signup-pass"
                  className="mb-1.5 block text-sm font-semibold text-[#162347]"
                >
                  {t('পাসওয়ার্ড তৈরি করুন', 'Create password')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="signup-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="********"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="min-h-[44px] flex-1 rounded-[8px] border border-border-strong bg-white px-3.5 py-2.5 text-sm text-[#162347] shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors placeholder:text-ink-faint hover:border-[#4B9CC2] focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE] sm:text-base"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={t('পাসওয়ার্ড দেখান/লুকান', 'Show/hide password')}
                    aria-pressed={showPassword}
                    className="min-h-[44px] px-3"
                  >
                    <EyeIcon off={showPassword} />
                  </Button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-pass-2"
                  className="mb-1.5 block text-sm font-semibold text-[#162347]"
                >
                  {t('পাসওয়ার্ড আবার দিন', 'Repeat password')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="signup-pass-2"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="********"
                    value={confirm}
                    onChange={(event) => {
                      setConfirm(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="min-h-[44px] flex-1 rounded-[8px] border border-border-strong bg-white px-3.5 py-2.5 text-sm text-[#162347] shadow-[0_1px_2px_rgba(22,35,71,0.03)] transition-colors placeholder:text-ink-faint hover:border-[#4B9CC2] focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE] sm:text-base"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowConfirm((value) => !value)}
                    aria-label={t('পাসওয়ার্ড দেখান/লুকান', 'Show/hide password')}
                    aria-pressed={showConfirm}
                    className="min-h-[44px] px-3"
                  >
                    <EyeIcon off={showConfirm} />
                  </Button>
                </div>
                <p className="mt-1.5 text-xs text-[#4A5878]">
                  {t('অন্তত ৬ অক্ষরের হতে হবে।', 'At least 6 characters.')}
                </p>
              </div>

              {formError ? (
                <div
                  role="alert"
                  className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#C92A2A]"
                >
                  {formError}
                </div>
              ) : null}

              <Button type="submit" fullWidth disabled={submitting}>
                {submitting
                  ? t('ওটিপি পাঠানো হচ্ছে…', 'Sending verification code…')
                  : t('৬ সংখ্যার ওটিপি পাঠান', 'Send 6-digit verification code')}
              </Button>
            </form>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
                {t('আপনার ইমেইলের কোড লিখুন', 'Check your email for the code')}
              </h1>
              <p className="text-xs text-[#4A5878]">
                {t('আমরা ৬ সংখ্যার ওটিপি পাঠিয়েছি:', 'We sent a 6-digit OTP to')}{' '}
                <strong className="font-mono text-[#162347]">{email.trim()}</strong>
              </p>
            </div>

            {otpError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#C92A2A]"
              >
                {otpError}
              </div>
            ) : null}

            <form className="flex flex-col gap-4" onSubmit={handleVerify} noValidate>
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-[#162347]">
                  {t('৬ সংখ্যার যাচাই কোড', '6-digit verification code')}
                </span>
                <div className="grid grid-cols-6 gap-2">
                  {otp.map((value, index) => (
                    <input
                      key={`otp-${index}`}
                      ref={(element) => {
                        otpRefs.current[index] = element;
                      }}
                      value={value}
                      onChange={(event) => handleOtpChange(index, event)}
                      onKeyDown={(event) => handleOtpKeyDown(index, event)}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={OTP_LENGTH}
                      aria-label={otpLabelList[index]}
                      aria-invalid={otpError ? true : undefined}
                      className={`h-12 w-full rounded-[8px] border bg-white text-center font-mono text-lg font-bold tabular-nums text-[#162347] transition-colors focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE] ${
                        otpError ? 'border-[#DC2626] bg-[#FEF2F2]' : 'border-border-strong'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <Button type="submit" fullWidth disabled={submitting}>
                {submitting
                  ? t('যাচাই হচ্ছে…', 'Verifying…')
                  : t('যাচাই করে বাড়ি সেটআপ করুন →', 'Verify & Set Up Building →')}
              </Button>

              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStep(1);
                    setOtpError(null);
                  }}
                >
                  {t('← ইমেইল বদলান', '← Edit email')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleResend}
                >
                  {t('আবার ওটিপি পাঠান', 'Resend code')}
                </Button>
              </div>

              {resendNote ? (
                <p className="text-center text-xs font-semibold text-[#047857]">
                  {t('নতুন ওটিপি পাঠানো হয়েছে।', 'A new OTP has been sent.')}
                </p>
              ) : null}
            </form>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="flex flex-col items-center gap-3 py-2 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]">
              <svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <h1 className="font-display text-xl font-bold text-[#162347]">
              {t('অ্যাকাউন্ট তৈরি হয়েছে', 'Account created')}
            </h1>
            <p className="text-sm text-[#4A5878]">
              {t(
                'স্বাগতম! এক মিনিটেই আপনার বাড়ি ও ইউটিলিটি নিয়ম সেটআপ করে নিন।',
                'Welcome! Set up your building and utility rules in a minute.',
              )}
            </p>
            <Button
              fullWidth
              className="mt-2"
              onClick={() => navigate(safeRedirect ?? '/onboarding')}
            >
              {safeRedirect
                ? t('এগিয়ে যান →', 'Continue →')
                : t('বাড়ি সেটআপ শুরু করুন →', 'Start building setup →')}
            </Button>
          </section>
        ) : null}

        <div className="flex items-center justify-between gap-2 border-t border-[rgba(22,35,71,0.11)] pt-4">
          <span className="text-xs text-[#4A5878]">
            {t('আগে থেকেই অ্যাকাউন্ট আছে?', 'Already have an account?')}
          </span>
          <Link
            to={
              redirectParam
                ? `/login?redirect=${encodeURIComponent(redirectParam)}`
                : '/login'
            }
            className={buttonClass({ variant: 'secondary', size: 'sm' })}
          >
            {t('লগ ইন করুন', 'Sign in')}
          </Link>
        </div>
      </div>
    </main>
  );
}
