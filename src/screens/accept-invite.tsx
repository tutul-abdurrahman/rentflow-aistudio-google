import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button, { buttonClass } from '../components/Button';
import { useI18n, type I18n } from '../lib/i18n';
import { supabase, supabaseConfigured } from '../lib/supabase';

function mapInviteError(message: string, t: I18n['t']): string {
  if (message.includes('EMAIL_MISMATCH')) {
    return t(
      'এই ইনভাইটটি অন্য ইমেইলের জন্য পাঠানো হয়েছে। সঠিক ইমেইল দিয়ে লগ ইন করুন।',
      'This invite was sent to a different email address. Log in with the invited email.',
    );
  }
  if (message.includes('INVITE_EXPIRED')) {
    return t(
      'এই ইনভাইটের মেয়াদ শেষ হয়ে গেছে। মালিককে নতুন ইনভাইট পাঠাতে বলুন।',
      'This invite has expired. Ask the property owner to send a new invite.',
    );
  }
  if (message.includes('INVITE_NOT_PENDING')) {
    return t(
      'এই ইনভাইটটি আগেই ব্যবহার বা বাতিল করা হয়েছে।',
      'This invite has already been accepted or revoked.',
    );
  }
  if (message.includes('INVITE_NOT_FOUND')) {
    return t(
      'ইনভাইট লিংকটি সঠিক নয় বা পাওয়া যায়নি।',
      'This invite link is invalid or could not be found.',
    );
  }
  return t(
    'ইনভাইট গ্রহণ করা যায়নি। আবার চেষ্টা করুন।',
    'Could not accept the invite. Please try again.',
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

export default function AcceptInvite() {
  const { token = '' } = useParams<{ token: string }>();
  const repo = useRepository();
  const navigate = useNavigate();
  const { t } = useI18n();

  const [checkingSession, setCheckingSession] = useState(true);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!supabaseConfigured) {
      setIsSignedIn(true);
      setSignedInEmail('owner@rentflow.local');
      setCheckingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setIsSignedIn(Boolean(data.session));
      setSignedInEmail(data.session?.user?.email ?? null);
      setCheckingSession(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setIsSignedIn(Boolean(session));
      setSignedInEmail(session?.user?.email ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleAccept() {
    if (!token || accepting) return;
    setAccepting(true);
    setError(null);
    try {
      const propertyId = await repo.acceptInvite(token);
      repo.setActivePropertyId(propertyId);
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(mapInviteError(msg, t));
    } finally {
      setAccepting(false);
    }
  }

  const redirectTarget = encodeURIComponent(`/invite/${token}`);

  if (checkingSession) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-[#F8FBE2]"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-[#C8CFE0] border-t-[#2A468E]"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-12"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[480px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <AuthTopBar />

        <div className="flex flex-col gap-2">
          <span className="inline-flex w-fit items-center rounded-full border border-[#8CC3DD] bg-[#E9F5FA] px-3 py-1 text-xs font-bold text-[#1A6588]">
            {t('টিম ইনভাইটেশন', 'Team Invitation')}
          </span>
          <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
            {t('প্রপার্টি টিমে যোগ দিন', 'Join the property team')}
          </h1>
          <p className="text-sm leading-relaxed text-[#4A5878]">
            {!isSignedIn
              ? t(
                  'এই প্রপার্টির টিমে যোগ দিতে আপনার অ্যাকাউন্টে লগ ইন করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।',
                  'Log in or create an account to accept this property team invitation.',
                )
              : t(
                  'আপনাকে একটি প্রপার্টি টিমে মিটার, বিল ও ভাড়া পরিচালনার জন্য আমন্ত্রণ জানানো হয়েছে।',
                  'You have been invited to join a property team to manage meters, bills, and rent collection.',
                )}
          </p>
        </div>

        <div className="flex flex-col gap-2 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] p-4">
          {signedInEmail ? (
            <p className="text-xs text-[#4A5878]">
              {t('সাইন ইন করা ইমেইল:', 'Signed in as:')}{' '}
              <strong className="font-mono text-[#162347]">{signedInEmail}</strong>
            </p>
          ) : null}
          <p className="text-xs leading-relaxed text-[#4A5878]">
            {t(
              'সুবিধাসমূহ: মিটার রিডিং, বিল প্রিভিউ, ৬-স্লিপ A4 প্রিন্ট, ভাড়াটে ব্যবস্থাপনা ও ভাড়া আদায় (টিম ইনভাইট লিংক ৭ দিন পর্যন্ত সচল থাকে)।',
              'Includes role-based access to meter readings, bill preview, 6-up A4 print, tenant lifecycle, and rent collection (invite links remain valid for 7 days).',
            )}
          </p>
        </div>

        {!isSignedIn ? (
          <div className="flex flex-col gap-2.5">
            <Link
              to={`/login?redirect=${redirectTarget}`}
              className={buttonClass({ variant: 'primary', fullWidth: true })}
            >
              {t('সাইন ইন করুন', 'Sign in')}
            </Link>
            <Link
              to={`/signup?redirect=${redirectTarget}`}
              className={buttonClass({ variant: 'secondary', fullWidth: true })}
            >
              {t('নতুন অ্যাকাউন্ট খুলুন', 'Create account')}
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {error ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-3 text-left text-sm text-[#C92A2A]"
              >
                <strong className="block text-xs font-bold">
                  {t('ইনভাইট গ্রহণ করা যায়নি', 'Could not accept invite')}
                </strong>
                <span className="text-xs leading-relaxed">{error}</span>
              </div>
            ) : null}

            <Button
              fullWidth
              disabled={accepting || !token}
              onClick={() => void handleAccept()}
            >
              {accepting
                ? t('যোগদান হচ্ছে…', 'Joining…')
                : t('ইনভাইট গ্রহণ করে বিল্ডিং খুলুন →', 'Accept Invite & Open Building →')}
            </Button>

            <Link
              to={`/login?redirect=${redirectTarget}`}
              className={buttonClass({ variant: 'secondary', fullWidth: true })}
            >
              {t('অন্য ইমেইল দিয়ে সাইন ইন করুন', 'Sign in with a different email')}
            </Link>

            <Link
              to="/"
              className={buttonClass({ variant: 'ghost', fullWidth: true, size: 'sm' })}
            >
              {t('হোমে যান', 'Go home')}
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
