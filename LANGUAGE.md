# Language layer (Bangla + English)

How RentFlow switches between Bangla and English, and the exact pattern every
screen worker follows.

The layer lives in `src/lib/i18n/` and has **no dependencies** — no i18n
library, no dictionary file, no key registry.

- **Bangla is the default.** English is an addition, never a replacement: the
  Bangla UI must stay exactly as good as it is today.
- The provider is mounted in `src/app/App.tsx` **above the router**, so every
  route renders in the chosen language — the bare print routes
  (`/bills/print`, `/bills/reprint/…`, `/bills/ready`, `/collection/success`)
  included. The printed bill and receipt follow the selected language.

---

## 1. API

```tsx
import { useI18n } from '../lib/i18n';

const { lang, setLang, t, fmt } = useI18n();
```

| Export | Signature |
|---|---|
| `Lang` | `'bn' \| 'en'` |
| `I18nProvider` | `(props: { children: ReactNode }) => JSX.Element` |
| `useI18n` | `() => I18n` |
| `I18n` | `{ lang: Lang; setLang: (lang: Lang) => void; t: (bn: string, en: string) => string; fmt: Formatter }` |
| `Formatter` | `digits`, `number`, `taka`, `month`, `date`, `phone`, `installment` — see below |

`fmt` is **bound to the active language** and memoized on `lang`, so its
identity only changes when the language changes.

### `Formatter`

| Call | Bangla | English |
|---|---|---|
| `fmt.digits('01711')` | `০১৭১১` | `01711` |
| `fmt.number(12345)` | `১২,৩৪৫` | `12,345` |
| `fmt.taka(12345)` | `৳১২,৩৪৫` | `৳12,345` |
| `fmt.month('2026-08')` | `আগস্ট ২০২৬` | `August 2026` |
| `fmt.date('2026-08-14')` | `১৪ আগস্ট ২০২৬` | `14 August 2026` |
| `fmt.phone('01712111002')` | `০১৭১২-১১১০০২` | `01712-111002` |
| `fmt.installment(2, 5)` | `২/৫ কিস্তি` | `2/5 installments` |

Locked rules behind those outputs:

- Bangla shows **Bengali numerals**, English shows **Western digits**.
- Grouping is **Indian/Bangla grouping in both languages**: last three digits,
  then pairs — `1234567` → `12,34,567` (not `1,234,567`).
- The currency symbol is **`৳` in both languages** — `৳12,345`, never
  `BDT 12,345`.
- English month names are `January…December`; English dates are
  `14 August 2026`.
- English phone grouping is identical to Bangla: `01712-111002`.
- Unparseable input (a broken month string) is returned unchanged — a
  formatter never throws and never prints `NaN`.

### Usage example

```tsx
import { useI18n } from '../lib/i18n';

export default function SomeScreen() {
  const { lang, setLang, t, fmt } = useI18n();

  return (
    <section>
      <h1>{t('আদায়', 'Collection')}</h1>
      <p>{fmt.taka(10175)}</p>
      <p>{t('এই মাসের বিল', 'This month’s bill')}: {fmt.month('2026-08')}</p>
      <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>
        {lang === 'bn' ? 'English' : 'বাংলা'}
      </button>
    </section>
  );
}
```

---

## 2. `t()` takes both strings inline — there is no dictionary

```tsx
t('লগ ইন করুন', 'Log in')
```

**Both** strings live at the call site. There is no catalogue file, no key
registry, no `en.json`.

Why:

1. **Parallel-safe.** Eight workers translate screens at the same time. A
   shared dictionary would make all of them edit one file and collide.
2. **Readable in place.** The translator sees the Bangla next to the English
   while writing the screen — no lookup, no missing key.
3. **No key registry to keep in sync.** A dropped translation is a missing
   argument at one call site, which TypeScript catches.

`t()` returns the active language's string. If that string is empty, the other
language is used as a fallback, so a half-translated screen never renders a
blank label.

---

## 3. Terminology glossary

Use these exact English terms. Consistency matters more than a literal
translation.

