import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { CreditCard, Quote, Sparkles, X } from 'lucide-react';
import { cx } from '../core/utils';
import { Avatar } from '../primitives/Avatar';
import { Button } from '../primitives/Button';

/* -------------------------------------------------------------- Usage meter */

export interface UsageMeterProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  used: number;
  limit: number;
  /** "seats", "GB", "notes". */
  unit?: string;
  /** Line under the bar, e.g. "Resets Jan 1". */
  foot?: ReactNode;
}

/** Quota bar: neutral until 80%, amber to 100%, red when over. */
export function UsageMeter({ label, used, limit, unit = '', foot, className, ...rest }: UsageMeterProps) {
  const pct = limit > 0 ? (used / limit) * 100 : 0;
  const tone = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'neutral';
  const n = (v: number) => v.toLocaleString();
  return (
    <div className={cx('mn-usage', `is-${tone}`, className)} {...rest}>
      <div className="mn-usage-head">
        <span>{label}</span>
        <span className="mn-usage-num"><strong>{n(used)}</strong> / {n(limit)} {unit}</span>
      </div>
      <div className="mn-usage-bar" role="meter" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={typeof label === 'string' ? label : 'Usage'}>
        <span style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {foot && <span className="mn-usage-foot">{foot}</span>}
    </div>
  );
}

/* ------------------------------------------------------------- Trial banner */

export interface TrialBannerProps extends HTMLAttributes<HTMLDivElement> {
  daysLeft: number;
  onUpgrade?: () => void;
  onDismiss?: () => void;
  plan?: string;
}

/** Slim top-of-app banner counting down a trial. */
export function TrialBanner({ daysLeft, onUpgrade, onDismiss, plan = 'Team', className, ...rest }: TrialBannerProps) {
  const urgent = daysLeft <= 3;
  return (
    <div className={cx('mn-trial', urgent && 'is-urgent', className)} role="status" {...rest}>
      <Sparkles aria-hidden />
      <span>
        <strong>{daysLeft === 0 ? 'Your trial ends today' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in your ${plan} trial`}</strong>
        <span className="mn-trial-sub"> · Keep templates, AI notes and your data by choosing a plan.</span>
      </span>
      <span className="mn-spacer" />
      <Button size="sm" variant={urgent ? 'primary' : 'secondary'} onClick={onUpgrade}>Choose a plan</Button>
      {onDismiss && <Button size="sm" variant="ghost" iconOnly icon={X} aria-label="Dismiss" onClick={onDismiss} />}
    </div>
  );
}

/* --------------------------------------------------------- Credit card input */

const BRANDS: Array<[RegExp, string]> = [[/^4/, 'Visa'], [/^(5[1-5]|2[2-7])/, 'Mastercard'], [/^3[47]/, 'Amex'], [/^6(011|5)/, 'Discover']];
export const cardBrand = (n: string) => BRANDS.find(([re]) => re.test(n))?.[1] ?? null;

export interface CardValue {
  number: string;
  expiry: string;
  cvc: string;
}

export interface CreditCardInputProps {
  value?: CardValue;
  onChange?: (v: CardValue) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Card number, expiry and CVC in one joined field, with brand detection.
 * UI only: in production render your payment provider's hosted fields instead.
 */
export function CreditCardInput({ value, onChange, disabled, className }: CreditCardInputProps) {
  const [inner, setInner] = useState<CardValue>({ number: '', expiry: '', cvc: '' });
  const v = value ?? inner;
  const set = (patch: Partial<CardValue>) => {
    const next = { ...v, ...patch };
    if (!value) setInner(next);
    onChange?.(next);
  };
  const digits = v.number.replace(/\D/g, '');
  const brand = cardBrand(digits);
  return (
    <div className={cx('mn-card-input', disabled && 'is-disabled', className)}>
      <CreditCard aria-hidden />
      <input
        className="mn-card-input-num"
        inputMode="numeric"
        autoComplete="cc-number"
        placeholder="1234 1234 1234 1234"
        aria-label="Card number"
        disabled={disabled}
        value={digits.replace(/(\d{4})(?=\d)/g, '$1 ')}
        onChange={(e) => set({ number: e.target.value.replace(/\D/g, '').slice(0, 19) })}
      />
      {brand && <span className="mn-card-input-brand">{brand}</span>}
      <input
        className="mn-card-input-exp"
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder="MM / YY"
        aria-label="Expiry"
        disabled={disabled}
        value={v.expiry}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').slice(0, 4);
          set({ expiry: d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d });
        }}
      />
      <input
        className="mn-card-input-cvc"
        inputMode="numeric"
        autoComplete="cc-csc"
        placeholder="CVC"
        aria-label="Security code"
        disabled={disabled}
        value={v.cvc}
        onChange={(e) => set({ cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
      />
    </div>
  );
}

/* -------------------------------------------------------------- Testimonial */

export interface TestimonialProps extends Omit<HTMLAttributes<HTMLElement>, 'role'> {
  quote: ReactNode;
  name: string;
  role?: ReactNode;
  /** Optional figure that backs the quote: "38% fewer no-shows". */
  metric?: ReactNode;
}

/** Customer quote with an illustrated portrait and an optional result. */
export function Testimonial({ quote, name, role, metric, className, ...rest }: TestimonialProps) {
  return (
    <figure className={cx('mn-testimonial', className)} {...rest}>
      <Quote aria-hidden className="mn-testimonial-mark" />
      {metric && <span className="mn-testimonial-metric">{metric}</span>}
      <blockquote>{quote}</blockquote>
      <figcaption>
        <Avatar name={name} size="md" />
        <span>
          <strong>{name}</strong>
          {role && <span>{role}</span>}
        </span>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------- Logo marquee */

export interface LogoMarqueeProps extends HTMLAttributes<HTMLDivElement> {
  items: ReactNode[];
  /** Seconds per loop. Default 32. */
  speed?: number;
}

/** Slow, pausable scroll of customer names or logos. Stops for reduced motion. */
export function LogoMarquee({ items, speed = 32, className, style, ...rest }: LogoMarqueeProps) {
  return (
    <div className={cx('mn-marquee', className)} style={{ ...style, ['--_speed' as string]: `${speed}s` }} {...rest}>
      <div className="mn-marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="mn-marquee-set" aria-hidden={copy === 1 || undefined}>
            {items.map((it, i) => <span key={i} className="mn-marquee-item">{it}</span>)}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Cookie consent */

export interface CookieConsentProps {
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onCustomize?: () => void;
  /** Fixed to the bottom-left of the viewport. */
  fixed?: boolean;
  className?: string;
}

/** Consent prompt with equal-weight Accept and Reject, as privacy law expects. */
export function CookieConsent({ onAcceptAll, onRejectAll, onCustomize, fixed, className }: CookieConsentProps) {
  return (
    <div className={cx('mn-consent', fixed && 'is-fixed', className)} role="dialog" aria-label="Cookie preferences">
      <strong>We value your privacy</strong>
      <p>We use essential cookies to run this site and, with your permission, analytics cookies to improve it. You can change this any time in Settings.</p>
      <div className="mn-consent-actions">
        {onCustomize && <Button size="sm" variant="ghost" onClick={onCustomize}>Customise</Button>}
        <span className="mn-spacer" />
        <Button size="sm" onClick={onRejectAll}>Reject all</Button>
        <Button size="sm" variant="secondary" onClick={onAcceptAll}>Accept all</Button>
      </div>
    </div>
  );
}
