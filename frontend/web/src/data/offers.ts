import type { Coupon } from '@/zapkart/store/types';

/** The prototype always stays on this morning, so a coupon never runs out by itself. Same day as the admin dashboard. */
export const TODAY = new Date(2026, 11, 15, 11, 40).getTime();

const on = (day: number, month: number, hour = 0, minute = 0, year = 2026) => new Date(year, month - 1, day, hour, minute).getTime();
const YEAR_END = on(31, 12, 23, 59);

/** Coupons are off until the Offers phase connects them to the server: orders are checked there, and it doesn't know coupons yet. */
export const couponsOn = false;

/** Sample offers. The website and the admin dashboard start from the same list. Nothing is sent between them. */
export const coupons: Coupon[] = [
  { code: 'FRESH10', off: { percent: 10, upTo: 50 }, minOrder: 99, startsAt: on(16, 11), endsAt: YEAR_END, perShopper: 5 },
  { code: 'SAVE30', off: 30, minOrder: 299, startsAt: on(16, 11), endsAt: YEAR_END, perShopper: 3 },
  { code: 'BIG75', off: 75, minOrder: 599, startsAt: on(16, 11), endsAt: YEAR_END, totalUses: 2500, perShopper: 2 },
  { code: 'FREEDEL', off: 'delivery', minOrder: 99, startsAt: on(1, 12), endsAt: YEAR_END, totalUses: 1000, perShopper: 3 },
  { code: 'DAIRY20', off: { percent: 20, upTo: 40 }, minOrder: 149, startsAt: on(7, 12), endsAt: on(20, 12, 23, 59), perShopper: 2, categoryIds: ['dairy'] },
  { code: 'WELCOME50', off: 50, minOrder: 199, startsAt: on(16, 11), endsAt: on(31, 1, 23, 59, 2027), perShopper: 1, newOnly: true },
  { code: 'KORA40', off: 40, minOrder: 249, startsAt: on(5, 12), endsAt: on(25, 12, 23, 59), totalUses: 400, perShopper: 1, storeIds: ['koramangala', 'hsr'], hidden: true },
  { code: 'FLASH60', off: 60, minOrder: 399, startsAt: on(11, 12, 18), endsAt: on(20, 12, 23, 59), totalUses: 60, used: 60, perShopper: 1, hidden: true },
  { code: 'WEEKEND15', off: { percent: 15, upTo: 75 }, minOrder: 299, startsAt: on(28, 11), endsAt: on(27, 12, 23, 59), perShopper: 2, paused: true },
  { code: 'NEWYEAR100', off: 100, minOrder: 799, startsAt: on(31, 12, 6), endsAt: on(2, 1, 23, 59, 2027), totalUses: 1000, perShopper: 1 },
  { code: 'SNACK25', off: { percent: 25, upTo: 50 }, minOrder: 149, startsAt: on(19, 12, 16), endsAt: on(21, 12, 23, 59), perShopper: 1, categoryIds: ['snacks', 'sweets'] },
  { code: 'PAYDAY50', off: 50, minOrder: 349, startsAt: on(28, 11), endsAt: on(3, 12, 23, 59), perShopper: 1 },
];
