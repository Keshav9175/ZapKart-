import { useEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { Button } from '../primitives/Button';
import { Picker } from './Picker';

/* ------------------------------------------------------------ Date helpers */

const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last));
};
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const daysOf = (month: Date) => Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, i) => addDays(monthStart(month), i));
const sameDay = (a?: Date | null, b?: Date | null) =>
  Boolean(a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** "Dec 15, 2026" */
function formatDate(d: Date, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return d.toLocaleDateString('en-US', opts);
}

/** "15 Dec 2026" */
const shortDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString('en-US', { month: 'short' }));
/** Months and years on one page of the calendar, and in one row of it. */
const [PAGE, ROW] = [12, 3];
/** The day that takes focus when a calendar opens. */
const DAY = '.mn-cal-day[tabindex="0"]';

/* --------------------------------------------------------------- Calendar */

export interface CalendarRange {
  start: Date | null;
  end: Date | null;
}

interface CalendarBaseProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** The month on show (controlled). */
  month?: Date;
  defaultMonth?: Date;
  onMonthChange?: (month: Date) => void;
  /** Defaults to the current date. */
  today?: Date;
  /** Days that get a small dot (appointments, due tasks). */
  events?: Date[];
  /** Days that cannot be picked. */
  isDateDisabled?: (date: Date) => boolean;
}

export interface CalendarSingleProps extends CalendarBaseProps {
  mode?: 'single';
  value?: Date | null;
  defaultValue?: Date | null;
  onChange?: (date: Date) => void;
}

export interface CalendarRangeProps extends CalendarBaseProps {
  mode: 'range';
  value?: CalendarRange;
  defaultValue?: CalendarRange;
  onChange?: (range: CalendarRange) => void;
}

export type CalendarProps = CalendarSingleProps | CalendarRangeProps;

/**
 * Month grid with today, selection, range and event dots.
 * Pressing the title ("December 2026") asks for the year, then the month, then the day, so a far-away date takes a few clicks.
 * Keyboard: arrows move by day/week, PageUp/PageDown by month, Home/End to week edges. Escape leaves a list.
 */
