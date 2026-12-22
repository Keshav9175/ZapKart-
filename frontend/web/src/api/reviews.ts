/** Product reviews (Phase 9). Anyone can read them; writing needs a delivered order with the product. */
import type { Review } from '@/zapkart/store/types';
import { authed } from './account';
import { api } from './client';

export interface ApiReview { id: string; name: string; rating: number; title: string; text: string; at: string }
/** `stars`: how many gave 5, 4, 3, 2 and 1. */
export interface ReviewTotals { rating: number; count: number; stars: number[] }
export interface MyReview { canReview: boolean; review: ApiReview | null }

const list = (slug: string) => `/products/${encodeURIComponent(slug)}/reviews`;
const mine = (slug: string) => `/me/reviews/${encodeURIComponent(slug)}`;

export const getReviews = (slug: string, after?: string) =>
  api<{ summary: ReviewTotals; reviews: ApiReview[]; next: string | null }>(`${list(slug)}${after ? `?after=${after}` : ''}`);
export const getMyReview = (slug: string) => authed<MyReview>(mine(slug));
export const saveMyReview = (slug: string, body: { rating: number; title: string; text: string }) =>
  authed<{ review: ApiReview; summary: ReviewTotals }>(mine(slug), { method: 'PUT', body });
export const deleteMyReview = (slug: string) => authed<ReviewTotals>(mine(slug), { method: 'DELETE' });

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
/** API shape → what ReviewCard shows. */
export const toReview = (r: ApiReview, productId: string): Review => ({ ...r, productId, date: day.format(new Date(r.at)) });

/** Counts → whole percents for the bars. */
export function spreadOf({ stars, count }: ReviewTotals): [number, number, number, number, number] {
  const p = (i: number) => (count ? Math.round(((stars[i] ?? 0) / count) * 100) : 0);
  return [p(0), p(1), p(2), p(3), p(4)];
}
