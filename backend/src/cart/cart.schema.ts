import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

export interface SavedLine { productId: number; packId: number; quantity: number }

const LineSchema = new MongooseSchema<SavedLine>({
  productId: { type: Number, required: true },
  packId: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

/**
 * The cart of one logged-in shopper (MongoDB collection "carts"), so it follows them from phone to laptop.
 * No prices here: they are always read fresh from MySQL.
 * MongoDB deletes it by itself 30 days after the last change (TTL index).
 */
@Schema({ collection: 'carts', versionKey: false })
export class Cart {
  _id!: Types.ObjectId;

  /** customers.id in MySQL. One cart per shopper. */
  @Prop({ type: Number, required: true, unique: true })
  customerId!: number;

  @Prop({ type: [LineSchema], default: [] })
  lines!: SavedLine[];

  @Prop({ type: String, default: null })
  couponCode!: string | null;

  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;
}

export type CartDocument = HydratedDocument<Cart>;
export const CartSchema = SchemaFactory.createForClass(Cart);
