import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRepository } from '../app/repository';
import ErrorState, { loadErrorCopy } from '../components/ErrorState';
import Input from '../components/Input';
import PageHeader from '../components/PageHeader';
import Sheet from '../components/Sheet';
import { signOut } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { asciiDigits } from '../lib/format';

/**
 * Screen 32 — প্রোফাইল (design-output/screens/32-profile.html).
 *
 * Owner name/phone come from getProperty(); email comes from the Supabase
 * session. Password change follows handoff §8: OTP is required, so the flow is
 * email → 'ওটিপি পাঠান' (signInWithOtp) → token (verifyOtp) → new password
 * (updateUser). The canvas designs the OTP step against the owner's phone; the
 * brief locks the email channel, so only that copy is adapted.
 *
 * Security: the email is BOUND to the signed-in account. It is read once on
 * mount (supabase.auth.getUser()), shown read-only, and every OTP call uses
 * that address with shouldCreateUser:false — the flow can never create an
 * account and never codes a stranger's address. verifyOtp replaces the
 * browser session, so changePasswordForOwner re-reads the session before it
 * writes and refuses (signs the session out) unless the session's email is
 * still the one captured at mount.
 *
 * Warning: never fire the OTP during automated checks — the free SMTP tier is
 * limited to ~2 emails/hour.
 */

type PwStep = 'request' | 'verify' | 'password' | 'done';

/**
 * The slice of the Supabase auth client the password flow needs. It is kept
 * narrow on purpose: the password write happens in exactly one place and
 * that place has to be checkable on its own.
 */
export interface PasswordAuthClient {
  getUser: () => Promise<{
    data: { user: { email?: string | null } | null } | null;
    error: unknown;
  }>;
  updateUser: (attributes: { password: string }) => Promise<{ error: unknown }>;
}

/** Email comparison — case and surrounding spaces never matter here. */
export function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Change the password ONLY while the live session is still the account the
 * screen was opened with.
 *
 * `verifyOtp` signs the browser into the verified account, so the session
 * can be swapped between mount and this call. On a swapped session the
 * plain `updateUser` would change a STRANGER's password, and because RLS
 * keys on `owner_id = auth.uid()`, every later write would land in that
 * other account's property.
 *
 * The check below is the backstop: no session, a failed lookup or a
 * different email all mean "not the owner" — and then NO password is
 * written at all. The caller signs the session out and tells the owner.
 */
export async function changePasswordForOwner(
  auth: PasswordAuthClient,
  expectedEmail: string,
  password: string,
): Promise<
  { ok: true } | { ok: false; reason: 'session-changed' | 'update-failed' }
> {
  const { data, error } = await auth.getUser();
  const currentEmail = data?.user?.email ?? '';
  if (error || !currentEmail || !sameEmail(currentEmail, expectedEmail)) {
    return { ok: false, reason: 'session-changed' };
  }
  const { error: updateError } = await auth.updateUser({ password });
  if (updateError) return { ok: false, reason: 'update-failed' };
  return { ok: true };
}

const SECTION = 'mt-4 rounded-[12px] border border-border bg-surface-raised p-4 sm:p-5 shadow-[0_2px_6px_rgba(22,35,71,0.04)]';

function PasswordIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export default function Profile() {
  const repo = useRepository();
  const navigate = useNavigate();
  const { lang, setLang, t, fmt } = useI18n();

  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [infoSaved, setInfoSaved] = useState(false);
  const [infoError, setInfoError] = useState<string | undefined>();
  const [savingInfo, setSavingInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // password change
  const [pwStep, setPwStep] = useState<PwStep>('request');
  // The signed-in account's email, read once on mount. It is NEVER typed
  // into the form: the OTP is always sent to this address and the password
  // is only ever written while the live session still belongs to it.
  const [sessionEmail, setSessionEmail] = useState('');
  const [otp, setOtp] = useState<string[]>(Array.from({ length: 6 }, () => ''));
  const [otpError, setOtpError] = useState<string | undefined>();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMessage, setPwMessage] = useState<string | undefined>();
  const [pwError, setPwError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // ui-only preferences (no persistence surface in the foundation)
  // language: the profile toggle drives the app-wide provider (bn | en)
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    setLoading(true);
    (async () => {
      const [property, { data }] = await Promise.all([
        repo.getProperty(),
        supabase.auth.getUser(),
      ]);
      if (!alive) return;
      setOwnerName(property.ownerName);
      setOwnerPhone(property.ownerPhone);
      const email = data.user?.email ?? '';
      setAuthEmail(email);
      setSessionEmail(email);
    })()
      .catch(() => {
        if (alive) setLoadError(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [repo, reloadKey]);

  const saveInfo = async () => {
    setSavingInfo(true);
    setInfoSaved(false);
    setInfoError(undefined);
    try {
      await repo.updateProperty({ ownerName, ownerPhone });
      setInfoSaved(true);
    } catch {
      setInfoError(
        t('সেভ করা যায়নি। আবার চেষ্টা করুন।', 'Could not save. Please try again.'),
      );
    } finally {
      setSavingInfo(false);
    }
  };

  const sendOtp = async () => {
    if (!sessionEmail.trim()) {
      setPwError(t('ইমেইল লিখুন।', 'Enter your email.'));
      return;
    }
    setBusy(true);
    setPwError(undefined);
    setPwMessage(undefined);
    try {
      // The session email only — never a typed one — and never a signup:
      // shouldCreateUser:false keeps this field from creating auth users.
      const { error } = await supabase.auth.signInWithOtp({
        email: sessionEmail.trim(),
        options: { shouldCreateUser: false },
      });
      if (error) {
        setPwError(t('ওটিপি পাঠানো যায়নি। আবার চেষ্টা করুন।', 'Could not send the OTP. Try again.'));
        return;
      }
      setOtp(Array.from({ length: 6 }, () => ''));
      setOtpError(undefined);
      setPwStep('verify');
      requestAnimationFrame(() => otpRefs.current[0]?.focus());
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    const token = otp.join('');
    if (token.length !== 6) {
      setOtpError(t('৬ সংখ্যার ওটিপি দিন।', 'Enter the 6-digit OTP.'));
      return;
    }
    setBusy(true);
    setOtpError(undefined);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: sessionEmail.trim(),
        token,
        type: 'email',
      });
      if (error) {
        setOtpError(t('ওটিপি মেলেনি বা মেয়াদ শেষ হয়েছে।', 'The OTP does not match or has expired.'));
        return;
      }
      setPwStep('password');
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    setBusy(true);
    setOtpError(undefined);
    try {
      // Same rules as the first send: the session email, no user creation.
      const { error } = await supabase.auth.signInWithOtp({
        email: sessionEmail.trim(),
        options: { shouldCreateUser: false },
      });
      if (error) {
        setOtpError(t('আবার পাঠানো যায়নি।', 'Could not send it again.'));
        return;
      }
      setOtp(Array.from({ length: 6 }, () => ''));
      setPwMessage(t('নতুন ওটিপি পাঠানো হয়েছে।', 'A new OTP has been sent.'));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (newPassword.length < 6) {
      setPwError(t('কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।', 'Enter a new password with at least 6 characters.'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t('দুই জায়গায় একই পাসওয়ার্ড লিখুন।', 'Enter the same password in both fields.'));
      return;
    }
    setBusy(true);
    setPwError(undefined);
    try {
      const result = await changePasswordForOwner(
        supabase.auth,
        sessionEmail,
        newPassword,
      );
      if (!result.ok) {
        if (result.reason === 'session-changed') {
          // The session is not the owner's any more — drop it, clear the
          // form and let the owner know. No password is written.
          await supabase.auth.signOut();
          setPwStep('request');
          setOtp(Array.from({ length: 6 }, () => ''));
          setOtpError(undefined);
          setNewPassword('');
          setConfirmPassword('');
          setPwMessage(undefined);
          setPwError(
            t(
              'সেশন পরিবর্তিত হয়েছে। পাসওয়ার্ড বদলানো হয়নি — আবার লগ ইন করুন।',
              'The session changed, so the password was not changed. Please sign in again.',
            ),
          );
          return;
        }
        setPwError(t('পাসওয়ার্ড বদলানো যায়নি। আবার চেষ্টা করুন।', 'Could not change the password. Try again.'));
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPwStep('done');
      setPwMessage(t('পাসওয়ার্ড বদলানো হয়েছে।', 'The password has been changed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const digit = asciiDigits(raw).replace(/\D/g, '').slice(-1);
    setOtp((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    setOtpError(undefined);
    if (digit && index < otpRefs.current.length - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, key: string) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const confirmLogout = async () => {
    setSigningOut(true);
    try {
      await signOut(navigate);
    } finally {
      setSigningOut(false);
      setLogoutOpen(false);
    }
  };

  if (loadError) {
    return (
      <>
        <PageHeader
          title={t('প্রোফাইল', 'Profile')}
          backTo="/more"
          backLabel={t('পেছনে', 'Back')}
        />
        <div className="mt-4 w-full">
          <ErrorState
            {...loadErrorCopy(t)}
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        </div>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <PageHeader
          title={t('প্রোফাইল', 'Profile')}
          backTo="/more"
          backLabel={t('পেছনে', 'Back')}
        />
        <div
          className="mt-4 w-full"
          aria-busy="true"
          aria-label={t('লোড হচ্ছে', 'Loading')}
        >
          <div
            className="rounded-card border border-border bg-surface-raised px-5 py-4"
            aria-hidden="true"
          >
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-3 h-10 w-full rounded-input" />
            <div className="skeleton mt-3 h-10 w-full rounded-input" />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('প্রোফাইল', 'Profile')} backTo="/more" backLabel={t('পেছনে', 'Back')} />

      <div className="w-full">
        {/* profile header */}
        <div className="mt-4 flex flex-col items-center text-center md:mt-6">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#EBF0FA] text-3xl font-bold text-[#2A468E] ring-1 ring-[#2A468E]/15">
            {ownerName ? ownerName.charAt(0) : 'র'}
          </span>
          <h1 className="font-display mt-3 text-xl font-bold text-ink">{ownerName || '—'}</h1>
          <p className="text-sm font-medium text-ink-muted">{t('মালিক', 'Owner')}</p>
          <p className="text-xs text-ink-faint tabular-nums">{ownerPhone ? fmt.phone(ownerPhone) : '—'}</p>
        </div>

        {/* প্রোফাইল তথ্য */}
        <section className={SECTION} aria-label={t('প্রোফাইল তথ্য', 'Profile details')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('প্রোফাইল তথ্য', 'Profile details')}</h2>
          <div className="mt-4 space-y-4">
            <Input
              label={t('নাম', 'Name')}
              type="text"
              value={ownerName}
              onChange={(event) => {
                setInfoSaved(false);
                setOwnerName(event.target.value);
              }}
            />
            <Input
              label={t('মোবাইল', 'Mobile')}
              type="tel"
              inputMode="numeric"
              className="tabular-nums"
              value={ownerPhone}
              onChange={(event) => {
                setInfoSaved(false);
                setOwnerPhone(event.target.value);
              }}
            />
            <Input
              label={t('ইমেইল (ইচ্ছা হলে)', 'Email (optional)')}
              type="email"
              value={authEmail}
              readOnly
              helper={t(
                'অ্যাকাউন্টের ইমেইল — এখান থেকে বদলানো যাবে না।',
                'Your account email — it cannot be changed here.',
              )}
            />
            <button
              type="button"
              onClick={saveInfo}
              disabled={savingInfo}
              className="inline-flex w-full min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white shadow-[0_1px_2px_rgba(22,35,71,0.12)] transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 sm:w-auto"
            >
              {t('সেভ করুন', 'Save')}
            </button>
            {infoSaved ? <p className="text-xs font-semibold text-[#047857]">{t('সেভ হয়েছে।', 'Saved.')}</p> : null}
            {infoError ? <p className="text-xs font-semibold text-[#C92A2A]">{infoError}</p> : null}
          </div>
        </section>

        {/* পাসওয়ার্ড পরিবর্তন */}
        <section className={SECTION} aria-label={t('পাসওয়ার্ড পরিবর্তন', 'Change password')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('পাসওয়ার্ড পরিবর্তন', 'Change password')}</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="pw-email" className="mb-1.5 block text-sm font-semibold text-ink">
                {t('ইমেইল', 'Email')}
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  id="pw-email"
                  type="email"
                  inputMode="email"
                  value={sessionEmail}
                  readOnly
                  className="w-full min-h-[44px] cursor-default select-text rounded-[8px] border border-border-strong bg-surface-raised px-3.5 py-2.5 text-sm sm:text-base text-ink transition-colors placeholder:text-ink-faint focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE]"
                />
                <button
                  type="button"
                  onClick={sendOtp}
                  disabled={busy || !sessionEmail}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90"
                >
                  {t('ওটিপি পাঠান', 'Send OTP')}
                </button>
              </div>
              {sessionEmail ? null : (
                <p className="mt-1.5 text-xs font-semibold text-[#C92A2A]">
                  {t(
                    'অ্যাকাউন্টের ইমেইল পাওয়া যায়নি। আবার লগ ইন করুন।',
                    'Your account email could not be read. Please sign in again.',
                  )}
                </p>
              )}
              <p className="mt-1.5 text-xs text-ink-faint">
                {t('ওটিপি ছাড়া পাসওয়ার্ড বদলাবে না।', 'The password cannot be changed without an OTP.')}
              </p>
            </div>

            {pwStep !== 'request' ? (
              <div className="border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-ink">{t('ওটিপি দিন', 'Enter the OTP')}</h3>
                <p className="mt-1 text-sm text-ink-muted">
                  <span className="font-semibold text-ink">{sessionEmail}</span>{' '}
                  {t(
                    'ইমেইলে পাঠানো ৬ সংখ্যার ওটিপি লিখুন।',
                    '— enter the 6-digit OTP sent to this address.',
                  )}
                </p>

                <div className="mt-4 grid grid-cols-6 gap-2">
                  {otp.map((digit, index) => (
                    <input
                      key={index}
                      ref={(node) => {
                        otpRefs.current[index] = node;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      disabled={pwStep !== 'verify'}
                      onChange={(event) => handleOtpChange(index, event.target.value)}
                      onKeyDown={(event) => handleOtpKeyDown(index, event.key)}
                      aria-label={`${t('ওটিপি', 'OTP')} ${fmt.digits(String(index + 1))} ${t('নম্বর সংখ্যা', 'digit')}`}
                      className={`w-full min-h-[44px] rounded-[8px] border bg-surface-raised py-2.5 text-center text-sm sm:text-base font-semibold text-ink tabular-nums transition-colors focus:border-[#2A468E] focus:outline-none focus:ring-3 focus:ring-[#C2D1EE] ${
                        otpError ? 'border-[#DC2626] bg-[#FEF2F2]' : 'border-border-strong'
                      }`}
                    />
                  ))}
                </div>

                {otpError ? <p className="mt-2 text-xs font-semibold text-[#C92A2A]">{otpError}</p> : null}

                {pwStep === 'verify' ? (
                  <>
                    <button
                      type="button"
                      onClick={verifyOtp}
                      disabled={busy}
                      className="mt-4 inline-flex w-full min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 sm:w-auto"
                    >
                      {t('ওটিপি যাচাই করুন', 'Verify OTP')}
                    </button>
                    <p className="mt-3 text-center text-sm text-ink-muted">
                      {t('ওটিপি পাননি?', 'Didn’t get the OTP?')}{' '}
                      <button
                        type="button"
                        onClick={resendOtp}
                        disabled={busy}
                        className="cursor-pointer font-semibold text-[#2A468E] transition-colors hover:text-[#1E3570]"
                      >
                        {t('আবার পাঠান', 'Resend')}
                      </button>
                    </p>
                  </>
                ) : null}

                {pwStep === 'password' || pwStep === 'done' ? (
                  <div className="mt-4 space-y-4">
                    {pwStep === 'password' ? (
                      <>
                        <Input
                          label={t('নতুন পাসওয়ার্ড', 'New password')}
                          type="password"
                          placeholder={t('নতুন পাসওয়ার্ড দিন', 'Enter a new password')}
                          value={newPassword}
                          onChange={(event) => {
                            setPwError(undefined);
                            setNewPassword(event.target.value);
                          }}
                        />
                        <Input
                          label={t('নতুন পাসওয়ার্ড আবার দিন', 'Enter the new password again')}
                          type="password"
                          placeholder={t('নতুন পাসওয়ার্ড আবার লিখুন', 'Enter the new password again')}
                          value={confirmPassword}
                          onChange={(event) => {
                            setPwError(undefined);
                            setConfirmPassword(event.target.value);
                          }}
                        />
                        <button
                          type="button"
                          onClick={changePassword}
                          disabled={busy}
                          className="inline-flex w-full min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#2A468E] bg-[#2A468E] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:border-[#1E3570] hover:bg-[#1E3570] active:bg-[#192B5C] disabled:border-transparent disabled:bg-[#93A3CC] disabled:text-white/90 sm:w-auto"
                        >
                          {t('পাসওয়ার্ড বদলান', 'Change password')}
                        </button>
                      </>
                    ) : (
                      <p className="flex items-center gap-2 text-sm font-semibold text-[#047857]">
                        <PasswordIcon size={18} />
                        {t('পাসওয়ার্ড বদলানো হয়েছে।', 'The password has been changed.')}
                      </p>
                    )}
                  </div>
                ) : null}

                {pwMessage ? (
                  <p className="mt-3 text-center text-sm font-semibold text-[#047857]">{pwMessage}</p>
                ) : null}
              </div>
            ) : null}

            {pwError ? <p className="text-xs font-semibold text-[#C92A2A]">{pwError}</p> : null}
          </div>
        </section>

        {/* ভাষা */}
        <section className={SECTION} aria-label={t('ভাষা', 'Language')}>
          <h2 className="font-display text-base font-semibold text-ink">{t('ভাষা', 'Language')}</h2>
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-[8px] border border-border bg-surface-soft p-1">
            <button
              type="button"
              aria-pressed={lang === 'bn'}
              onClick={() => {
                setLang('bn');
                repo.updateProfileLanguage('bn').catch(() => {});
              }}
              className={
                lang === 'bn'
                  ? 'cursor-pointer rounded-[6px] bg-[#2A468E] px-4 py-2 text-sm font-semibold text-white shadow-sm'
                  : 'cursor-pointer rounded-[6px] px-4 py-2 text-sm font-medium text-ink-muted hover:text-[#2A468E]'
              }
            >
              বাংলা
            </button>
            <button
              type="button"
              aria-pressed={lang === 'en'}
              onClick={() => {
                setLang('en');
                repo.updateProfileLanguage('en').catch(() => {});
              }}
              className={
                lang === 'en'
                  ? 'cursor-pointer rounded-[6px] bg-[#2A468E] px-4 py-2 text-sm font-semibold text-white shadow-sm'
                  : 'cursor-pointer rounded-[6px] px-4 py-2 text-sm font-medium text-ink-muted hover:text-[#2A468E]'
              }
            >
              English
            </button>
          </div>
        </section>

        {/* লগআউট */}
        <section className="mt-4">
          <div className="rounded-[12px] border border-border bg-surface-raised shadow-[0_2px_6px_rgba(22,35,71,0.04)]">
            <button
              type="button"
              onClick={() => setLogoutOpen(true)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-4 py-3.5 text-left transition-colors hover:bg-[#FEF2F2]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="M16 17l5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[#C92A2A]">{t('লগআউট', 'Log out')}</span>
                <span className="block truncate text-xs text-ink-muted">
                  {t('এই অ্যাকাউন্ট থেকে বের হন', 'Sign out of this account')}
                </span>
              </span>
              <svg
                className="shrink-0 text-ink-faint"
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
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </section>
      </div>

      <Sheet
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        ariaLabel={t('লগআউট নিশ্চিত করুন', 'Confirm log out')}
      >
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C92A2A]">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              {t('সত্যিই লগআউট করবেন?', 'Do you really want to log out?')}
            </h2>
            <p className="text-sm text-ink-muted">
              {t(
                'সব তথ্য থেকে যাবে — আবার লগ ইন করলেই সব ফিরে পাবেন।',
                'All your data stays — log in again and everything will be back.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setLogoutOpen(false)}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[#8CC3DD] bg-[#EBF0FA] px-5 py-2.5 text-sm sm:text-base font-semibold text-[#2A468E] transition-colors hover:border-[#4B9CC2] hover:bg-[#DCE6F7]"
          >
            {t('বাতিল', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={confirmLogout}
            disabled={signingOut}
            className="inline-flex flex-1 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#C92A2A] px-5 py-2.5 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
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
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            {t('লগআউট', 'Log out')}
          </button>
        </div>
      </Sheet>
    </>
  );
}
