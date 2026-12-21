import { useState, type FormEvent } from 'react';
import { ChevronRight, TicketPercent } from 'lucide-react';
import { Field } from '../forms/Field';
import { Input } from '../forms/Input';
import { Modal } from '../overlays/Modal';
import { Button } from '../primitives/Button';
import { cx } from '../core/utils';
import { couponTitle } from './offers';
import type { Coupon } from './types';

export interface CouponItemProps {
  coupon: Coupon;
  /** "On orders from ₹99", or why it can't be used yet. */
  note: string;
  disabled?: boolean;
  onUse?: () => void;
}

/** One coupon in the list, with its button. */
export function CouponItem({ coupon, note, disabled, onUse }: CouponItemProps) {
  return (
    <>
      <div><b>{coupon.code}</b><span>{couponTitle(coupon)}</span><small>{note}</small></div>
      <Button size="sm" disabled={disabled} aria-label={`Apply ${coupon.code}`} onClick={onUse}>Apply</Button>
    </>
  );
}

export interface CouponRowProps {
  /** Shown in the list. Others still work when their code is typed. */
  coupons: Coupon[];
  /** The chosen one. */
  applied?: Coupon;
  /** Why the chosen one takes nothing off any more. */
  problem?: string;
  /** Why a code can't be used, or nothing when it works. */
  check: (code: string) => string | undefined;
  /** For a typed code: asks the server about codes the list doesn't have (hidden ones). Same answer as `check`. */
  lookup?: (code: string) => Promise<string | undefined>;
  /** "On orders from ₹99". */
  terms: (coupon: Coupon) => string;
  onChange: (code: string | null) => void;
}

/** One line in the cart. Opens the list of coupons, with a field for a code. */
export function CouponRow({ coupons, applied, problem, check, lookup, terms, onChange }: CouponRowProps) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const close = () => { setOpen(false); setCode(''); setError(undefined); };
  const applyCode = (next: string) => { onChange(next); close(); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const typed = code.trim();
    if (!typed) return setError('Write a coupon code.');
    let why: string | undefined;
    if (lookup) {
      setBusy(true);
      why = await lookup(typed).finally(() => setBusy(false));
    } else why = check(typed);
    if (why) setError(why);
    else applyCode(typed);
  };
  return (
    <>
      <div className={cx('mn-coupon', applied && problem && 'is-off')}>
        <TicketPercent aria-hidden />
        {applied ? (
          <>
            <span aria-live="polite">{problem ? <><b>{applied.code}</b> was taken off. {problem}</> : <><b>{applied.code}</b> applied</>}</span>
            <Button size="sm" variant="ghost" aria-label={problem ? 'Choose another coupon' : `Remove ${applied.code}`} onClick={() => { onChange(null); if (problem) setOpen(true); }}>{problem ? 'Change' : 'Remove'}</Button>
          </>
        ) : <button type="button" onClick={() => setOpen(true)}>Use a coupon<ChevronRight aria-hidden /></button>}
      </div>
      <Modal open={open} onClose={close} title="Coupons">
        <form className="mn-coupon-form" onSubmit={submit} noValidate>
          <Field label="Coupon code" error={error}>
            <Input value={code} autoComplete="off" placeholder="Type a code" onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/\s/g, '')); setError(undefined); }} />
          </Field>
          <Button type="submit" loading={busy}>Apply</Button>
        </form>
        {coupons.length > 0 && (
          <ul className="mn-coupon-list">
            {coupons.map((c) => { const why = check(c.code); return <li key={c.code}><CouponItem coupon={c} note={why ?? terms(c)} disabled={!!why} onUse={() => applyCode(c.code)} /></li>; })}
          </ul>
        )}
      </Modal>
    </>
  );
}
