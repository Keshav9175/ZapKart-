import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ElementType, type ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType, Size } from '../core/types';

export type ButtonVariant =
  | 'primary' | 'secondary' | 'soft' | 'ghost' | 'tint' | 'inverse'
  | 'ai' | 'danger' | 'danger-ghost' | 'link';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = the one main action in a region · ai = runs AI only · danger = destructive only. */
  variant?: ButtonVariant;
  /** xs 24 · sm 28 · md 32 (default) · lg 40 · xl 48. */
  size?: Size;
  /** Icon before the label. */
  icon?: IconType;
  /** Icon after the label (e.g. ArrowUpRight for outbound links). */
  iconEnd?: IconType;
  /** Square icon-only button. Pass an aria-label. */
  iconOnly?: boolean;
  pill?: boolean;
  block?: boolean;
  loading?: boolean;
  /** Keyboard hint rendered as <Kbd> after the label. */
  shortcut?: ReactNode;
}

/** The action primitive. One primary per region; secondary is the toolbar workhorse. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconEnd: IconEnd, iconOnly, pill, block, loading, shortcut, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'mn-btn',
        `mn-btn--${variant}`,
        size !== 'md' && `mn-btn--${size}`,
        iconOnly && 'mn-btn--icon',
        pill && 'mn-btn--pill',
        block && 'mn-btn--block',
        loading && 'is-loading',
        className,
      )}
      aria-busy={loading || undefined}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
      {IconEnd && <IconEnd aria-hidden />}
      {shortcut && <span className="mn-kbd">{shortcut}</span>}
    </button>
  );
});

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Link component to render, e.g. react-router `Link`. Defaults to <a>. */
  as?: ElementType;
  /** Route for router links (`as={Link} to="/patients"`). */
  to?: string;
  variant?: ButtonVariant;
  size?: Size;
  icon?: IconType;
  iconEnd?: IconType;
  iconOnly?: boolean;
  pill?: boolean;
  block?: boolean;
  shortcut?: ReactNode;
}

/** A link that looks like a button: navigation, not an action. `<ButtonLink as={Link} to="/schedule">Open schedule</ButtonLink>` */
export function ButtonLink({ as: Tag = 'a', variant = 'secondary', size = 'md', icon: Icon, iconEnd: IconEnd, iconOnly, pill, block, shortcut, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Tag
      className={cx('mn-btn', `mn-btn--${variant}`, size !== 'md' && `mn-btn--${size}`, iconOnly && 'mn-btn--icon', pill && 'mn-btn--pill', block && 'mn-btn--block', className)}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
      {IconEnd && <IconEnd aria-hidden />}
      {shortcut && <span className="mn-kbd">{shortcut}</span>}
    </Tag>
  );
}

/** Joined buttons: pagers, split buttons, formatting toolbars. */
export function ButtonGroup({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-btn-group', className)} role="group" {...rest}>
      {children}
    </div>
  );
}

/** The small ✕ used in modal, drawer and sheet headers. */
export function CloseButton({ label = 'Close', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label?: string }) {
  return (
    <button type="button" className={cx('mn-close', className)} aria-label={label} {...rest}>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide" aria-hidden>
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    </button>
  );
}
