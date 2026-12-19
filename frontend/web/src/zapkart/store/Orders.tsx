import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Badge, type BadgeTone } from '../data/Badge';
import { Skeleton } from '../feedback/Progress';
import { rupees } from './format';
import { ProductImage } from './Product';
import type { Tint } from './types';
import './orders.css';

/* -------------------------------------------------------------- OrderSteps */

export interface OrderStepsProps extends HTMLAttributes<HTMLOListElement> {
  steps: { label: string; /** "11:25 am" */ time?: string }[];
  /** The step it is in now. Earlier ones are done. */
  current: number;
}

/** How far an order is, with the time of each step. Fits a phone. */
export function OrderSteps({ steps, current, className, ...rest }: OrderStepsProps) {
  return (
    <ol className={cx('mn-order-steps', className)} aria-label="Order progress" {...rest}>
      {steps.map((s, i) => (
        <li key={s.label} className={cx(i < current && 'is-done', i === current && 'is-now')} aria-current={i === current ? 'step' : undefined}>
          <span>{i <= current && <Check aria-hidden />}</span>
          <strong>{s.label}</strong>
          <span>{s.time}{i < current && <span className="u-sr"> done</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- OrderRow */

export interface StatusLabel { label: string; tone: BadgeTone }
export interface OrderPhoto { name: string; src?: string; tint: Tint; icon: IconType }

export interface OrderRowProps {
  id: string;
  to: string;
  linkAs: ElementType;
  status: StatusLabel;
  note?: StatusLabel;
  /** "Today, 11:20 am · 3 items" */
  meta: ReactNode;
  total: number;
  photos: OrderPhoto[];
  /** One button: Track, or Order again. */
  action?: ReactNode;
}

const SLOTS = 4;

/** One order in a list. The whole row opens it; the button does the next useful thing. */
export function OrderRow({ id, to, linkAs: LinkTag, status, note, meta, total, photos, action }: OrderRowProps) {
  const shown = photos.length > SLOTS ? photos.slice(0, SLOTS - 1) : photos;
  return (
    <li className="mn-order-row">
      <div className="mn-order-row-head">
        <LinkTag to={to}>{id}</LinkTag>
        <Badge tone={status.tone}>{status.label}</Badge>
        {note && <Badge tone={note.tone}>{note.label}</Badge>}
      </div>
      <span className="mn-order-row-total">{rupees(total)}</span>
      <span className="mn-order-row-meta">{meta}</span>
      <div className="mn-order-photos" role="img" aria-label={photos.map((p) => p.name).join(', ')}>
        {shown.map((p) => <ProductImage key={p.name} src={p.src} alt="" tint={p.tint} fallbackIcon={p.icon} />)}
        {photos.length > shown.length && <span aria-hidden>+{photos.length - shown.length}</span>}
      </div>
      {action && <div className="mn-order-row-end">{action}</div>}
    </li>
  );
}

/** Same size as a row, while the list loads. */
export function RowsLoading({ rows = 3, photos }: { rows?: number; photos?: boolean }) {
  return (
    <div className="mn-rows" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mn-order-row">
          <Skeleton width={160} height={20} />
          <Skeleton width={48} height={16} />
          <div className="mn-order-row-meta"><Skeleton width={140} /></div>
          {photos && <div className="mn-order-photos"><Skeleton width={44} height={44} /><Skeleton width={44} height={44} /><Skeleton width={44} height={44} /></div>}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- RequestRow */

export interface RequestRowProps {
  to: string;
  linkAs: ElementType;
  icon: IconType;
  /** "Damaged or not fresh" */
  title: string;
  /** "Order ZK-48328 · Today, 11:09 am" */
  meta: ReactNode;
  status: StatusLabel;
}

/** One support request in a list. */
export function RequestRow({ to, linkAs: LinkTag, icon: Icon, title, meta, status }: RequestRowProps) {
  return (
    <li>
      <LinkTag to={to} className="mn-request-row">
        <Icon aria-hidden />
        <div><strong>{title}</strong><span>{meta}</span></div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </LinkTag>
    </li>
  );
}

/* ------------------------------------------------------------------ FixRow */

/** A refund or a replacement and where it is now. Put inside `.mn-rows`. */
export const FixRow = ({ title, badge, text }: { title: string; badge: StatusLabel; text: string }) => (
  <div className="mn-fix"><strong>{title}</strong><Badge tone={badge.tone}>{badge.label}</Badge><p>{text}</p></div>
);
