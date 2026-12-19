import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../core/utils';

export interface FilterPanelProps extends HTMLAttributes<HTMLDivElement> {
  /** Accessible name, e.g. "Filters". */
  label?: string;
}

/** Narrow left-hand column of filters: <FilterSection>s holding plain <Accordion>s. Max 280px wide. */
export function FilterPanel({ label = 'Filters', className, children, ...rest }: FilterPanelProps) {
  return (
    <div className={cx('mn-filter-panel', className)} role="group" aria-label={label} {...rest}>
      {children}
    </div>
  );
}

export interface FilterSectionProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Short blue overline: "Audiences", "Signals". */
  label: ReactNode;
}

/** A labelled group of filters inside a <FilterPanel>. */
export function FilterSection({ label, className, children, ...rest }: FilterSectionProps) {
  const id = useId();
  return (
    <div className={cx('mn-filter-section', className)} role="group" aria-labelledby={id} {...rest}>
      <span id={id} className="mn-filter-section-label">
        {label}
      </span>
      {children}
    </div>
  );
}
