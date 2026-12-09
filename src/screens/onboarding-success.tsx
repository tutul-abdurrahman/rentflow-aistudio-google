import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRepository } from '../app/repository';
import { buttonClass } from '../components/Button';
import { SUPPORT_EMAIL_HREF, SUPPORT_WHATSAPP_HREF } from '../lib/contact';
import { useI18n } from '../lib/i18n';
import type { Property, Room } from '../lib/types';

/**
 * 08 — সেটআপ সম্পন্ন (bare shell, Cobalt-Ivory Design System).
 * Reads back saved property & rooms from repository, shows bKash/Nagad activation
 * guide and links to dashboard / approval status / settings.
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

function DashedRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-baseline gap-2.5 text-sm">
      <span className="min-w-0 text-[#4A5878]">{label}</span>
      <span
        className="min-w-[10px] flex-1 -translate-y-[3px] border-b border-dashed border-[rgba(22,35,71,0.24)]"
        aria-hidden="true"
      />
      <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums text-[#162347]">
        {value}
      </span>
    </div>
  );
}

export default function OnboardingSuccess() {
  const repo = useRepository();
  const { t, fmt } = useI18n();
  const [property, setProperty] = useState<Property | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedProperty, loadedRooms] = await Promise.all([
        repo.getProperty(),
        repo.listRooms(),
      ]);
      if (!active) return;
      setProperty(loadedProperty);
      setRooms(loadedRooms);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [repo]);

  if (loading || !property) {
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

  const waterRuleLabel =
    property.waterSplitRule === 'occupied_plus_one'
      ? '÷ (occupied + 1)'
      : property.waterSplitRule === 'occupied_only'
        ? '÷ occupied'
        : property.waterSplitRule === 'fixed_per_room'
          ? `${fmt.taka(property.waterFixedFee)}/${t('রুম', 'room')}`
          : t('নেই', 'None');

  const isPending = property.approvalStatus !== 'approved';
  const refCode = property.id.slice(0, 8).toUpperCase();

  return (
    <main
      className="flex min-h-dvh flex-col justify-center bg-[#F8FBE2] px-4 py-8"
      style={{
        backgroundImage:
          'radial-gradient(56% 58% at 78% 20%, rgba(75, 156, 194, 0.13), transparent 70%), radial-gradient(46% 50% at 14% 85%, rgba(199, 206, 91, 0.16), transparent 68%)',
      }}
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-6 rounded-[12px] border border-[rgba(22,35,71,0.11)] bg-white p-6 shadow-[0_2px_6px_rgba(22,35,71,0.04),0_10px_26px_-12px_rgba(24,38,78,0.11)] sm:p-7">
        <AuthTopBar />

        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-3 text-sm text-[#047857]"
        >
          <strong className="font-semibold">
            {isPending
              ? t(
                  'প্রপার্টি জমা হয়েছে · ১৪ দিনের ট্রায়াল প্রস্তুত',
                  'Property submitted · 14-day full trial queued',
                )
              : t(
                  'সব ঠিক আছে! বাড়ি ব্যবহারের জন্য প্রস্তুত',
                  'All set! Property is ready for billing',
                )}
          </strong>
          <span className="inline-flex items-center rounded-[4px] border border-[#D7DD7E] bg-[#C7CE5B] px-2 py-0.5 text-xs font-semibold text-[#162347]">
            {isPending
              ? t('অনুমোদনের অপেক্ষায়', 'Pending Review')
              : t('সক্রিয়', 'Active')}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-[#162347]">
            {t(`${property.name} তৈরি হয়েছে`, `${property.name} is created`)}
          </h1>
          <p className="text-sm leading-relaxed text-[#4A5878]">
            {isPending
              ? t(
                  'রুম লিমিট ও ট্রায়াল তারিখ সেট করতে সুপার অ্যাডমিন দ্রুত রিভিউ করবেন। আপনার দেওয়া তথ্য:',
                  'Our Super Admin reviews new buildings quickly so room limits and trial dates are locked cleanly. Here is what you entered:',
                )
              : t(
                  'বাড়ি সেটআপ শেষ। এবার থেকে বিল, মিটার আর আদায় সব এক জায়গায়।',
                  'Setup is complete. From now on, bills, meters, and collections stay in one place.',
                )}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-[#F6F8EC] p-4">
          <DashedRow label={t('বাড়ি', 'Building')} value={property.name} />
          <DashedRow
            label={t('রুম', 'Rooms')}
            value={t(`${fmt.digits(String(rooms.length))}টি রুম`, `${rooms.length} rooms`)}
          />
          <DashedRow
            label={t('বিদ্যুৎ রেট', 'Electricity rate')}
            value={`${fmt.taka(property.electricityRate)} / ${t('ইউনিট', 'unit')}`}
          />
          <DashedRow label={t('পানির বণ্টন', 'Water split')} value={waterRuleLabel} />
          <DashedRow
            label={t('ময়লা ফি', 'Waste fee')}
            value={`${fmt.taka(property.wasteFee)} / ${t('রুম', 'room')}`}
          />
        </div>

        <div className="flex flex-col gap-2 rounded-[10px] border border-[rgba(22,35,71,0.11)] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm font-semibold text-[#162347]">
              {t('বিকাশ / নগদ অ্যাক্টিভেশন গাইড', 'bKash / Nagad Activation Guide')}
            </strong>
            <span className="inline-flex items-center rounded-[4px] border border-[#8CC3DD] bg-[#E9F5FA] px-2 py-0.5 font-mono text-xs font-semibold text-[#1A6588]">
              Ref: {refCode}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#4A5878]">
            {t(
              `১৪ দিনের ট্রায়াল বা স্টার্টার ৬ মাস শেষে প্রপার্টি রেফারেন্স ${refCode} দিয়ে বিকাশ/নগদে পেমেন্ট করুন অথবা সকাল ১০টা–রাত ১০টার মধ্যে সাপোর্টে যোগাযোগ করুন।`,
              `After your 14-day trial or 6-month Starter period, send payment via bKash / Nagad with reference ${refCode}, or contact support (10am–10pm BST) for instant activation.`,
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
            <a
              href={SUPPORT_WHATSAPP_HREF}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#8CC3DD] bg-[#ECF6FB] px-2.5 py-1 text-[#2A468E] transition-colors hover:bg-[#DFF0F7]"
            >
              {t('হোয়াটসঅ্যাপ সাপোর্ট ↗', 'WhatsApp Support ↗')}
            </a>
            <a
              href={SUPPORT_EMAIL_HREF}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[rgba(22,35,71,0.16)] bg-white px-2.5 py-1 text-[#162347] transition-colors hover:border-[#4B9CC2] hover:text-[#2A468E]"
            >
              {t('ইমেইল সাপোর্ট ↗', 'Email Support ↗')}
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {isPending ? (
            <Link
              to="/pending-approval"
              className={buttonClass({ variant: 'primary', fullWidth: true })}
            >
              {t('অনুমোদনের অবস্থা দেখুন →', 'Check Approval Status →')}
            </Link>
          ) : (
            <Link
              to="/"
              className={buttonClass({ variant: 'primary', fullWidth: true })}
            >
              {t('ড্যাশবোর্ডে যান →', 'Go to dashboard →')}
            </Link>
          )}
          <Link
            to="/more"
            className={buttonClass({ variant: 'secondary', fullWidth: true })}
          >
            {t('সেটিংস দেখুন', 'View settings')}
          </Link>
        </div>
      </div>
    </main>
  );
}
