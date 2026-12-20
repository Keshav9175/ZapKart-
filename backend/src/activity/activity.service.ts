import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter } from 'mongoose';
import { Activity, type ActivityArea } from './activity.schema.js';

export interface ActivityEntry {
  /** Who did it. Leave out for the system. */
  by?: { id: number; name: string };
  text: string;
  area: ActivityArea;
  storeId?: number | null;
  target?: { type: string; id: number };
}

export interface ActivityQuery {
  area?: ActivityArea;
  storeId?: number;
  target?: { type: string; id: number };
  /** Only entries older than this (for "load more"). */
  before?: Date;
  limit: number;
  /** For staff who only see some stores: entries of these stores only. undefined = all. */
  onlyStores?: number[];
}

/** Writes and reads the activity log. Other modules call log() after every change. */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger('Activity');

  constructor(@InjectModel(Activity.name) private readonly activities: Model<Activity>) {}

  /** Adds a line. A log failure never breaks the change itself: it is only reported. */
  async log(entry: ActivityEntry): Promise<void> {
    try {
      await this.activities.create({
        byId: entry.by?.id ?? null,
        byName: entry.by?.name ?? 'ZapKart',
        text: entry.text,
        area: entry.area,
        storeId: entry.storeId ?? null,
        target: entry.target ?? null,
        at: new Date(),
      });
    } catch (error) {
      this.logger.error(`Could not write activity "${entry.text}": ${(error as Error).message}`);
    }
  }

  async list(query: ActivityQuery) {
    const filter: QueryFilter<Activity> = {};
    if (query.area) filter.area = query.area;
    if (query.target) Object.assign(filter, { 'target.type': query.target.type, 'target.id': query.target.id });
    if (query.before) filter.at = { $lt: query.before };
    if (query.onlyStores) {
      // Store staff see their stores' entries only, and never ones without a store (those are network-wide).
      filter.storeId = query.storeId !== undefined ? (query.onlyStores.includes(query.storeId) ? query.storeId : -1) : { $in: query.onlyStores };
    } else if (query.storeId !== undefined) {
      filter.storeId = query.storeId;
    }

    // One extra row tells us whether there is a next page.
    const rows = await this.activities.find(filter).sort({ at: -1, _id: -1 }).limit(query.limit + 1).lean();
    const items = rows.slice(0, query.limit).map((row) => ({
      id: String(row._id),
      byId: row.byId,
      byName: row.byName,
      text: row.text,
      area: row.area,
      storeId: row.storeId,
      target: row.target,
      at: row.at.toISOString(),
    }));
    return { items, nextBefore: rows.length > query.limit ? items[items.length - 1].at : null };
  }
}
