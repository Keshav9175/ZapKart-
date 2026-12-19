import { cx } from '../core/utils';

/** Indeterminate spinner. Pair with text when the wait is longer than a second. */
export function Spinner({ size = 'md', label = 'Loading', className }: { size?: 'md' | 'lg'; label?: string; className?: string }) {
  return <span className={cx('mn-spinner', size === 'lg' && 'mn-spinner--lg', className)} role="status" aria-label={label} />;
}
