import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Progress } from '../feedback/Progress';
import { Rating } from '../forms/OTPInput';
import { Avatar } from '../primitives/Avatar';
import { Text } from '../primitives/Text';
import { Price, ProductImage } from './Product';
import type { Pack, Review, Tint } from './types';

/* --------------------------------------------------------- ProductGallery */

export interface ProductGalleryProps extends HTMLAttributes<HTMLDivElement> {
  /** Product name, used for alt text. */
  name: string;
  /** Photo paths. An empty list shows the category icon. */
  images: string[];
  tint: Tint;
  fallbackIcon: IconType;
}

/** Large photo with thumbnails. Thumbnails only appear when there is more than one photo. */
export function ProductGallery({ name, images, tint, fallbackIcon, className, children, ...rest }: ProductGalleryProps) {
  const [index, setIndex] = useState(0);
  const tints: Tint[] = [tint, 'oat', 'butter', 'sky'];
  return (
    <div className={cx('mn-gallery', className)} {...rest}>
      <ProductImage src={images[index]} alt={images.length > 1 ? `${name}, photo ${index + 1} of ${images.length}` : name} tint={tints[index % tints.length]} fallbackIcon={fallbackIcon} eager>
        {children}
      </ProductImage>
      {images.length > 1 && (
        <div className="mn-gallery-thumbs" role="group" aria-label="Photos">
          {images.map((src, i) => (
            <button key={i} type="button" aria-label={`Show photo ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <ProductImage src={src} alt="" tint={tints[i % tints.length]} fallbackIcon={fallbackIcon} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- ReviewSummary */

export interface ReviewSummaryProps extends HTMLAttributes<HTMLDivElement> {
  rating: number;
  count: number;
  /** Share of 5, 4, 3, 2 and 1 star ratings, in percent. */
  spread: [number, number, number, number, number];
}

/** Average rating and how it is spread. */
export function ReviewSummary({ rating, count, spread, className, ...rest }: ReviewSummaryProps) {
  return (
    <div className={cx('mn-review-summary', className)} {...rest}>
      <div className="mn-review-score">
        <Text variant="data-lg">{rating.toFixed(1)}</Text>
        <Rating readOnly value={Math.round(rating)} aria-label={`${rating.toFixed(1)} out of 5 stars`} />
        <Text variant="caption">{count.toLocaleString('en-IN')} {count === 1 ? 'rating' : 'ratings'}</Text>
      </div>
      <ul>
        {spread.map((percent, i) => (
          <li key={i}>
            <span>{5 - i} star</span>
            <Progress value={percent} label={`${5 - i} star ratings`} />
            <span className="u-num">{percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------- ReviewCard */

export interface ReviewCardProps extends HTMLAttributes<HTMLElement> {
  review: Review;
}

/** One customer review. */
export function ReviewCard({ review, className, ...rest }: ReviewCardProps) {
  return (
    <article className={cx('mn-review', className)} {...rest}>
      <header>
        <Avatar name={review.name} size="md" />
        <div>
          <Text variant="item-title">{review.name}</Text>
          <Text variant="caption">{review.date}</Text>
        </div>
        <Rating readOnly value={review.rating} />
      </header>
      {review.title && <Text as="h3" variant="item-title">{review.title}</Text>}
      {review.text && <Text variant="body">{review.text}</Text>}
    </article>
  );
}

/* ----------------------------------------------------------- StickyBuyBar */

export interface StickyBuyBarProps {
  pack: Pack;
  /** AddToCart, size lg. */
  action: ReactNode;
  /** Show in the page flow, for the component preview. */
  inline?: boolean;
}

/** Price and add button that stay in reach at the bottom of phone screens. */
export function StickyBuyBar({ pack, action, inline }: StickyBuyBarProps) {
  return (
    <div className={cx('mn-buybar', inline && 'is-inline')}>
      <div>
        <Text variant="caption">{pack.label}</Text>
        <Price price={pack.price} mrp={pack.mrp} />
      </div>
      {action}
    </div>
  );
}
