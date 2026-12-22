import type { StoreBranch } from './types';

/* What to say when a store takes no orders. Outside its hours we know when it opens;
   when the team (or too many orders) paused it, we don't, so no time is promised. */

type Closed = Pick<StoreBranch, 'name' | 'paused' | 'opensAt'>;

/** For a button, a badge or a small note. */
export const whenOpen = (s: Pick<Closed, 'paused' | 'opensAt'>) => (s.paused ? 'Not taking orders now' : `Opens at ${s.opensAt}`);
export const closedTitle = (s: Closed) => (s.paused ? `${s.name} isn’t taking orders right now` : `${s.name} is closed right now`);
export const closedText = (s: Closed) => (s.paused ? 'Your cart is saved. Please try again in a little while.' : `Your cart is saved. You can order from ${s.opensAt}.`);
