import { useCallback, useMemo } from 'react';
import { listPayouts, toPayout, type ApiPayout } from '@admin/api/payouts';
import { useFailure } from '@admin/api/access';
import type { Payout } from '@admin/data/payouts';
import { useAdmin } from './AdminData';
import { useSession } from './Session';

/** Payouts this person may see (the server already limits owners to their own). The store picker narrows it further. */
export function usePayouts(): Payout[] {
  const { payouts, partners } = useAdmin();
  const { shownStores } = useSession();
  const all = useMemo(() => payouts.map((p) => toPayout(p, partners)), [payouts, partners]);
  return all.filter((p) => p.stores.length === 0 || p.stores.some((s) => shownStores.some((x) => x.id === s.storeId)));
}

/** One payout with its orders, refunds and history when they have been fetched; until then the list's numbers. */
export function usePayout(id: string | undefined): Payout | undefined {
  const { payouts, payoutDetails, partners } = useAdmin();
  return useMemo(() => {
    const p = (id && payoutDetails[id]) || payouts.find((x) => x.id === id);
    return p ? toPayout(p, partners) : undefined;
  }, [id, payouts, payoutDetails, partners]);
}

/**
 * Runs a payout action. Its answer (the whole payout) replaces the one on screen, then the list reloads:
 * a change to one week can move money into the next one.
 */
export function usePayoutCall() {
  const { putPayout, replacePayouts } = useAdmin();
  return useCallback(async (run: () => Promise<ApiPayout>) => {
    const p = await run();
    putPayout(p);
    listPayouts().then(replacePayouts).catch(() => undefined); // the detail is right already; the list catches up next time
    return p;
  }, [putPayout, replacePayouts]);
}

/** Loads the list again (the Payouts page calls it when it opens). */
export function useReloadPayouts() {
  const { replacePayouts } = useAdmin();
  const failed = useFailure();
  return useCallback(() => { listPayouts().then(replacePayouts, failed); }, [replacePayouts, failed]);
}
