/** The prototype always starts on the same morning, so screens look the same each time. */
export const START = new Date(2026, 11, 15, 11, 40).getTime();
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const longDay = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

export const timeOf = (at: number) => time.format(at);
export const dayOf = (at: number) => day.format(at);
export const longDayOf = (at: number) => longDay.format(at);
export const minutesSince = (at: number, now: number) => Math.max(0, Math.floor((now - at) / MINUTE));

/** "Just now", "12 min ago", "9:20 am", "Yesterday, 6:05 pm", "12 Dec, 4:10 pm". */
export function ago(at: number, now: number): string {
  const mins = minutesSince(at, now);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  if (at >= midnight) return timeOf(at);
  if (at >= midnight - DAY) return `Yesterday, ${timeOf(at)}`;
  return `${dayOf(at)}, ${timeOf(at)}`;
}

/** "4 min", "1 h 12 min", "19 h". */
export function duration(mins: number): string {
  const h = Math.floor(mins / 60);
  return h < 1 ? `${mins} min` : mins % 60 && h < 5 ? `${h} h ${mins % 60} min` : `${h} h`;
}

/** Same numbers every time for the same seed. */
export function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
