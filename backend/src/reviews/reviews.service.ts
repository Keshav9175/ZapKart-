import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import { Types, type Model } from 'mongoose';
import { MYSQL } from '../database/mysql.provider.js';
import { Review } from './review.schema.js';
import type { ReviewInput, ReviewListQuery, ReviewSummaryView, ReviewView } from './reviews.schemas.js';

const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

const toView = (r: Review): ReviewView => ({ id: String(r._id), name: r.name, rating: r.rating, title: r.title, text: r.text, at: r.createdAt.toISOString() });

/** Product reviews: the words live in MongoDB, "did they buy it?" and the average live in MySQL. */
@Injectable()
export class ReviewsService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
  ) {}

  /** Newest first, a page at a time, with the stars of ALL reviews of the product. */
  async list(slug: string, { after, limit }: ReviewListQuery) {
    const productId = await this.productId(slug);
    // "after" is the last review the shopper has. Reviews can share a time, so the id decides between those
    const last = after ? await this.reviews.findOne({ _id: new Types.ObjectId(after), productId }).lean() : null;
    if (after && !last) throw new BadRequestException({ code: 'INVALID_INPUT', message: 'Load the reviews again.', field: 'after' });
    const older = last ? { $or: [{ createdAt: { $lt: last.createdAt } }, { createdAt: last.createdAt, _id: { $lt: last._id } }] } : {};
    const [rows, summary] = await Promise.all([
      this.reviews.find({ productId, ...older }).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean(), // one extra: is there more?
      this.summary(productId),
    ]);
    const page = rows.slice(0, limit);
    return { summary, reviews: page.map(toView), next: rows.length > limit ? String(page[page.length - 1]._id) : null };
  }

  /** What this shopper wrote about a product, and whether they may write. */
  async mine(customerId: number, slug: string) {
    const productId = await this.productId(slug);
    const [orderId, review] = await Promise.all([this.boughtIn(customerId, productId), this.reviews.findOne({ productId, customerId }).lean()]);
    return { canReview: orderId !== null, review: review ? toView(review) : null };
  }

  /** Writes the review, or changes the one they wrote before. */
  async save(customerId: number, slug: string, input: ReviewInput) {
    const productId = await this.productId(slug);
    const [orderId, customer] = await Promise.all([
      this.boughtIn(customerId, productId),
      this.db('customers').where({ id: customerId }).first<{ first_name: string | null; last_name: string | null; blocked: number } | undefined>('first_name', 'last_name', 'blocked'),
    ]);
    if (!customer || customer.blocked) throw new ForbiddenException({ code: 'BLOCKED', message: 'This account can’t write reviews. Please contact support.' });
    if (orderId === null) throw new ForbiddenException({ code: 'NOT_BOUGHT', message: 'You can review this after it has been delivered to you.' });

    // Everyone can read it, so only the first letter of the last name
    const name = [customer.first_name, customer.last_name && `${customer.last_name.charAt(0)}.`].filter(Boolean).join(' ') || 'ZapKart shopper';
    const write = () =>
      this.reviews.findOneAndUpdate({ productId, customerId }, { $set: { ...input, name, orderId } }, { upsert: true, returnDocument: 'after', runValidators: true }).lean();
    // Two clicks at once can both try to create it. The second one then finds it and changes it
    const review = await write().catch((error: unknown) => { if (isDuplicate(error)) return write(); throw error; });
    return { review: toView(review as Review), summary: await this.refreshRating(productId) };
  }

  async remove(customerId: number, slug: string): Promise<ReviewSummaryView> {
    const productId = await this.productId(slug);
    const { deletedCount } = await this.reviews.deleteOne({ productId, customerId });
    if (!deletedCount) throw new NotFoundException({ code: 'NO_REVIEW', message: 'You haven’t reviewed this product.' });
    return this.refreshRating(productId);
  }

  private async productId(slug: string): Promise<number> {
    const product = await this.db('products').where({ slug, status: 'live' }).first<{ id: number } | undefined>('id');
    if (!product) throw new NotFoundException({ code: 'NO_PRODUCT', message: 'We can’t find this product.' });
    return Number(product.id);
  }

  /** Their newest delivered order with this product, or null. */
  private async boughtIn(customerId: number, productId: number): Promise<number | null> {
    const row = await this.db('order_items as i').join('orders as o', 'o.id', 'i.order_id')
      .where({ 'o.customer_id': customerId, 'o.status': 'delivered', 'i.product_id': productId })
      .orderBy('o.id', 'desc').first<{ id: number } | undefined>('o.id');
    return row ? Number(row.id) : null;
  }

  private async summary(productId: number): Promise<ReviewSummaryView> {
    const groups = await this.reviews.aggregate<{ _id: number; n: number }>([{ $match: { productId } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]);
    const stars = [5, 4, 3, 2, 1].map((s) => groups.find((g) => g._id === s)?.n ?? 0);
    const count = stars.reduce((a, b) => a + b, 0);
    const points = stars.reduce((sum, n, i) => sum + n * (5 - i), 0);
    return { rating: count ? Math.round((points / count) * 10) / 10 : 0, count, stars };
  }

  /**
   * Copies the average to MySQL. The product row is locked while counting, so two reviews
   * at the same moment can't overwrite each other with an older count.
   */
  private refreshRating(productId: number): Promise<ReviewSummaryView> {
    return this.db.transaction(async (trx) => {
      await trx('products').where({ id: productId }).forUpdate().first('id');
      const summary = await this.summary(productId);
      // updated_at stays: a review is not an edit of the product
      await trx('products').where({ id: productId }).update({ rating_avg: summary.rating, rating_count: summary.count, updated_at: trx.ref('updated_at') });
      return summary;
    });
  }
}
