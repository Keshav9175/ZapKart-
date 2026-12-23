import { useEffect, useState, type ElementType, type ReactNode } from 'react';
import { ArrowLeft, Banknote, CreditCard, Landmark, ShieldCheck, Smartphone, Zap } from 'lucide-react';
import type { IconType } from '../core/types';
import { ChoiceCard, RadioGroup } from '../forms/Choice';
import { Button } from '../primitives/Button';
import { Logo } from '../primitives/Logo';
import { rupees } from './format';
import { ProductImage } from './Product';
import type { CartLine, Tint } from './types';
import './checkout.css';

/* --------------------------------------------------------- CheckoutHeader */

export interface CheckoutHeaderProps {
  linkAs: ElementType;
  /** Leave out when there is nothing to go back to. */
  onBack?: () => void;
}

/** Logo, back to cart and "Secure payment". No search or aisles, so nothing pulls people away. */
export function CheckoutHeader({ linkAs: LinkTag, onBack }: CheckoutHeaderProps) {
  return (
    <header className="mn-checkout-header">
      <div className="mn-container">
        {onBack ? <Button variant="ghost" size="lg" icon={ArrowLeft} className="mn-checkout-back" aria-label="Back to cart" onClick={onBack}><span>Back to cart</span></Button> : <span />}
        <LinkTag to="/" className="mn-store-header-logo"><Logo alt="ZapKart home" /></LinkTag>
        <span className="mn-checkout-safe"><ShieldCheck aria-hidden />Secure payment</span>
      </div>
    </header>
  );
}

/* ----------------------------------------------------------- CheckoutFact */

/** An icon, one strong line and quiet lines under it: an address, a time, a person. */
export function CheckoutFact({ icon: Icon, title, children }: { icon: IconType; title: ReactNode; children?: ReactNode }) {
  return <div className="mn-checkout-fact"><Icon aria-hidden /><div><strong>{title}</strong>{children}</div></div>;
}

/* ---------------------------------------------------------- ArrivalBanner */

export interface ArrivalBannerProps {
  minutes: number;
  /** The store the order comes from. */
  from: string;
  /** Writes a time the shop's way: "9:54 am". */
  timeOf: (at: number) => string;
}

/** The promise people order for: how many minutes, big, and the clock time that makes. The clock time stays right while the page is open. */
export function ArrivalBanner({ minutes, from, timeOf }: ArrivalBannerProps) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="mn-arrival">
      <span className="mn-arrival-bolt"><Zap aria-hidden /></span>
      <p className="mn-arrival-time"><span>At your door in about</span> <strong><b>{minutes}</b> {minutes === 1 ? 'minute' : 'minutes'}</strong></p>
      <p className="mn-arrival-by"><span>Order now, get it around</span> <strong>{timeOf(now + minutes * 60_000)}</strong> <span>From {from}</span></p>
    </div>
  );
}

/* ------------------------------------------------------------- PaymentWays */

export type PaymentWay = 'upi' | 'card' | 'netbanking' | 'cod';
export const paymentWays: Record<PaymentWay, { label: string; icon: IconType }> = {
  upi: { label: 'UPI', icon: Smartphone },
  card: { label: 'Credit or debit card', icon: CreditCard },
  netbanking: { label: 'Net banking', icon: Landmark },
  cod: { label: 'Cash on delivery', icon: Banknote },
};

export interface PaymentWaysProps {
  value: PaymentWay;
  onChange: (way: PaymentWay) => void;
  /** Why cash can't be used. Turns it off. */
  cashOff?: string;
  disabled?: boolean;
}

/** One choice. Card numbers, UPI IDs and passwords are never asked here. */
export function PaymentWays({ value, onChange, cashOff, disabled }: PaymentWaysProps) {
  return (
    <RadioGroup className="mn-choice-list" aria-label="Payment method" value={value} onChange={(v) => onChange(v as PaymentWay)}>
      {(Object.keys(paymentWays) as PaymentWay[]).map((w) => (
        <ChoiceCard key={w} value={w} icon={paymentWays[w].icon} title={paymentWays[w].label} description={w === 'cod' ? cashOff : undefined} disabled={disabled || (w === 'cod' && !!cashOff)} />
      ))}
    </RadioGroup>
  );
}

/* ----------------------------------------------------------- CheckoutItem */

/** One product in the order summary. The price is for all units. */
export function CheckoutItem({ line: { product, pack, quantity }, tint, fallbackIcon }: { line: CartLine; tint: Tint; fallbackIcon: IconType }) {
  return (
    <li className="mn-checkout-item">
      <ProductImage src={product.image} alt="" tint={tint} fallbackIcon={fallbackIcon} />
      <div><strong className="u-truncate">{product.name}</strong><span>{pack.label} · {quantity} {quantity === 1 ? 'pack' : 'packs'}</span></div>
      <b>{rupees(pack.price * quantity)}</b>
    </li>
  );
}

/* ------------------------------------------------------------- PlacedMark */

/** A tick that draws itself once. Still when the person asked for less motion. */
export const PlacedMark = () => (
  <svg className="mn-placed-mark" viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="32" r="32" /><path pathLength={1} d="M20 33l8.5 8.5L45 25" /></svg>
);
