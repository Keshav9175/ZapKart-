import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import { SettingsService } from '../settings/settings.service.js';

/** More orders waiting than this: the store stops taking new ones. */
export const PAUSE_ABOVE = 25;
/** Down to this many: it opens again. The gap stops it from flipping on and off with every order. */
export const REOPEN_AT = 15;
export const AUTO_PAUSE_REASON = 'Too many orders waiting';

interface Row { id: number; name: string; status: string; auto_pause: 'paused' | 'kept_open' | null; waiting: number | string }

/** Makes a store inactive when it falls behind, and active again once it caught up. */
@Injectable()
export class AutoPauseService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly settings: SettingsService,
    private readonly activity: ActivityService,
  ) {}

  async run(): Promise<void> {
    const { autoPause } = await this.settings.get();
    // Waiting = placed and not delivered yet: the same count as "Waiting now" in the admin
    const waiting = this.db('orders').whereNotIn('status', ['delivered', 'cancelled']).whereNotIn('payment_state', ['pending', 'failed'])
      .groupBy('store_id').select('store_id', this.db.raw('COUNT(*) as n')).as('w');
    const stores: Row[] = await this.db('stores as s').leftJoin(waiting, 'w.store_id', 's.id').whereIn('s.status', ['open', 'paused'])
      .select('s.id', 's.name', 's.status', 's.auto_pause', this.db.raw('COALESCE(w.n, 0) as waiting'));

    for (const s of stores) {
      const n = Number(s.waiting);
      const caughtUp = n <= REOPEN_AT;
      if (s.auto_pause === 'paused' && s.status === 'paused' && (caughtUp || !autoPause)) {
        // Only while it is still OUR pause: someone may have changed the store a moment ago
        const done = await this.db('stores').where({ id: s.id, status: 'paused', auto_pause: 'paused' }).update({ status: 'open', pause_reason: null, auto_pause: null });
        if (done) await this.log(s, `Made ${s.name} active again: ${autoPause ? `${n === 1 ? '1 order' : `${n} orders`} waiting` : 'the automatic pause was turned off'}`);
      } else if (autoPause && s.status === 'open' && s.auto_pause === null && n > PAUSE_ABOVE) {
        const done = await this.db('stores').where({ id: s.id, status: 'open' }).whereNull('auto_pause').update({ status: 'paused', pause_reason: AUTO_PAUSE_REASON, auto_pause: 'paused' });
        if (done) await this.log(s, `Made ${s.name} inactive: ${n} orders waiting`);
      } else if (s.auto_pause === 'kept_open' && (caughtUp || !autoPause)) {
        await this.db('stores').where({ id: s.id, auto_pause: 'kept_open' }).update({ auto_pause: null });
      }
    }
  }

  private log(s: Row, text: string) {
    return this.activity.log({ area: 'stores', text, storeId: Number(s.id), target: { type: 'store', id: Number(s.id) } });
  }
}
