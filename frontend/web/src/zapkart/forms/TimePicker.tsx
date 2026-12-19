import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Clock3 } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { Button } from '../primitives/Button';
import { Picker } from './Picker';

export interface TimePickerProps {
  /** 24-hour "HH:MM", like "06:30". */
  value?: string;
  defaultValue?: string;
  onChange?: (time: string) => void;
  /** Minutes between choices (default 5). */
  step?: number;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

const two = (n: number) => String(n).padStart(2, '0');
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** "06:30" becomes "6:30 am". */
function timeText(time: string) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${two(m)} ${h < 12 ? 'am' : 'pm'}`;
}

interface ColumnProps<T> { label: string; items: T[]; value?: T; text?: (v: T) => string; onPick: (v: T) => void }

function Column<T extends string | number>({ label, items, value, text = String, onPick }: ColumnProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  // Start with the chosen one in the middle
  useEffect(() => {
    const box = ref.current;
    const on = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (box && on) box.scrollTop = on.offsetTop - (box.clientHeight - on.offsetHeight) / 2;
  }, []);
  const at = value === undefined ? -1 : items.indexOf(value);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const side = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' }[e.key] as 'nextElementSibling' | undefined;
    if (step) {
      e.preventDefault();
      const next = (Math.max(at, step < 0 ? 0 : -1) + step + items.length) % items.length;
      onPick(items[next]);
      (ref.current?.children[next] as HTMLElement | undefined)?.focus();
    } else if (side) {
      e.preventDefault();
      (ref.current?.[side]?.querySelector('[tabindex="0"]') as HTMLElement | null)?.focus();
    }
  };
  return (
    <div ref={ref} className="mn-time-col" role="listbox" aria-label={label} onKeyDown={onKey}>
      {items.map((v, i) => (
        <button key={v} type="button" role="option" aria-selected={i === at} tabIndex={i === Math.max(at, 0) ? 0 : -1} className={cx('mn-time-option', i === at && 'is-selected')} onClick={() => onPick(v)}>{text(v)}</button>
      ))}
    </div>
  );
}

/** Time of day in three short columns: hour, minute, am or pm. */
export function TimePicker({ value, defaultValue = '', onChange, step = 5, placeholder = 'Pick a time', ...rest }: TimePickerProps) {
  const [time, setTime] = useControllable(value, defaultValue, onChange);
  const [open, setOpen] = useState(false);
  const [h, m] = time ? time.split(':').map(Number) : [undefined, undefined];
  const half = h === undefined ? undefined : h < 12 ? 'am' : 'pm';
  const minutes = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step);
  // A saved time between two steps stays in the list
  if (m !== undefined && !minutes.includes(m)) minutes.splice(minutes.findIndex((x) => x > m) >>> 0, 0, m);
  const set = (hour: number, minute: number, part: string) => setTime(`${two((hour % 12) + (part === 'pm' ? 12 : 0))}:${two(minute)}`);
  const hour = h === undefined ? undefined : h % 12 || 12;
  return (
    <Picker {...rest} open={open} onOpenChange={setOpen} icon={Clock3} text={time && timeText(time)} placeholder={placeholder} focus='.mn-time-col [tabindex="0"]'>
      <div className="mn-time" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).getAttribute('aria-selected') === 'true') { e.preventDefault(); setOpen(false); } }}>
        <div className="mn-time-cols">
          <Column label="Hour" items={HOURS} value={hour} onPick={(v) => set(v, m ?? 0, half ?? 'am')} />
          <Column label="Minute" items={minutes} value={m} text={two} onPick={(v) => set(hour ?? 12, v, half ?? 'am')} />
          <Column label="am or pm" items={['am', 'pm']} value={half} onPick={(v) => set(hour ?? 12, m ?? 0, v)} />
        </div>
        <div className="mn-time-foot"><Button size="sm" variant="primary" block onClick={() => setOpen(false)}>Done</Button></div>
      </div>
    </Picker>
  );
}
