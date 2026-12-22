/**
 * What ZapKart pays each owner, once a week. Items sold, minus item refunds, minus commission, plus or minus adjustments.
 * Fees and coupons are ZapKart's own business, so a store always gets the full item price.
 * The server counts the numbers (api/payouts.ts); this file has the words and helpers the screens use.
 */
import { rupees, type BadgeProps } from '@/zapkart';
import { dayOf } from './clock';
import type { Partner, PayoutRecord, PayoutTotals, PlatformSettings } from './types';

export type PayoutStatus = 'week' | 'due' | 'overdue' | 'hold' | 'paid' | 'none';

export interface Payout extends PayoutRecord, PayoutTotals {
  partner: Partner;
  status: PayoutStatus;
  /** Wednesday after the week. */
  due: number;
  /** Never below zero. */
  toPay: number;
}

/** Monday of that week, at midnight. */
export const weekOf = (at: number) => { const d = new Date(at); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const addDays = (at: number, days: number) => { const d = new Date(at); d.setDate(d.getDate() + days); return d.getTime(); };
export const dueOf = (week: number) => addDays(week, 9);
export const weekText = (week: number) => `${dayOf(week)} – ${dayOf(addDays(week, 6))}`;
export const weekOver = (week: number, now: number) => addDays(week, 7) <= now;

export const payoutStatusInfo: Record<PayoutStatus, { label: string; tone: BadgeProps['tone'] }> = {
  week: { label: 'This week', tone: 'neutral' },
  due: { label: 'To pay', tone: 'primary' },
  overdue: { label: 'Overdue', tone: 'danger' },
  hold: { label: 'On hold', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  none: { label: 'Nothing to pay', tone: 'neutral' },
};

/** "−₹544", with a real minus sign. */
export const money = (n: number) => (n < 0 ? `−${rupees(-n)}` : rupees(n || 0));
export const signed = (n: number) => (n > 0 ? `+${rupees(n)}` : money(n));

/** What has to be filled in before money can be sent. */
export const bankMissing = (p: Partner) => [!p.bank.holder && 'name on the account', !p.bank.account && 'account number', !p.bank.ifsc && 'IFSC'].filter((x): x is string => !!x);

export const rateOf = (p: Partner, s: PlatformSettings) => p.commission ?? s.commission;
