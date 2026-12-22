import type { Knex } from 'knex';
import { checkSampleData } from '../sample-data.ts'; // .ts: knex runs this file directly with Node

// The design's sample coupons (frontend/web/src/data/offers.ts), for development.
// Runs after stores.ts (seeds run in name order), so the stores and categories it points at exist.
// The design kept its clock on 15 Dec 2026. Each date here is moved by the same number of whole days, so
// "today" is the day the seed runs (live offers are live, upcoming ones upcoming, ended ones ended)
// and the times stay as designed (midnight, 11:59 pm).
// Safe to run again: a code that exists is left alone.

const DAY = 86_400_000;
const DESIGN_NOW = new Date('2026-12-15T11:40:00+05:30').getTime();
const shift = Math.round((Date.now() - DESIGN_NOW) / DAY) * DAY;
/** A date of the design, in India time, moved to the same place relative to now. */
const at = (day: number, month: number, hour = 0, minute = 0, year = 2026) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const design = new Date(`${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+05:30`).getTime();
  return new Date(design + shift);
};
const yearEnd = () => at(31, 12, 23, 59);

interface SeedCoupon {
  code: string;
  kind: 'amount' | 'percent' | 'delivery';
  amount?: number; // rupees
  percent?: number;
  upTo?: number; // rupees
  minOrder: number; // rupees
  startsAt: Date;
  endsAt: Date;
  totalUses?: number;
  used?: number;
  perShopper?: number;
  newOnly?: boolean;
  hidden?: boolean;
  paused?: boolean;
  stores?: string[]; // store slugs
  categories?: string[]; // category slugs
}

const coupons = (): SeedCoupon[] => [
  { code: 'FRESH10', kind: 'percent', percent: 10, upTo: 50, minOrder: 99, startsAt: at(16, 11), endsAt: yearEnd(), perShopper: 5 },
  { code: 'SAVE30', kind: 'amount', amount: 30, minOrder: 299, startsAt: at(16, 11), endsAt: yearEnd(), perShopper: 3 },
  { code: 'BIG75', kind: 'amount', amount: 75, minOrder: 599, startsAt: at(16, 11), endsAt: yearEnd(), totalUses: 2500, perShopper: 2 },
  { code: 'FREEDEL', kind: 'delivery', minOrder: 99, startsAt: at(1, 12), endsAt: yearEnd(), totalUses: 1000, perShopper: 3 },
  { code: 'DAIRY20', kind: 'percent', percent: 20, upTo: 40, minOrder: 149, startsAt: at(7, 12), endsAt: at(20, 12, 23, 59), perShopper: 2, categories: ['dairy'] },
  { code: 'WELCOME50', kind: 'amount', amount: 50, minOrder: 199, startsAt: at(16, 11), endsAt: at(31, 1, 23, 59, 2027), perShopper: 1, newOnly: true },
  { code: 'KORA40', kind: 'amount', amount: 40, minOrder: 249, startsAt: at(5, 12), endsAt: at(25, 12, 23, 59), totalUses: 400, perShopper: 1, stores: ['koramangala', 'hsr'], hidden: true },
  { code: 'FLASH60', kind: 'amount', amount: 60, minOrder: 399, startsAt: at(11, 12, 18), endsAt: at(20, 12, 23, 59), totalUses: 60, used: 60, perShopper: 1, hidden: true },
  { code: 'WEEKEND15', kind: 'percent', percent: 15, upTo: 75, minOrder: 299, startsAt: at(28, 11), endsAt: at(27, 12, 23, 59), perShopper: 2, paused: true },
  { code: 'NEWYEAR100', kind: 'amount', amount: 100, minOrder: 799, startsAt: at(31, 12, 6), endsAt: at(2, 1, 23, 59, 2027), totalUses: 1000, perShopper: 1 },
  { code: 'SNACK25', kind: 'percent', percent: 25, upTo: 50, minOrder: 149, startsAt: at(19, 12, 16), endsAt: at(21, 12, 23, 59), perShopper: 1, categories: ['snacks', 'sweets'] },
  { code: 'PAYDAY50', kind: 'amount', amount: 50, minOrder: 349, startsAt: at(28, 11), endsAt: at(3, 12, 23, 59), perShopper: 1 },
];

const paise = (rupees: number | undefined) => (rupees === undefined ? null : rupees * 100);

export async function seed(knex: Knex): Promise<void> {
  checkSampleData('offers');

  await knex.transaction(async (trx) => {
    for (const c of coupons()) {
      const found = await trx('coupons').where({ code: c.code }).first('id');
      if (found) continue;

      const storeIds = c.stores?.length ? await trx('stores').whereIn('slug', c.stores).pluck('id') : [];
      const categoryIds = c.categories?.length ? await trx('categories').whereIn('slug', c.categories).pluck('id') : [];
      if (storeIds.length !== (c.stores?.length ?? 0) || categoryIds.length !== (c.categories?.length ?? 0)) {
        throw new Error(`${c.code}: a store or category it points at is missing. Run the catalog and stores seeds first.`);
      }

      const [id] = await trx('coupons').insert({
        code: c.code,
        kind: c.kind,
        amount: paise(c.amount),
        percent: c.percent ?? null,
        up_to: paise(c.upTo),
        min_order: paise(c.minOrder),
        starts_at: c.startsAt,
        ends_at: c.endsAt,
        total_uses: c.totalUses ?? null,
        used: c.used ?? 0,
        per_shopper: c.perShopper ?? null,
        new_only: c.newOnly ?? false,
        hidden: c.hidden ?? false,
        paused: c.paused ?? false,
      });
      if (storeIds.length) await trx('coupon_stores').insert(storeIds.map((store_id) => ({ coupon_id: id, store_id })));
      if (categoryIds.length) await trx('coupon_categories').insert(categoryIds.map((category_id) => ({ coupon_id: id, category_id })));
    }
  });
}
