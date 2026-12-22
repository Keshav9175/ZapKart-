import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

/**
 * One login code (MongoDB collection "otps").
 * The code itself is never saved, only a hash of it.
 * MongoDB deletes the document by itself once expiresAt has passed (TTL index).
 */
@Schema({ collection: 'otps', timestamps: { createdAt: true, updatedAt: false } })
export class Otp {
  /** What the code is for: the email that is logging in, or "change-phone:12:9876543210" on the profile page. */
  @Prop({ type: String, required: true, index: true })
  target!: string;

  @Prop({ type: String, required: true })
  codeHash!: string;

  /** Tries so far. After 5 the code stops working. */
  @Prop({ type: Number, default: 0 })
  attempts!: number;

  /** expires: 0 = MongoDB deletes it at this time (checked about once a minute). */
  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;

  createdAt!: Date;
}

export type OtpDocument = HydratedDocument<Otp>;
export const OtpSchema = SchemaFactory.createForClass(Otp);
