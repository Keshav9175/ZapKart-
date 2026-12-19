import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';

export interface DescriptionItem {
  term: ReactNode;
  detail: ReactNode;
}

export interface DescriptionListProps extends HTMLAttributes<HTMLDListElement> {
  items: DescriptionItem[];
  /** inline (default): term column + value column · stack: term above value, auto-fill grid. */
  layout?: 'inline' | 'stack';
}

/** Key–value facts: insurance, pharmacy, emergency contact. Terms are P3, values P2. */
export function DescriptionList({ items, layout = 'inline', className, ...rest }: DescriptionListProps) {
  return (
    <dl className={cx('mn-dl', layout === 'stack' && 'mn-dl--stack', className)} {...rest}>
      {items.map((it, i) =>
        layout === 'stack' ? (
          <div key={i}>
            <dt>{it.term}</dt>
            <dd>{it.detail}</dd>
          </div>
        ) : (
          <InlinePair key={i} term={it.term} detail={it.detail} />
        ),
      )}
    </dl>
  );
}

function InlinePair({ term, detail }: DescriptionItem) {
  return (
    <>
      <dt>{term}</dt>
      <dd>{detail}</dd>
    </>
  );
}

export interface MetaItem {
  icon?: IconType;
  label: ReactNode;
}

export interface MetaRowProps extends HTMLAttributes<HTMLDivElement> {
  items: MetaItem[];
}

/** A wrapping row of icon + fact pairs under a title: organisation, location, size. */
export function MetaRow({ items, className, ...rest }: MetaRowProps) {
  return (
    <div className={cx('mn-meta', className)} {...rest}>
      {items.map(({ icon: Icon, label }, i) => (
        <span key={i}>
          {Icon && <Icon aria-hidden />}
          {label}
        </span>
      ))}
    </div>
  );
}
