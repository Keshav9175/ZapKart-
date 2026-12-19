import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Root element. Default `article`; use `section` for dashboard panels with a heading. */
  as?: ElementType;
  /** Hover lift + pointer. Use only when the whole card opens something. */
  interactive?: boolean;
  /** Grey fill, no border: grouped content inside a white panel. */
  subtle?: boolean;
  /** Small resting shadow, for cards that sit on the page background. */
  shadow?: boolean;
  /** Blue ring: the card is the current selection. */
  selected?: boolean;

  /** Shortcut: renders a <CardHeader> with this title. */
  title?: ReactNode;
  /** Icon before the title (shortcut mode). */
  icon?: IconType;
  /** Heading level for the shortcut title. Default h3. */
  titleAs?: ElementType;
  /** Right side of the header (buttons, badges). */
  actions?: ReactNode;
  /** Header without the hairline (charts, compact panels). */
  plainHeader?: boolean;
  /** Shortcut: renders a <CardFooter>. */
  footer?: ReactNode;
  /**
   * In shortcut mode children are wrapped in <CardBody>. Set `flush` to render them
   * edge to edge instead (lists, tables).
   */
  flush?: boolean;
}

/**
 * Surface for one unit of content. Either compose <CardHeader>/<CardBody>/<CardFooter>
 * yourself, or pass `title`, `actions` and `footer` and let the card lay them out.
 */
export function Card({
  as: Tag = 'article', interactive, subtle, shadow, selected, title, icon, titleAs, actions, plainHeader, footer, flush,
  className, children, ...rest
}: CardProps) {
  const shortcut = title != null || actions != null || footer != null;
  return (
    <Tag
      className={cx(
        'mn-card',
        interactive && 'mn-card--interactive',
        subtle && 'mn-card--subtle',
        shadow && 'mn-card--shadow',
        selected && 'is-selected',
        className,
      )}
      {...rest}
    >
      {shortcut ? (
        <>
          {(title != null || actions != null) && (
            <CardHeader plain={plainHeader}>
              {title != null && <CardTitle as={titleAs} icon={icon}>{title}</CardTitle>}
              {actions != null && <CardActions>{actions}</CardActions>}
            </CardHeader>
          )}
          {children != null && (flush ? children : <CardBody>{children}</CardBody>)}
          {footer != null && <CardFooter>{footer}</CardFooter>}
        </>
      ) : (
        children
      )}
    </Tag>
  );
}

export interface CardHeaderProps extends HTMLAttributes<HTMLElement> {
  /** No bottom hairline. */
  plain?: boolean;
}

export function CardHeader({ plain, className, children, ...rest }: CardHeaderProps) {
  return (
    <header className={cx('mn-card-header', plain && 'mn-card-header--plain', className)} {...rest}>
      {children}
    </header>
  );
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: ElementType;
  icon?: IconType;
}

/** Card heading (P1 item title). */
export function CardTitle({ as: Tag = 'h3', icon: Icon, className, children, ...rest }: CardTitleProps) {
  return (
    <Tag className={cx('mn-card-title', className)} {...rest}>
      {Icon && <Icon aria-hidden />}
      {children}
    </Tag>
  );
}

/** Right-aligned header slot. */
export function CardActions({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-card-actions', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-card-body', className)} {...rest}>
      {children}
    </div>
  );
}

/** Supporting text clamped to three lines. */
export function CardText({ className, children, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cx('mn-card-text', className)} {...rest}>
      {children}
    </p>
  );
}

/** Meta row along the bottom: who and when. Put <span className="mn-spacer" /> to push a link right. */
export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <footer className={cx('mn-card-footer', className)} {...rest}>
      {children}
    </footer>
  );
}

/** Responsive grid of cards (auto-fill, 220px minimum). */
export function CardGrid({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-card-grid', className)} {...rest}>
      {children}
    </div>
  );
}