export function Calendar(props: CalendarProps) {
  const {
    mode, value: _v, defaultValue: _dv, onChange: _oc,
    month, defaultMonth, onMonthChange, today: todayProp, events = [], isDateDisabled, className, ...rest
  } = props;
  const isRange = mode === 'range';
  const today = day0(todayProp ?? new Date());

  const [range, setRange] = useControllable<CalendarRange>(
    props.value === undefined ? undefined : props.mode === 'range' ? props.value : { start: props.value ?? null, end: null },
    props.mode === 'range' ? props.defaultValue ?? { start: null, end: null } : { start: props.defaultValue ?? null, end: null },
    (next) => {
      if (props.mode === 'range') props.onChange?.(next);
      else if (next.start) props.onChange?.(next.start);
    },
  );
  const anchor = range.start ?? today;
  const [shown, setShown] = useControllable(month, monthStart(defaultMonth ?? anchor), onMonthChange);
  const [focus, setFocus] = useState<Date>(() => (sameMonth(anchor, shown) ? anchor : monthStart(shown)));
  // Picking a month or a year instead of a day. A month is counted as year * 12 + month, a year as itself.
  const [list, setList] = useState<{ of: 'months' | 'years'; at: number; from: number }>();
  const moveFocus = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);

  // Keep the roving focus date inside the month on show.
  useEffect(() => {
    if (!sameMonth(focus, shown)) setFocus(dayToFocus(shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${key(focus)}"]`)?.focus();
  }, [focus]);

  // Opening or leaving a list, and moving in it: focus follows, so the keyboard never gets lost.
  const moveTile = useRef(false);
  useEffect(() => {
    if (!moveTile.current) return;
    moveTile.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [list]);

  /** The chosen day if it is in this month, or else the first day that can be picked. */
  function dayToFocus(month: Date) {
    if (range.start && sameMonth(range.start, month)) return range.start;
    return daysOf(month).find((d) => !isDateDisabled?.(d)) ?? monthStart(month);
  }

  const first = monthStart(shown);
  const lead = first.getDay();
  // Always six weeks, so the calendar keeps its height from month to month
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i - lead));
  const label = formatDate(first, { month: 'long', year: 'numeric' });

  const go = (d: Date) => {
    if (!sameMonth(d, shown)) setShown(monthStart(d));
    setFocus(d);
  };

  const pick = (d: Date) => {
    if (isDateDisabled?.(d)) return;
    go(d);
    if (!isRange) {
      setRange({ start: d, end: null });
      return;
    }
    const { start, end } = range;
    if (!start || end) setRange({ start: d, end: null });
    else if (d < start) setRange({ start: d, end: start });
    else setRange({ start, end: d });
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      Home: () => addDays(focus, -focus.getDay()),
      End: () => addDays(focus, 6 - focus.getDay()),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    // Skip days that can't be picked, continuing in the same direction.
    let next = move();
    const dir = next < focus ? -1 : 1;
    for (let i = 0; i < 31 && isDateDisabled?.(next); i++) next = addDays(next, dir);
    moveFocus.current = true;
    go(next);
  };

  /* ---- the lists of months and years */
  const openList = (next: typeof list) => { moveTile.current = true; setList(next); };
  const monthOff = (m: number) => Boolean(isDateDisabled) && daysOf(new Date(Math.floor(m / 12), m % 12, 1)).every((d) => isDateDisabled!(d));
  const yearOff = (y: number) => Boolean(isDateDisabled) && MONTHS.every((_, m) => monthOff(y * 12 + m));
  const off = (n: number) => (list?.of === 'years' ? yearOff(n) : monthOff(n));
  const showMonths = (year: number) => openList({ of: 'months', at: year * 12 + first.getMonth(), from: 0 });
  // The year on show sits in the second row, with earlier years above it and later ones below
  const showYears = (year: number) => openList({ of: 'years', at: year, from: year - 4 });
  const showDays = (month = first) => {
    const day = dayToFocus(month);
    openList(undefined);
    if (!sameMonth(month, shown)) setShown(monthStart(month));
    setFocus(day);
  };
  /** First month or year on the page that holds `at`. */
  const pageStart = list ? list.at - ((((list.at - list.from) % PAGE) + PAGE) % PAGE) : 0;
  const tiles = list ? Array.from({ length: PAGE }, (_, i) => pageStart + i).map((n) => ({ n, off: off(n) })) : [];
  const tileStop = tiles.find((t) => t.n === list?.at && !t.off) ?? tiles.find((t) => !t.off);
  const turnPage = (by: number) => (list ? setList({ ...list, at: list.at + by * PAGE }) : setShown(addMonths(first, by)));
  const pickTile = (n: number) => (list?.of === 'years' ? showMonths(n) : showDays(new Date(Math.floor(n / 12), n % 12, 1)));
  const onTileKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!list) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // back to the days, the picker stays open
      showDays();
      return;
    }
    const at = tileStop?.n ?? list.at;
    const to = {
      ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - ROW, ArrowDown: at + ROW,
      Home: pageStart, End: pageStart + PAGE - 1, PageUp: at - PAGE, PageDown: at + PAGE,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (!off(to)) openList({ ...list, at: to });
  };
  const listYear = list?.of === 'months' ? Math.floor(list.at / 12) : first.getFullYear();
  const unit = !list ? 'month' : list.of === 'months' ? 'year' : '12 years';

  const inRange = (d: Date) =>
    isRange && range.start && range.end ? d > range.start && d < range.end && !sameDay(d, range.end) : false;

  return (
    <div className={cx('mn-cal', className)} role="group" aria-label={rest['aria-label'] ?? label} {...rest}>
      <div className="mn-cal-head">
        <Button variant="ghost" size="xs" iconOnly icon={ChevronLeft} aria-label={`Previous ${unit}`} onClick={() => turnPage(-1)} />
        {list?.of === 'years' ? <span className="mn-cal-title">{pageStart} – {pageStart + PAGE - 1}</span>
          : <Button variant="ghost" size="xs" className="mn-cal-title" aria-label={`${list ? listYear : label}, choose a year`} onClick={() => showYears(listYear)}>{list ? listYear : label}</Button>}
        <span className="u-sr" aria-live="polite">{list ? (list.of === 'years' ? `${pageStart} to ${pageStart + PAGE - 1}` : listYear) : label}</span>
        <Button variant="ghost" size="xs" iconOnly icon={ChevronRight} aria-label={`Next ${unit}`} onClick={() => turnPage(1)} />
      </div>
      {list ? (
        <div ref={gridRef} className="mn-cal-tiles" role="group" aria-label={list.of === 'years' ? 'Years' : `Months of ${listYear}`} onKeyDown={onTileKey}>
          {tiles.map(({ n, off: disabled }) => {
            const years = list.of === 'years';
            const isOn = (d: Date | null) => Boolean(d && (years ? d.getFullYear() : d.getFullYear() * 12 + d.getMonth()) === n);
            const chosen = isOn(range.start) || isOn(range.end);
            return (
              <button
                key={n} type="button" tabIndex={n === tileStop?.n ? 0 : -1} disabled={disabled} aria-pressed={chosen} aria-current={isOn(today) ? 'date' : undefined}
                aria-label={years ? undefined : `${MONTHS[n % 12]} ${listYear}`}
                className={cx('mn-cal-day', isOn(today) && 'is-today', chosen && 'is-selected')} onClick={() => pickTile(n)}
              >
                {years ? n : MONTHS[n % 12]}
              </button>
            );
          })}
        </div>
      ) : (
      <div ref={gridRef} className="mn-cal-grid" onKeyDown={onKey}>
        {DOW.map((d) => (
          <span key={d} className="mn-cal-dow" aria-hidden>{d}</span>
        ))}
        {days.map((d) => {
          const muted = !sameMonth(d, shown);
          const selected = sameDay(d, range.start) || sameDay(d, range.end);
          const isToday = sameDay(d, today);
          const disabled = isDateDisabled?.(d);
          const event = events.some((ev) => sameDay(ev, d));
          return (
            <button
              key={key(d)}
              type="button"
              data-date={key(d)}
              tabIndex={sameDay(d, focus) ? 0 : -1}
              disabled={disabled}
              aria-pressed={selected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${formatDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${event ? ', has appointments' : ''}`}
              className={cx(
                'mn-cal-day',
                muted && 'is-muted',
                isToday && 'is-today',
                selected && 'is-selected',
                inRange(d) && 'is-range',
                event && 'has-event',
              )}
              onClick={() => pick(d)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- DatePicker */

export interface DatePickerProps {
  value?: Date | null;
  defaultValue?: Date | null;
  onChange?: (date: Date) => void;
  placeholder?: string;
  /** Trigger text. Defaults to "15 Dec 2026". */
  format?: (date: Date) => string;
  today?: Date;
  events?: Date[];
  isDateDisabled?: (date: Date) => boolean;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

/** One date from our calendar. */
export function DatePicker({
  value, defaultValue = null, onChange, placeholder = 'Pick a date', format = shortDate, today, events, isDateDisabled, ...rest
}: DatePickerProps) {
  const [date, setDate] = useControllable<Date | null>(value, defaultValue, onChange as ((d: Date | null) => void) | undefined);
  const [open, setOpen] = useState(false);
  return (
    <Picker {...rest} open={open} onOpenChange={setOpen} icon={CalendarDays} text={date ? format(date) : ''} placeholder={placeholder} focus={DAY}>
      <Calendar value={date} defaultMonth={date ?? undefined} today={today} events={events} isDateDisabled={isDateDisabled} onChange={(d) => { setDate(d); setOpen(false); }} />
    </Picker>
  );
}

/* -------------------------------------------------------------- DateRange */

export interface DateRangeValue {
  /** ISO date, "2026-12-01". */
  from: string;
  /** ISO date, "2026-12-14". */
  to: string;
}

export interface DateRangeProps {
  value?: DateRangeValue;
  defaultValue?: DateRangeValue;
  onChange?: (value: DateRangeValue) => void;
  /** First and last day people can pick, as ISO dates. */
  min?: string;
  max?: string;
  placeholder?: string;
  today?: Date;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

const fromIso = (s: string) => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const toIso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '');

/** A first and a last day from one calendar. Closes after the second click. */
export function DateRange({ value, defaultValue = { from: '', to: '' }, onChange, min, max, placeholder = 'Pick dates', today, ...rest }: DateRangeProps) {
  const [range, setRange] = useControllable(value, defaultValue, onChange);
  const [draft, setDraft] = useState<CalendarRange | null>(null);
  const [open, setOpen] = useState(false);
  const [start, end] = [fromIso(range.from), fromIso(range.to)];
  const toggle = (next: boolean) => { setOpen(next); setDraft(null); };
  return (
    <Picker {...rest} open={open} onOpenChange={toggle} icon={CalendarDays} text={start && end ? `${shortDate(start)} – ${shortDate(end)}` : ''} placeholder={placeholder} focus={DAY}>
      <Calendar
        mode="range" value={draft ?? { start, end }} defaultMonth={end ?? undefined} today={today} isDateDisabled={(day) => (!!min && toIso(day) < min) || (!!max && toIso(day) > max)}
        onChange={(r) => { if (r.start && r.end) { setRange({ from: toIso(r.start), to: toIso(r.end) }); toggle(false); } else setDraft(r); }}
      />
    </Picker>
  );
}
