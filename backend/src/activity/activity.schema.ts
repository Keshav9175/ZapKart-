import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument } from 'mongoose';

/** { type, id } as its own small schema: a field called "type" would otherwise be read as Mongoose's type option. */
const TargetSchema = new MongooseSchema({ type: { type: String, required: true }, id: { type: Number, required: true } }, { _id: false });

export const activityAreas = ['orders', 'inventory', 'products', 'stores', 'staff', 'settings', 'support', 'offers', 'payouts'] as const;
export type ActivityArea = (typeof activityAreas)[number];

/**
 * One line of the activity log (MongoDB collection "activities"): who changed what, and when.
 * Only ever inserted, never edited.
 */
@Schema({ collection: 'activities', versionKey: false })
export class Activity {
  /** staff.id, or null when the system did it (an auto-pause, for example). */
  @Prop({ type: Number, default: null })
  byId!: number | null;

  /** The name at that time, so the log still reads well after the person leaves. */
  @Prop({ type: String, default: 'ZapKart' })
  byName!: string;

  /** "Raised the free delivery limit from ₹149 to ₹199". */
  @Prop({ type: String, required: true })
  text!: string;

  @Prop({ type: String, required: true, enum: activityAreas })
  area!: ActivityArea;

  /** Set when the change belongs to one store, so that store's team sees it. */
  @Prop({ type: Number, default: null })
  storeId!: number | null;

  /** What was changed, for a link: { type: 'order', id: 48351 }. */
  @Prop({ type: TargetSchema, default: null })
  target!: { type: string; id: number } | null;

  @Prop({ type: Date, required: true, default: () => new Date() })
  at!: Date;
}

export type ActivityDocument = HydratedDocument<Activity>;
export const ActivitySchema = SchemaFactory.createForClass(Activity);
ActivitySchema.index({ at: -1 }); // newest first
ActivitySchema.index({ storeId: 1, at: -1 }); // one store
ActivitySchema.index({ area: 1, at: -1 }); // filter by area
ActivitySchema.index({ 'target.type': 1, 'target.id': 1, at: -1 }); // history of one thing
