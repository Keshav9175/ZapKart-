import { forwardRef, useId, useMemo, useState, type ReactNode } from 'react';
import { CircleAlert, Globe, Languages } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { Button } from '../primitives/Button';
import { Stepper } from '../navigation/Breadcrumb';
import { Input, InputGroup, type InputGroupProps, type InputProps } from './Input';
import { Combobox } from './Combobox';
import { Select, type SelectProps } from './Select';

/* ------------------------------------------------------------ Floating label */

export interface FloatingInputProps extends Omit<InputProps, 'placeholder' | 'size'> {
  label: string;
}

/** Input whose label sits inside the field and floats up on focus or value. 48px tall. */
export const FloatingInput = forwardRef<HTMLInputElement, FloatingInputProps>(function FloatingInput({ label, id, className, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cx('mn-float', className)}>
      <Input ref={ref} id={fid} placeholder=" " size="lg" {...rest} />
      <label htmlFor={fid}>{label}</label>
    </div>
  );
});

/* ------------------------------------------------------------------ Currency */

export interface CurrencyInputProps extends Omit<InputGroupProps, 'value' | 'defaultValue' | 'onChange' | 'before' | 'after'> {
  value?: number | null;
  defaultValue?: number | null;
  onValueChange?: (value: number | null) => void;
  /** ISO 4217 code. Default USD. */
  currency?: string;
  locale?: string;
}

