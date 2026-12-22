/** Paise → text for messages and the activity log: 145000 → "₹1,450", 2050 → "₹20.50", -2050 → "−₹20.50". */
export function rupees(paise: number): string {
  const whole = paise % 100 === 0;
  const text = (Math.abs(paise) / 100).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${paise < 0 ? '−' : ''}₹${text}`;
}
