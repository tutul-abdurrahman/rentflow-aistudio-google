import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRepository } from '../app/repository';
import Button from '../components/Button';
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
        className="flex min-h-dvh items-center justify-center"
        role="status"
        aria-label={t('লোড হচ্ছে', 'Loading…')}
      >
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-5 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary">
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
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M19 8v6M22 11h-6" />
            </svg>
          </span>
          <p className="mt-3 text-xl font-bold tracking-tight text-ink">
            RentFlow
          </p>
        </div>

        <section className="mt-6 rounded-card border border-border bg-surface-raised p-5 text-center">
          <h1 className="text-lg font-bold text-ink">
            {t('টিম ইনভাইটেশন', 'Team invitation')}
          </h1>

          {!isSignedIn ? (
            <>
              <p className="mt-2 text-sm text-ink-muted">
                {t(
                  'এই প্রপার্টির টিমে যোগ দিতে আপনার অ্যাকাউন্টে লগ ইন করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।',
                  'Log in or create an account to accept this property team invitation.',
                )}
              </p>

              <div className="mt-6 space-y-2.5">
                <Link
                  to={`/login?redirect=${redirectTarget}`}
                  className="inline-flex w-full items-center justify-center rounded-button bg-primary px-5 py-3 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover"
                >
                  {t('লগ ইন করুন', 'Log in')}
                </Link>
                <Link
                  to={`/signup?redirect=${redirectTarget}`}
                  className="inline-flex w-full items-center justify-center rounded-button border border-secondary px-5 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary-hover"
                >
                  {t('নতুন অ্যাকাউন্ট খুলুন', 'Create account')}
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-ink-muted">
                {t(
                  'আপনাকে একটি প্রপার্টি টিমে যোগ দেওয়ার জন্য আমন্ত্রণ জানানো হয়েছে।',
                  'You have been invited to join a property team.',
                )}
              </p>
              {signedInEmail ? (
                <p className="mt-2 rounded-md border border-border bg-surface-soft px-3 py-2 text-xs text-ink-muted">
                  {t('লগ ইন করা ইমেইল:', 'Signed in as:')}{' '}
                  <span className="font-semibold text-ink">
                    {signedInEmail}
                  </span>
                </p>
              ) : null}

              {error ? (
                <div className="mt-4 rounded-md border border-danger/30 bg-danger-tint px-3.5 py-3 text-left text-sm text-danger">
                  {error}
                </div>
              ) : null}

              <div className="mt-6 space-y-2.5">
                <Button
                  fullWidth
                  disabled={accepting || !token}
                  onClick={() => void handleAccept()}
                >
                  {accepting
                    ? t('যোগদান হচ্ছে…', 'Joining…')
                    : t('ইনভাইট গ্রহণ করুন', 'Accept invite')}
                </Button>
                <Link
                  to="/"
                  className="inline-flex w-full items-center justify-center rounded-button border border-border px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-soft"
                >
                  {t('হোমে যান', 'Go home')}
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
