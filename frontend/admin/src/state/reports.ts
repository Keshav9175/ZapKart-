import { useCallback, useEffect, useState } from 'react';
import { getDailyReport, getLastWeek, type DayTotal } from '@admin/api/payouts';
import { useFailure } from '@admin/api/access';

/** The last 60 full days per store, from the API. Loaded when the Reports page opens. */
export function useDailyReport() {
  const failed = useFailure();
  const [data, setData] = useState<Record<string, DayTotal[]>>();
  const [problem, setProblem] = useState('');
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    getDailyReport(60).then((d) => { if (live) { setData(d); setProblem(''); } }, (e: unknown) => { const text = failed(e); if (live && text) setProblem(text); });
    return () => { live = false; };
  }, [failed, turn]);
  const reload = useCallback(() => { setProblem(''); setData(undefined); setTurn((n) => n + 1); }, []);
  return { data, failed: problem, reload };
}

/** One request shared by every card on Home, asked again after 5 minutes as the day moves on. */
let lastWeek: { at: number; data: Promise<Record<string, Omit<DayTotal, 'at'>>> } | undefined;
const loadLastWeek = () => {
  if (!lastWeek || Date.now() - lastWeek.at > 5 * 60_000) {
    lastWeek = { at: Date.now(), data: getLastWeek() };
    lastWeek.data.catch(() => { lastWeek = undefined; }); // try again next time
  }
  return lastWeek.data;
};

/** Same weekday last week up to this time, per store, for Home's "vs last week". */
export function useLastWeek(enabled: boolean) {
  const [data, setData] = useState<Record<string, Omit<DayTotal, 'at'>>>({});
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () => loadLastWeek().then((d) => { if (live) setData(d); }, () => undefined); // Home still works without the comparison
    void load();
    const timer = setInterval(load, 5 * 60_000);
    return () => { live = false; clearInterval(timer); };
  }, [enabled]);
  return data;
}
