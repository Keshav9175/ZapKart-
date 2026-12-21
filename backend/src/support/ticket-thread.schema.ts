import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';

export const messageFroms = ['shopper', 'team', 'note'] as const;
export type MessageFrom = (typeof messageFroms)[number];

export interface ThreadItem { packId: number; name: string; quantity: number }
export interface ThreadMessage {
  _id: Types.ObjectId;
  /** note: only the team sees it. The website never gets notes. */
  from: MessageFrom;
  /** staff.id for team messages and notes, the customer id for the shopper's. */
  byId: number | null;
  byName: string;
  text: string;
  photos: string[];
  /** A note that asks the store something. */
  toStore: boolean;
  at: Date;
}
export interface ThreadEvent { label: string; at: Date; byId: number | null; byName: string }

const ItemSchema = new MongooseSchema<ThreadItem>({ packId: { type: Number, required: true }, name: { type: String, required: true }, quantity: { type: Number, required: true } }, { _id: false });
const MessageSchema = new MongooseSchema<ThreadMessage>({
  from: { type: String, enum: messageFroms, required: true },
  byId: { type: Number, default: null },
  byName: { type: String, required: true },
  text: { type: String, default: '' }, // may be empty when photos were sent
  photos: { type: [String], default: [] },
  toStore: { type: Boolean, default: false },
  at: { type: Date, required: true },
});
const EventSchema = new MongooseSchema<ThreadEvent>({ label: { type: String, required: true }, at: { type: Date, required: true }, byId: { type: Number, default: null }, byName: { type: String, required: true } }, { _id: false });

/**
 * The conversation of one ticket (MongoDB collection "ticket_threads"). The ticket's status, store and
 * person in charge live in MySQL (tickets); the words, photos and history live here, one document per ticket.
 */
@Schema({ collection: 'ticket_threads', versionKey: false })
export class TicketThread {
  /** tickets.id in MySQL. */
  @Prop({ type: Number, required: true, unique: true })
  ticketId!: number;

  /** The affected items, copied with their names when the ticket was made. */
  @Prop({ type: [ItemSchema], default: [] })
  items!: ThreadItem[];

  @Prop({ type: [MessageSchema], default: [] })
  messages!: ThreadMessage[];

  @Prop({ type: [EventSchema], default: [] })
  events!: ThreadEvent[];
}

export type TicketThreadDocument = HydratedDocument<TicketThread>;
export const TicketThreadSchema = SchemaFactory.createForClass(TicketThread);
