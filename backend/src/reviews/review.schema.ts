import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument, Types } from 'mongoose';

/**
 * One shopper's stars and words about one product (MongoDB collection "reviews").
 * The average is copied to MySQL (products.rating_avg, rating_count), so lists don't need MongoDB.
 */
@Schema({ collection: 'reviews', timestamps: true, versionKey: false })
export class Review {
  _id!: Types.ObjectId;

  /** products.id in MySQL. */
  @Prop({ type: Number, required: true })
  productId!: number;

  /** customers.id in MySQL. Below zero: a sample review from the seed. */
  @Prop({ type: Number, required: true })
  customerId!: number;

  /** orders.id: the order it was delivered in. */
  @Prop({ type: Number, default: null })
  orderId!: number | null;

  /** The name shown with it, copied when it was written: "Sneha P." */
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ type: String, default: '' })
  title!: string;

  @Prop({ type: String, default: '' })
  text!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type ReviewDocument = HydratedDocument<Review>;
export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ productId: 1, createdAt: -1, _id: -1 }); // a product's newest reviews
ReviewSchema.index({ productId: 1, customerId: 1 }, { unique: true }); // one review per shopper per product
