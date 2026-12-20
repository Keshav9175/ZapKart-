import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

/**
 * The long text of one product page (MongoDB collection "product_content").
 * Prices, packs and the name are in MySQL. This is only what the product page shows below them.
 */
@Schema({ collection: 'product_content' })
export class ProductContent {
  /** products.id in MySQL. One document per product. */
  @Prop({ type: Number, required: true, unique: true })
  productId!: number;

  /** "About this product". */
  @Prop({ type: String, default: '' })
  description!: string;

  /** Bullet points. */
  @Prop({ type: [String], default: [] })
  highlights!: string[];

  /** Shelf life, storage, country of origin... _id: false = no extra id on each fact. */
  @Prop({ type: [{ _id: false, term: String, detail: String }], default: [] })
  facts!: { term: string; detail: string }[];

  /** Gallery photos. products.image_url is the first one. */
  @Prop({ type: [String], default: [] })
  images!: string[];

  /** Anything only some categories have: { fatPercent: 3 } for milk, { hairType: 'dry' } for shampoo. */
  @Prop({ type: Object, default: {} })
  attributes!: Record<string, unknown>;
}

export type ProductContentDocument = HydratedDocument<ProductContent>;
export const ProductContentSchema = SchemaFactory.createForClass(ProductContent);
