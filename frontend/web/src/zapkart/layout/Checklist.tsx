import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useControllable } from '../core/utils';

export interface ChecklistItem {
  id: string;
  label: ReactNode;
  /** Second line in smaller, quieter text. */
  description?: ReactNode;
  disabled?: boolean;
}

export interface ChecklistProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'title'> {
  items: ChecklistItem[];
  /** Ids of done items (controlled). */
  value?: string[];
  defaultValue?: string[];
  onChange?: (done: string[]) => void;
  /** Heading above the progress bar. */
  title?: ReactNode;
  /** Show "n of m done" and a progress bar. Default true for interactive lists. */
  showProgress?: boolean;
  /**
   * Static list with green check bullets (plan features, "what's included").
   * No checkboxes, no progress.
   */
  readOnly?: boolean;
}

/**
 * A list of tasks people tick off (pre-visit prep, onboarding) with progress,
 * or, with `readOnly`, a static list of green-checked points.
 */
export function Checklist({
  items, value, defaultValue = [], onChange, title, showProgress = true, readOnly, className, ...rest
}: ChecklistProps) {
  const [done, setDone] = useControllable(value, defaultValue, onChange);
  const titleId = useId();

  if (readOnly) {
    return (
      <div className={className} {...rest}>
        {title && <span className="mn-t-label">{title}</span>}
        <ul className="mn-checklist">
          {items.map((it) => (
            <li key={it.id}>
              <span>
                {it.label}
                {it.description && <small className="mn-checklist-desc">{it.description}</small>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const count = items.filter((it) => done.includes(it.id)).length;
  const pct = items.length ? Math.round((count / items.length) * 100) : 0;
  const complete = items.length > 0 && count === items.length;
  const toggle = (id: string, on: boolean) => setDone(on ? [...done, id] : done.filter((x) => x !== id));

  return (
    <div className={cx('mn-tasklist', complete && 'is-done', className)} role="group" aria-labelledby={title ? titleId : undefined} {...rest}>
      {(title || showProgress) && (
        <div className="mn-tasklist-head">
          {title && <span id={titleId} className="mn-t-label">{title}</span>}
          {showProgress && (
            <span className="mn-t-meta">
              {count} of {items.length} done
            </span>
          )}
        </div>
      )}
      {showProgress && (
        <div
          className={cx('mn-progress', 'mn-progress--sm', complete && 'mn-progress--success')}
          role="progressbar"
          aria-label={typeof title === 'string' ? `${title} progress` : 'Checklist progress'}
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={count}
          aria-valuetext={`${count} of ${items.length} done`}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="mn-tasklist-items">
        {items.map((it) => {
          const on = done.includes(it.id);
          return (
            <li key={it.id} className={cx('mn-tasklist-item', on && 'is-done')}>
              <label className="mn-check">
                <input
                  className="mn-checkbox"
                  type="checkbox"
                  checked={on}
                  disabled={it.disabled}
                  onChange={(e) => toggle(it.id, e.target.checked)}
                />
                <span>
                  <span className="mn-tasklist-text">{it.label}</span>
                  {it.description && <small>{it.description}</small>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