| Bangla | English |
|---|---|
| রুম | Room |
| ভাড়া | Rent (the amount) |
| ভাড়াটে / ভাড়াটেদের | Tenant / Tenants (the person) |
| রেন্টি | Tenant (the person) |
| বিল | Bill |
| মাসিক বিল | Monthly bill |
| কাগজ | Slip / Paper |
| প্রিন্ট করুন | Print |
| সেভ করুন | Save |
| আদায় / আদায় হয়েছে | Collection / Collected |
| কালেকশন | Collection |
| বকেয়া | Due (an amount owed) — but see the status note below |
| নিট বাকি | Net due |
| বাকি | Remaining |
| পানি | Water |
| বিদ্যুৎ | Electricity |
| ওয়েস্ট | Waste |
| ইউনিট | Unit |
| রিডিং | Reading |
| মিটার | Meter |
| রেট | Rate |
| খালি | Vacant / Empty |
| সমন্বয় | Adjustment |
| আগের বাকি | Previous due |
| লোন | Loan |
| কিস্তি | Installment |
| আয় | Income |
| ব্যয় | Expense |
| হিসাব | Calculation / Account |
| মোট | Total |
| টাকা | Taka |
| তথ্য | Details / Information |
| ভাষা | Language |
| বাংলা | Bangla |
| ইংরেজি | English |
| ওটিপি | OTP |
| পাসওয়ার্ড | Password |
| ইমেইল | Email |
| রুম বদল | Room change |
| মুভ আউট | Move-out |
| প্রাক্তন | Previous (tenant) |
| বাতিল | Cancel |
| সেভ করা হয়েছে | Saved |
| লোড হচ্ছে | Loading… |
| চেষ্টা করুন | Try again |
| কোনো তথ্য নেই | No data |
| নতুন | New |
| টাকা জমা | Deposit |

### Two words that need context

**`রেন্টি` and `ভাড়াটে`/`ভাড়াটেদের` mean the TENANT, never the rent.**
Every use of `রেন্টি` in this app is the person — "Add tenant", "Tenant list",
"a tenant is already in this room", "previous tenant saved in archive". The
rent amount is always `ভাড়া`. Translating `রেন্টি` as "Rent" produces buttons
like "Add rent", which is wrong. Use **Tenant** / **Tenants**.

**`বকেয়া` and `বাকি` split by role, not by word:**

| Where | Bangla | English |
|---|---|---|
| a bill-status chip | `বাকি` | **Due** |
| a bill-status chip | `বকেয়া` | **Overdue** |
| an amount owed (a figure) | `বকেয়া` | **Due** |
| an amount owed (a figure) | `নিট বাকি` | **Net due** |
| something left to do | `বাকি` | **Remaining** |

`StatusChip` already owns the status labels (`বাকি` → Due, `বকেয়া` →
Overdue) — use `<StatusChip variant={status} />` without passing your own
`label` for a bill status, so the chip and the figure never disagree. Where a
screen passes its own `label` (for example `label="সক্রিয়"`), that string is
the screen's to translate.

### English copy rules

- Use the polished product voice already in the app: **প্রিন্ট করুন** →
  **Print**, **সেভ করুন** → **Save**. Never "Print now", never
  "Store"/"Preserve".
- Buttons are short: verb only — `Print`, `Save`, `Cancel`, `Add`, `Back`,
  `Next`, `Done`.
- Sentence case, not Title Case, for headings and labels.
- Never machine-translate literally. If a Bangla phrase is awkward, write the
  English a Bangladeshi property owner would understand.
- Keep `৳` and keep the number-format rules above.

---

## 4. Shared labels — `src/lib/i18n/common.ts`

Labels several screens share live in one table, one shape for both languages.
**The language comes first, the key second.**

```ts
import { loanStatusLabel, resolutionDescription, resolutionLabel } from '../lib/i18n';

resolutionLabel(lang, 'refund');       // 'রিফান্ড'        | 'Refund'
resolutionLabel(lang, 'hold');         // 'হোল্ড'          | 'Hold'
resolutionLabel(lang, 'adjust');       // 'বকেয়ার সাথে সমন্বয়' | 'Adjust against due'

resolutionDescription(lang, 'refund');  // 'নগদে ফেরত দেওয়া হবে' | 'Refund in cash'
resolutionDescription(lang, 'hold');    // 'জমা টাকা পরের রুমে চলে যাবে' | 'Deposit carries over to the next room'
resolutionDescription(lang, 'adjust');  // 'বকেয়ার কেটে বাকি টাকা ফেরত' | 'Deduct from due, return the rest'

loanStatusLabel(lang, 'active');       // 'চলমান' | 'Active'
loanStatusLabel(lang, 'completed');    // 'সম্পন্ন' | 'Completed'
loanStatusLabel(lang, 'cancelled');    // 'বন্ধ'  | 'Cancelled'
```

Key types are plain string unions, so `MoveOutInput['resolution']` and
`LoanStatus` values can be passed straight in.

---

## 5. Migrating a screen

Per-screen checklist:

1. **Import the hook.**
   ```tsx
   import { useI18n } from '../lib/i18n';
   ```
