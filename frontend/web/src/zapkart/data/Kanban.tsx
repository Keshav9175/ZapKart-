import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { Count } from './Indicators';

/** Horizontally scrolling board of columns (prior auths, referrals, tasks by stage). */
export function Kanban({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-board', className)} {...rest}>
      {children}
    </div>
  );
}

export interface KanbanColumnProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Stage name. */
  title: ReactNode;
  /** Number of cards in the stage (may exceed what is shown). */
  count?: ReactNode;
}

/** One stage column with a header and count. */
export function KanbanColumn({ title, count, className, children, ...rest }: KanbanColumnProps) {
  return (
    <section className={cx('mn-board-col', className)} {...rest}>
      <h3 className="mn-board-head" style={{ margin: 0 }}>
        {title}
        {count != null && <Count>{count}</Count>}
      </h3>
      {children}
    </section>
  );
}

export interface KanbanCardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** What the card is (P1). */
  title: ReactNode;
  /** Who / which payer (P3). */
  sub?: ReactNode;
  /** Bottom row: one tag, an assignee avatar. */
  footer?: ReactNode;
}

/** A card in a <KanbanColumn>. */
export function KanbanCard({ title, sub, footer, className, children, ...rest }: KanbanCardProps) {
  return (
    <div className={cx('mn-board-card', className)} {...rest}>
      <strong>{title}</strong>
      {sub != null && <span className="u-muted">{sub}</span>}
      {children}
      {footer != null && <div className="u-row u-between">{footer}</div>}
    </div>
  );
}
