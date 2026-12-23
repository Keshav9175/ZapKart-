import { useEffect, useRef, useState, type CSSProperties, type ElementType, type HTMLAttributes } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { prefersStill } from '../core/motion';
import { asset, cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Button, ButtonLink } from '../primitives/Button';
import { IconBox } from '../primitives/IconBox';
import { Text } from '../primitives/Text';
import { rupees } from './format';
import { Price } from './Product';
import type { Category, Tint } from './types';

/* ----------------------------------------------------------- HeroCarousel */

export interface HeroSlide {
  id: string;
  title: string;
  text: string;
  cta: string;
  to: string;
  tint: Tint;
  /** Wide photo whose left side is empty and matches the tint. */
  image?: string;
  /** Product cut-outs, used when there is no photo. */
  cutouts?: string[];
}

export interface HeroCarouselProps extends HTMLAttributes<HTMLElement> {
  slides: HeroSlide[];
  linkAs: ElementType;
  /** Seconds per slide. 0 turns auto-play off. */
  interval?: number;
}

/** Large banner at the top of Home. Swipe, use the arrows, or pause it. Stays still for reduced motion. */
export function HeroCarousel({ slides, linkAs, interval = 7, className, ...rest }: HeroCarouselProps) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => interval > 0 && !prefersStill());
  const [held, setHeld] = useState(false);

  const go = (next: number) => {
    const el = track.current;
    if (!el) return;
    const i = (next + slides.length) % slides.length;
    el.scrollTo({ left: i * el.clientWidth, behavior: prefersStill() ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (!playing || held || slides.length < 2) return;
    const id = window.setTimeout(() => go(index + 1), interval * 1000);
    return () => window.clearTimeout(id);
  });

  return (
    <section
      className={cx('mn-hero', className)}
      aria-roledescription="carousel"
      aria-label="Highlights"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      {...rest}
    >
      <div
        ref={track}
        className="mn-hero-track"
        onScroll={({ currentTarget: el }) => {
          // The width is 0 for a moment while the page is hidden or resized.
          if (el.clientWidth > 0) setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {slides.map((s, i) => (
          <div key={s.id} className={cx('mn-hero-slide', `mn-tint--${s.tint}`)} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} inert={i !== index}>
            <div className="mn-hero-text">
              <h2 className="mn-hero-title">{s.title}</h2>
              <p className="mn-hero-sub">{s.text}</p>
              <ButtonLink as={linkAs} to={s.to} variant="inverse" size="lg" iconEnd={ArrowRight}>{s.cta}</ButtonLink>
            </div>
            {s.image && <img className="mn-hero-photo" src={asset(s.image)} alt="" width={2000} height={857} fetchPriority={i === 0 ? 'high' : 'low'} />}
            {s.cutouts && (
              <div className="mn-hero-cutouts" aria-hidden>
                {s.cutouts.map((src) => <img key={src} src={asset(src)} alt="" width={560} height={560} />)}
              </div>
            )}
          </div>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="mn-hero-controls">
          <Button className="mn-hero-arrow" iconOnly pill size="sm" icon={ChevronLeft} aria-label="Previous banner" onClick={() => go(index - 1)} />
          <span className={cx('mn-hero-dots', playing && !held && 'is-running')} style={{ '--_time': `${interval}s` } as CSSProperties} aria-hidden>
            {slides.map((s, i) => <span key={s.id} className={cx(i === index && 'is-active')} />)}
          </span>
          <Button className="mn-hero-arrow" iconOnly pill size="sm" icon={ChevronRight} aria-label="Next banner" onClick={() => go(index + 1)} />
          {interval > 0 && (
            <Button iconOnly pill size="sm" icon={playing ? Pause : Play} aria-label={playing ? 'Pause banners' : 'Play banners'} onClick={() => setPlaying((p) => !p)} />
          )}
        </div>
      )}
    </section>
  );
}

/* ----------------------------------------------------------- CategoryTile */

export interface CategoryTileProps {
  category: Category;
  linkAs: ElementType;
  to: string;
  /** Lowest price in the category. Leave out when it has no products yet. */
  fromPrice?: number;
  className?: string;
}

/** Picture link to a category with its starting price. */
export function CategoryTile({ category, linkAs: LinkTag, to, fromPrice, className }: CategoryTileProps) {
  return (
    <LinkTag to={to} className={cx('mn-cattile', `mn-tint--${category.tint}`, className)}>
      <span className="mn-cattile-text">
        <span className="mn-cattile-name">{category.name}</span>
        <span className="mn-cattile-from">{fromPrice === undefined ? 'Coming soon' : `From ${rupees(fromPrice)}`}</span>
      </span>
      <img src={asset(category.image)} alt="" width={280} height={280} loading="lazy" decoding="async" />
    </LinkTag>
  );
}

/* -------------------------------------------------------------- OfferCard */

export interface OfferCardProps {
  title: string;
  text: string;
  /** Button-style label. The whole card is the link. */
  cta?: string;
  linkAs: ElementType;
  to: string;
  tint: Tint;
  /** Cut-outs trimmed to the product. Large: the first one stands behind the others, on the right. */
  images: string[];
  /** Big price in the bottom corner. For offers on one product. */
  price?: { price: number; mrp: number };
  size?: 'large' | 'wide' | 'small';
  className?: string;
}

/** Offer tile. Mix sizes inside an <OfferGrid>. */
export function OfferCard({ title, text, cta, linkAs: LinkTag, to, tint, images, price, size = 'small', className }: OfferCardProps) {
  return (
    <LinkTag to={to} className={cx('mn-offer', `mn-offer--${size}`, `mn-tint--${tint}`, className)}>
      <span className="mn-offer-text">
        <span className="mn-offer-title">{title}</span>
        <span className="mn-offer-sub">{text}</span>
        {cta && <span className="mn-offer-cta">{cta}<ArrowRight aria-hidden /></span>}
      </span>
      <span className="mn-offer-images">
        {images.map((src) => <img key={src} src={asset(src)} alt="" loading="lazy" decoding="async" />)}
      </span>
      {price && <Price className="mn-offer-price" price={price.price} mrp={price.mrp} size="lg" />}
    </LinkTag>
  );
}

/** Uneven grid: one large, one wide and two small offers on desktop. */
export function OfferGrid({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('mn-offer-grid', className)} {...rest}>{children}</div>;
}

/* ------------------------------------------------------------ StoryBanner */

export interface StoryBannerProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: string;
  text: string;
  cta: string;
  linkAs: ElementType;
  to: string;
  image: string;
  alt: string;
}

/** Full-width photo with a short story. Breaks up the product rows. */
export function StoryBanner({ title, text, cta, linkAs, to, image, alt, className, ...rest }: StoryBannerProps) {
  return (
    <section className={cx('mn-story', className)} {...rest}>
      <img src={asset(image)} alt={alt} width={2000} height={857} loading="lazy" decoding="async" />
      <div className="mn-story-text">
        <h2 className="mn-story-title">{title}</h2>
        <p>{text}</p>
        <ButtonLink as={linkAs} to={to} variant="primary" size="lg" iconEnd={ArrowRight}>{cta}</ButtonLink>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- TrustStrip */

export interface TrustPoint {
  icon: IconType;
  title: string;
  text: string;
}

/** Reasons to buy here, each with one line of proof. */
export function TrustStrip({ points, className, ...rest }: HTMLAttributes<HTMLUListElement> & { points: TrustPoint[] }) {
  return (
    <ul className={cx('mn-trust', className)} {...rest}>
      {points.map((p) => (
        <li key={p.title}>
          <IconBox icon={p.icon} tone="primary" size="lg" />
          <div>
            <Text as="h3" variant="item-title">{p.title}</Text>
            <Text as="p" variant="meta">{p.text}</Text>
          </div>
        </li>
      ))}
    </ul>
  );
}
