// India time (UTC+5:30, no daylight saving). Days are 'YYYY-MM-DD' strings; weeks run Monday to Sunday.

const IST = 330 * 60_000;
const DAY = 86_400_000;
const dayOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The India day a moment falls on. */
export const indiaDay = (at: Date) => dayOfMs(at.getTime() + IST);
/** 00:00 of an India day, as a real moment. */
export const dayStart = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - IST);
export const addDays = (day: string, n: number) => dayOfMs(Date.parse(`${day}T00:00:00Z`) + n * DAY);
/** Monday of the week a moment falls in. */
export const weekOf = (at: Date) => {
  const d = indiaDay(at);
  const dow = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(d, -dow);
};
/** MySQL DATE columns come back as a Date at UTC midnight (the pool reads dates in UTC). */
export const dateText = (v: Date | string) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
/** For SQL: the India day of a UTC DATETIME column. */
export const indiaDaySql = (column: string) => `DATE(${column} + INTERVAL 330 MINUTE)`;
