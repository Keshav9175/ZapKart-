import { isValidElement, useCallback, useEffect, useId, useRef, useState, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useGlide } from '../core/motion';
import { cx } from '../core/utils';
import { Button, ButtonGroup, ButtonLink } from '../primitives/Button';
import { Skeleton } from '../feedback/Progress';
import { Text } from '../primitives/Text';

/* ---------------------------------------------------------- SectionHeader */

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  text?: ReactNode;
  /** id for the heading, used by aria-labelledby on the section. */
  headingId?: string;
  linkAs?: ElementType;
  /** Destination of the "See all" link. */
  to?: string;
  linkLabel?: string;
  /** Controls on the right, after the link. */
  actions?: ReactNode;
}

/** Title row above every section of a page. */
export function SectionHeader({ title, text, headingId, linkAs, to, linkLabel = 'See all', actions, className, ...rest }: SectionHeaderProps) {
  return (
    <div className={cx('mn-section-head', className)} {...rest}>
      <div>
        <Text as="h2" variant="page-title" id={headingId}>{title}</Text>
        {text && <Text as="p" variant="meta">{text}</Text>}
      </div>
      {to && (
        <ButtonLink {...(linkAs ? { as: linkAs, to } : { href: to })} variant="link" iconEnd={ArrowRight} aria-label={typeof title === 'string' ? `${linkLabel}: ${title}` : undefined}>
          {linkLabel}
        </ButtonLink>
      )}
      {actions}
    </div>
  );
}

/* ------------------------------------------------------------- ProductRow */

export interface ProductRowProps extends Omit<SectionHeaderProps, 'headingId' | 'actions' | 'children'> {
  /** ProductCards. */
  children: ReactNode[];
  /** Filter or slider between the title and the cards. */
  controls?: ReactNode;
}

/** One shelf: a titled row of product cards that scrolls sideways. */
export function ProductRow({ children, controls, className, ...head }: ProductRowProps) {
  const id = useId();
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const start = el.scrollLeft <= 4;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setEdge((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);
  useEffect(measure, [measure, children.length]);
  useGlide(track);

  const page = (direction: 1 | -1) => track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.9, behavior: 'smooth' });

  return (
    <section className={cx('mn-shelf', className)} aria-labelledby={id}>
      <SectionHeader
        {...head}
        headingId={id}
        actions={
          edge.start && edge.end ? undefined : (
            <ButtonGroup className="mn-shelf-nav">
              <Button iconOnly icon={ChevronLeft} aria-label="Scroll back" disabled={edge.start} onClick={() => page(-1)} />
              <Button iconOnly icon={ChevronRight} aria-label="Scroll forward" disabled={edge.end} onClick={() => page(1)} />
            </ButtonGroup>
          )
        }
      />
      {controls}
      <ul ref={track} className="mn-shelf-track" onScroll={measure}>
        {children.map((child, i) => <li key={isValidElement(child) ? (child.key ?? i) : i}>{child}</li>)}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------ ProductGrid */

export interface ProductGridProps extends HTMLAttributes<HTMLUListElement> {
  /** ProductCards. */
  children: ReactNode[];
  /** Show placeholders instead of cards. */
  loading?: boolean;
  /** Leaves room for a filter column next to the grid. */
  narrow?: boolean;
}

/** Product cards in a responsive grid: 2 columns on phones, up to 6 on desktop. */
export function ProductGrid({ children, loading, narrow, className, ...rest }: ProductGridProps) {
  return (
    <ul className={cx('mn-product-grid', narrow && 'mn-product-grid--narrow', className)} aria-busy={loading || undefined} {...rest}>
      {loading
        ? Array.from({ length: 8 }, (_, i) => <li key={i}><ProductCardSkeleton /></li>)
        : children.map((child, i) => <li key={i}>{child}</li>)}
    </ul>
  );
}

/** Loading shape of a ProductCard. */
export function ProductCardSkeleton() {
  return (
    <div className="mn-product" aria-hidden>
      <Skeleton className="mn-product-skeleton-image" height="auto" />
      <div className="mn-product-body">
        <Skeleton width="80%" height={16} />
        <Skeleton width="40%" height={12} />
      </div>
      <div className="mn-product-foot">
        <Skeleton width={56} height={20} />
        <Skeleton height={32} />
      </div>
    </div>
  );
}
