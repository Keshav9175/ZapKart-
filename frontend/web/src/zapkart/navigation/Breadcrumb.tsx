import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../primitives/Button';
import { cx, useControllable } from '../core/utils';
import { resolveLink, type LinkLikeProps } from './link';
import { Dropdown, Menu, MenuItem, MenuLabel } from './Menu';

/* -------------------------------------------------------------- Breadcrumb */

export interface BreadcrumbItem extends LinkLikeProps {
  label: ReactNode;
  onClick?: MouseEventHandler<HTMLElement>;
}

export interface BreadcrumbProps extends HTMLAttributes<HTMLElement> {
  /** Ancestors first; the last item is the current page. */
  items: BreadcrumbItem[];
}

/** Where this page sits. Use when a view is two or more levels deep; skip it on top-level pages. */
export function Breadcrumb({ items, className, 'aria-label': label = 'Breadcrumb', ...rest }: BreadcrumbProps) {
  return (
    <nav aria-label={label} className={className} {...rest}>
      <ol className="mn-breadcrumb">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          if (last) return <li key={i} aria-current="page">{it.label}</li>;
          const linked = it.as !== undefined || it.href !== undefined || it.to !== undefined || it.onClick !== undefined;
          if (!linked) return <li key={i}>{it.label}</li>;
          const { Tag, props } = resolveLink({ as: it.as, href: it.href, to: it.to, end: it.end, base: 'mn-breadcrumb-link', active: false });
          return (
            <li key={i}>
              <Tag {...props} onClick={it.onClick}>{it.label}</Tag>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------- Pagination */

/**
 * Page numbers to show: first, last, the current page ± `siblings`, gaps as "gap".
 * A long list always has the same number of places, so the arrows never move while you click.
 */
export function pageRange(page: number, count: number, siblings = 1): Array<number | 'gap'> {
  const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const places = siblings * 2 + 5;
  if (count <= places) return run(1, count);
  const edge = places - 2;
  if (page < edge) return [...run(1, edge), 'gap', count];
  if (page > count - edge + 1) return [1, 'gap', ...run(count - edge + 1, count)];
  return [1, 'gap', ...run(page - siblings, page + siblings), 'gap', count];
}

export interface PaginationProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange'> {
  /** Current page (1-based), controlled. */
  page?: number;
  defaultPage?: number;
  onChange?: (page: number) => void;
  /** Number of pages. Or pass `total` (+ `pageSize`). */
  pageCount?: number;
  /** Total rows; also fills the "1–10 of 248" summary. */
  total?: number;
  pageSize?: number;
  /** Pages shown either side of the current one (default 1). */
  siblings?: number;
  /** Text before the buttons. Defaults to the row range when `total` is set; `false` hides it. */
  summary?: ReactNode | false;
  /** Adds a "20 / page" menu on the left, so people choose how many rows they see. Needs `total` and `pageSize`. */
  onPageSizeChange?: (size: number) => void;
  /** Choices in that menu. */
  pageSizes?: number[];
}

/** Numbered pages with previous / next. Sits under tables, right-aligned. With `onPageSizeChange` it fills the whole table footer. */
export function Pagination({
  page, defaultPage = 1, onChange, pageCount, total, pageSize = 10, siblings = 1, summary, onPageSizeChange, pageSizes = [10, 20, 50, 100], className, 'aria-label': label = 'Pagination', ...rest
}: PaginationProps) {
  const [current, setCurrent] = useControllable(page, defaultPage, onChange);
  const count = Math.max(1, pageCount ?? (total !== undefined ? Math.ceil(total / pageSize) : 1));
  const p = Math.min(Math.max(1, current), count);
  const go = (n: number) => {
    if (n >= 1 && n <= count && n !== p) setCurrent(n);
  };
  let text: ReactNode = summary;
  if (summary === undefined && total !== undefined) {
    const start = total === 0 ? 0 : (p - 1) * pageSize + 1;
    text = <><b>{start}–{Math.min(p * pageSize, total)}</b> of {total}</>;
  }
  return (
    <nav className={cx('mn-pagination', onPageSizeChange && 'mn-pagination--full', className)} aria-label={label} {...rest}>
      {onPageSizeChange && (
        <Dropdown placement="up" trigger={<Button size="sm" className="mn-page-size" iconEnd={ChevronDown} aria-label={`${pageSize} rows per page. Change`}><b>{pageSize}</b><span>/ page</span></Button>}>
          <Menu aria-label="Rows per page">
            <MenuLabel>Rows per page</MenuLabel>
            {pageSizes.map((n) => <MenuItem key={n} selected={n === pageSize} onClick={() => onPageSizeChange(n)}>{n} rows</MenuItem>)}
          </Menu>
        </Dropdown>
      )}
      {text !== false && text !== undefined && <span className="mn-page-range">{text}</span>}
      <button className="mn-page-btn" type="button" aria-label="Previous page" disabled={p <= 1} onClick={() => go(p - 1)}>
        <ChevronLeft aria-hidden />
      </button>
      {pageRange(p, count, siblings).map((n, i) =>
        n === 'gap' ? (
          <span key={`gap-${i}`} className="mn-page-gap" aria-hidden>…</span>
        ) : (
          <button
            key={n}
            className={cx('mn-page-btn mn-page-num', n === p && 'is-active')}
            type="button"
            aria-current={n === p ? 'page' : undefined}
            aria-label={`Page ${n}`}
            onClick={() => go(n)}
          >
            {n}
          </button>
        ),
      )}
      <button className="mn-page-btn" type="button" aria-label="Next page" disabled={p >= count} onClick={() => go(p + 1)}>
        <ChevronRight aria-hidden />
      </button>
    </nav>
  );
}

/* ----------------------------------------------------------------- Stepper */

export interface StepperStep {
  label: ReactNode;
  /** Mark done regardless of position. */
  done?: boolean;
}

export interface StepperProps extends HTMLAttributes<HTMLOListElement> {
  steps: Array<string | StepperStep>;
  /** Index of the current step (0-based). Earlier steps show as done. */
  current: number;
}

/** Progress through a fixed sequence (intake, onboarding). Not navigation: use Tabs for that. */
export function Stepper({ steps, current, className, ...rest }: StepperProps) {
  return (
    <ol className={cx('mn-stepper', className)} {...rest}>
      {steps.map((s, i) => {
        const step = typeof s === 'string' ? { label: s } : s;
        const done = step.done ?? i < current;
        const active = i === current;
        return (
          <li key={i} className={cx(active && 'is-active', !active && done && 'is-done')} aria-current={active ? 'step' : undefined}>
            <span className="mn-step-num">{!active && done ? <Check className="mn-icon--xs" aria-hidden /> : i + 1}</span>
            <span className="mn-step-label">{step.label}</span>
            {!active && done && <span className="u-sr"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}
