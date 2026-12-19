import { useEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { cx } from '../core/utils';

/* Kbd ---------------------------------------------------------------------- */

/** One keyboard key. */
export function Kbd({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd className={cx('mn-kbd', className)} {...rest}>
      {children}
    </kbd>
  );
}

export interface KeysProps extends HTMLAttributes<HTMLSpanElement> {
  /** Keys pressed together, e.g. ['Ctrl', 'K']. */
  keys: string[];
}

/** A key combination: a row of <Kbd> with a 4px gap. */
export function Keys({ keys, className, ...rest }: KeysProps) {
  return (
    <span className={cx('u-row u-gap-1', className)} style={{ display: 'inline-flex' }} {...rest}>
      {keys.map((k, i) => (
        <Kbd key={i}>{k}</Kbd>
      ))}
    </span>
  );
}

export interface ShortcutListProps extends HTMLAttributes<HTMLDivElement> {
  items: { label: ReactNode; keys: string[] }[];
}

/** Two-column list of actions and their shortcuts (help panels, command palette footers). */
export function ShortcutList({ items, className, ...rest }: ShortcutListProps) {
  return (
    <div className={cx('mn-shortcuts', className)} {...rest}>
      {items.map((it, i) => (
        <div key={i}>
          <span>{it.label}</span>
          <span>
            {it.keys.map((k, j) => (
              <Kbd key={j}>{k}</Kbd>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/* Code --------------------------------------------------------------------- */

/** Inline code: tokens, IDs, codes a user may need to type. */
export function Code({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <code className={cx('mn-code', className)} {...rest}>
      {children}
    </code>
  );
}

/* CopyField ---------------------------------------------------------------- */

export interface CopyFieldProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onCopy'> {
  /** The text shown and copied. */
  value: string;
  /** Button label (also the accessible name). Default "Copy". */
  label?: string;
  /** Called after a successful copy. */
  onCopy?: (value: string) => void;
}

/** Read-only value with a copy button: portal links, API keys, referral codes. Shows a check for 2s. */
export function CopyField({ value, label = 'Copy', onCopy, className, ...rest }: CopyFieldProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
      onCopy?.(value);
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 2000);
  };

  return (
    <div className={cx('mn-copy-field', className)} {...rest}>
      <span>{value}</span>
      <button
        type="button"
        className="mn-btn mn-btn--ghost mn-btn--icon mn-btn--xs"
        onClick={copy}
        aria-label={state === 'copied' ? 'Copied' : label}
        title={state === 'failed' ? 'Copy blocked. Select the text and copy it manually.' : label}
      >
        {state === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
      <span className="u-sr" role="status" aria-live="polite">
        {state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy blocked' : ''}
      </span>
    </div>
  );
}

/* Divider ------------------------------------------------------------------ */

export interface DividerProps extends HTMLAttributes<HTMLElement> {
  /** Vertical 20px rule for toolbars. */
  vertical?: boolean;
}

/** Hairline separator. Horizontal has 16px margin above and below. */
export function Divider({ vertical, className, ...rest }: DividerProps) {
  if (vertical) {
    return <span role="separator" aria-orientation="vertical" className={cx('mn-divider mn-divider--v', className)} {...rest} />;
  }
  return <hr className={cx('mn-divider', className)} {...rest} />;
}

/* ReadMore ----------------------------------------------------------------- */

export type ReadMoreProps =
  | (AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })
  | (ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined });

/** "View all" / "Read more" link at the end of a card or truncated block. Renders a button without href. */
export function ReadMore(props: ReadMoreProps) {
  if (props.href !== undefined) {
    const { className, children, ...rest } = props as AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a className={cx('mn-readmore', className)} {...rest}>
        {children}
      </a>
    );
  }
  const { className, children, type = 'button', ...rest } = props as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={type} className={cx('mn-readmore mn-readmore-btn', className)} {...rest}>
      {children}
    </button>
  );
}

/* Health ------------------------------------------------------------------- */

export interface HealthProps extends HTMLAttributes<HTMLSpanElement> {
  /** success (default) · warning · danger. Status only. */
  tone?: 'success' | 'warning' | 'danger';
  /** Accessible text, e.g. "Eligibility active". */
  label: string;
}

/** A 44×6 status bar for at-a-glance health (eligibility, mailbox warmup). Pair with text where space allows. */
export function Health({ tone = 'success', label, className, ...rest }: HealthProps) {
  return (
    <span
      className={cx('mn-health', tone !== 'success' && `mn-health--${tone}`, className)}
      role="img"
      aria-label={label}
      title={label}
      {...rest}
    />
  );
}