2. **Call it at the top of the screen component.**
   ```tsx
   const { lang, setLang, t, fmt } = useI18n();
   ```
   A component that only needs strings uses `const { t } = useI18n();`.
3. **Wrap every literal string** in `t(bn, en)` — headings, labels, buttons,
   empty states, error messages, `aria-label`s and `placeholder`s.
   Leave data-layer strings alone (tenant names, notes the owner typed).
4. **Swap the old formatters** for the `fmt.*` equivalents (table in §6).
5. **Keep the money math where it is.** `src/lib/engine` is the source of
   truth — screens format its output, they never re-derive it.
6. **Check the states.** Loading, empty, error and success each need both
   languages — they are part of the screen, not an afterthought.
7. **Leave `src/lib/format.ts` and `src/lib/view.ts` alone.** They stay in
   place until every screen has moved; a later pass deletes them.

### Old helpers to replace

From `src/lib/format.ts`:

| Old | New |
|---|---|
| `bnTaka(12345)` | `fmt.taka(12345)` |
| `bnNumber(12345)` | `fmt.number(12345)` |
| `bnDigits('01711')` | `fmt.digits('01711')` |
| `bnMonth('2026-08')` | `fmt.month('2026-08')` |
| `bnDate('2026-08-14')` | `fmt.date('2026-08-14')` |

From `src/lib/view.ts`:

| Old | New |
|---|---|
| `formatPhone('01712111002')` | `fmt.phone('01712111002')` |
| `installmentFraction(2, 5)` | `fmt.installment(2, 5)` |
| `RESOLUTION_LABELS[key]` | `resolutionLabel(lang, key)` |
| `RESOLUTION_DESCRIPTIONS[key]` | `resolutionDescription(lang, key)` |
| `LOAN_STATUS_LABELS[status]` | `loanStatusLabel(lang, status)` |

> `src/lib/format.ts` and `src/lib/view.ts` **stay in place** for now and are
> cleaned up in a later pass. Do not delete them, and do not edit them, while
> the screen migration is running.

---

## 6. Wiring the language toggle

Both existing pickers use the same two calls: read `lang`, write `setLang`.

**`src/screens/32-profile.tsx`** — the two-button toggle (Bangla / English).
The English button is currently `disabled`; make it live:

```tsx
const { lang, setLang } = useI18n();

<button type="button" aria-pressed={lang === 'bn'} onClick={() => setLang('bn')}>
  বাংলা
</button>
<button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
  English
</button>
```

Drop the `disabled` attribute and the `English · শীঘ্রই` placeholder text.

**`src/screens/07-onboarding.tsx`** — the language picker in step 1. It keeps
its own local `language` state today and throws the choice away. Point it at
the provider instead, so the choice is applied and persisted:

```tsx
const { lang, setLang } = useI18n();

// step 1 — the two language cards
<LangCard selected={lang === 'bn'} onSelect={() => setLang('bn')} label="বাংলা" ... />
<LangCard selected={lang === 'en'} onSelect={() => setLang('en')} label="English" ... />
```

Remove the local `useState<'bn' | 'en'>('bn')` and its `setLanguage` calls.

---

## 7. Persistence

- **Key:** `rentflow.lang` in `localStorage`
- **Values:** `'bn'` | `'en'` — anything else is treated as invalid and falls
  back to `'bn'`
- **Default:** `bn` (Bangla is the product's primary language)
- Read once when the provider mounts; written through immediately by
  `setLang`, so a reload keeps the choice.

`localStorage` is unavailable in Safari private mode, in sandboxed iframes and
during server-side rendering, and it can throw on a full quota. **Every read
and write is wrapped in try/catch**: a read falls back to Bangla, a failed
write is dropped, and the app keeps running from in-memory state. The app must
never crash because storage is blocked.

The provider also keeps `<html lang="bn|en">` in sync, so assistive tech and
the browser's own language handling follow the choice.

---

## 8. Reference

```
src/lib/i18n/
├── types.ts      Lang, Formatter, I18n
├── format.ts     createFormatter(lang) — the locale-bound formatter
├── storage.ts    LANG_STORAGE_KEY, readStoredLang, writeStoredLang
├── translate.ts  pick(lang, bn, en) — the string rule
├── provider.tsx  I18nProvider, useI18n, createLanguageStore
├── common.ts     resolutionLabel, resolutionDescription, loanStatusLabel
├── index.ts      barrel — import from here
└── i18n.test.ts  the tests
```

Tests: `npm test` — `src/lib/i18n/i18n.test.ts` covers `t()`, every `fmt`
output, the storage round-trip and the storage-unavailable fallback.