/** Amount field: currency symbol before, code after, grouped digits once you leave the field. */
export function CurrencyInput({ value, defaultValue = null, onValueChange, currency = 'USD', locale = 'en-US', onBlur, onFocus, ...rest }: CurrencyInputProps) {
  const [num, setNum] = useControllable<number | null>(value, defaultValue, onValueChange);
  const [draft, setDraft] = useState<string | null>(null);
  const fmt = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [locale]);
  const symbol = useMemo(
    () => new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency,
    [locale, currency],
  );
  return (
    <InputGroup
      {...rest}
      inputMode="decimal"
      before={symbol}
      after={currency}
      className="u-num"
      value={draft ?? (num == null ? '' : fmt.format(num))}
      onFocus={(e) => {
        setDraft(num == null ? '' : String(num));
        onFocus?.(e);
      }}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ''))}
      onBlur={(e) => {
        const n = draft === null || draft === '' ? null : Number.parseFloat(draft);
        setNum(n == null || Number.isNaN(n) ? null : Math.round(n * 100) / 100);
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}

/* --------------------------------------------------------------------- Phone */

export interface CountryCode {
  code: string;
  dial: string;
  flag: string;
}

export const COUNTRY_CODES: CountryCode[] = [
  { code: 'US', dial: '+1', flag: '🇺🇸' },
  { code: 'GB', dial: '+44', flag: '🇬🇧' },
  { code: 'IN', dial: '+91', flag: '🇮🇳' },
  { code: 'DE', dial: '+49', flag: '🇩🇪' },
  { code: 'FR', dial: '+33', flag: '🇫🇷' },
  { code: 'ES', dial: '+34', flag: '🇪🇸' },
  { code: 'MX', dial: '+52', flag: '🇲🇽' },
  { code: 'BR', dial: '+55', flag: '🇧🇷' },
  { code: 'AU', dial: '+61', flag: '🇦🇺' },
  { code: 'JP', dial: '+81', flag: '🇯🇵' },
];

export interface PhoneInputProps extends Omit<InputGroupProps, 'before' | 'type'> {
  country?: string;
  defaultCountry?: string;
  onCountryChange?: (code: string) => void;
  countries?: CountryCode[];
}

/** Phone number with a country-code picker joined to the field. */
export function PhoneInput({ country, defaultCountry = 'US', onCountryChange, countries = COUNTRY_CODES, ...rest }: PhoneInputProps) {
  const [cc, setCc] = useControllable(country, defaultCountry, onCountryChange);
  const codeId = useId();
  return (
    <InputGroup
      {...rest}
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      before={
        <Combobox id={codeId} className="mn-affix-select" value={cc} onChange={setCc} aria-label="Country code" options={countries.map((c) => ({ value: c.code, label: `${c.code} ${c.dial}` }))} />
      }
    />
  );
}

/* ----------------------------------------------------------------------- URL */

export interface UrlInputProps extends Omit<InputGroupProps, 'before' | 'type'> {
  /** Fixed scheme shown before the field. Default https://. */
  scheme?: string;
}

/** Website field with the scheme as a fixed prefix. */
export function UrlInput({ scheme = 'https://', ...rest }: UrlInputProps) {
  return <InputGroup {...rest} type="text" inputMode="url" autoComplete="url" before={scheme} spellCheck={false} />;
}

/* ------------------------------------------------------------ Error summary */

export interface FormError {
  /** id of the field to focus. */
  field: string;
  message: ReactNode;
}

export interface ErrorSummaryProps {
  errors: FormError[];
  title?: ReactNode;
  className?: string;
}

/** List of every error at the top of a long form; each item focuses its field. */
export function ErrorSummary({ errors, title, className }: ErrorSummaryProps) {
  if (!errors.length) return null;
  return (
    <div className={cx('mn-error-summary', className)} role="alert" tabIndex={-1}>
      <div className="mn-error-summary-head">
        <CircleAlert aria-hidden />
        <strong>{title ?? `Fix ${errors.length} ${errors.length === 1 ? 'problem' : 'problems'} to continue`}</strong>
      </div>
      <ul>
        {errors.map((e) => (
          <li key={e.field}>
            <a
              href={`#${e.field}`}
              onClick={(ev) => {
                ev.preventDefault();
                const el = document.getElementById(e.field);
                el?.focus();
                el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              }}
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- Form wizard */

export interface WizardStep {
  title: string;
  /** One line under the step title. */
  description?: ReactNode;
  content: ReactNode;
  /** Return an error message to block Next. */
  validate?: () => string | null | undefined;
}

export interface FormWizardProps {
  steps: WizardStep[];
  step?: number;
  defaultStep?: number;
  onStepChange?: (step: number) => void;
  onFinish?: () => void;
  finishLabel?: ReactNode;
  /** The finish button shows a spinner while the last step is being saved. */
  busy?: boolean;
  className?: string;
}

/** Multi-step form: stepper, one step at a time, Back / Next with per-step validation. */
export function FormWizard({ steps, step, defaultStep = 0, onStepChange, onFinish, finishLabel = 'Finish', busy, className }: FormWizardProps) {
  const [cur, setCur] = useControllable(step, defaultStep, onStepChange);
  const [err, setErr] = useState<string | null>(null);
  const s = steps[cur];
  const last = cur === steps.length - 1;
  const next = () => {
    const msg = s.validate?.() ?? null;
    setErr(msg);
    if (msg) return;
    if (last) onFinish?.();
    else setCur(cur + 1);
  };
  return (
    <div className={cx('mn-wizard', className)}>
      <Stepper steps={steps.map((x, i) => ({ label: x.title, done: i < cur }))} current={cur} />
      {/* The message goes away as soon as something is changed */}
      <div className="mn-wizard-body" onInput={() => setErr(null)} onClick={() => setErr(null)}>
        <div className="mn-wizard-head">
          <h3>{s.title}</h3>
          {s.description && <p>{s.description}</p>}
        </div>
        {s.content}
        {err && (
          <p className="mn-wizard-error" role="alert">
            <CircleAlert aria-hidden /> {err}
          </p>
        )}
      </div>
      <div className="mn-wizard-foot">
        <Button variant="ghost" disabled={cur === 0} onClick={() => (setErr(null), setCur(cur - 1))}>Back</Button>
        <Button variant="primary" loading={last && busy} onClick={next}>{last ? finishLabel : 'Continue'}</Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Locale selects */

const TIMEZONES = [
  'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo', 'Europe/London',
  'Europe/Berlin', 'Europe/Madrid', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney',
];
const LANGUAGES = [
  { value: 'en', label: 'English' }, { value: 'es', label: 'Español' }, { value: 'fr', label: 'Français' }, { value: 'de', label: 'Deutsch' },
  { value: 'pt', label: 'Português' }, { value: 'hi', label: 'हिन्दी' }, { value: 'ja', label: '日本語' }, { value: 'zh', label: '中文' },
];

function tzLabel(tz: string) {
  const off = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? '';
  return `(${off.replace('GMT', 'UTC')}) ${tz.split('/').pop()!.replace(/_/g, ' ')}`;
}

export type LocaleSelectProps = Omit<SelectProps, 'options' | 'icon'>;

/** Time zone picker with live UTC offsets. */
export function TimezoneSelect(props: LocaleSelectProps) {
  const options = useMemo(() => TIMEZONES.map((tz) => ({ value: tz, label: tzLabel(tz) })), []);
  return <Select {...props} icon={Globe} options={options} />;
}

/** Interface language picker; each language is named in itself. */
export function LanguageSelect(props: LocaleSelectProps) {
  return <Select {...props} icon={Languages} options={LANGUAGES} />;
}
