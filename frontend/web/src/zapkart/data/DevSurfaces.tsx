import { useMemo, useState, type HTMLAttributes, type ReactNode } from 'react';
import { MenuSelect } from '../navigation/Menu';
import { ChevronRight, Eye, EyeOff, Pause, Play, RotateCw, Trash2 } from 'lucide-react';
import { cx } from '../core/utils';
import { Button } from '../primitives/Button';
import { CopyButton } from '../primitives/ButtonPatterns';
import { Switch } from '../forms/Choice';

/* ------------------------------------------------------------------ Uptime */

export type UptimeState = 'up' | 'degraded' | 'down' | 'none';

export interface UptimeBarsProps extends HTMLAttributes<HTMLDivElement> {
  /** One entry per day, oldest first. */
  days: UptimeState[];
  label: ReactNode;
  /** e.g. "99.98%". */
  uptime?: ReactNode;
}

/** Service status over time: one bar per day, coloured only when something went wrong. */
export function UptimeBars({ days, label, uptime, className, ...rest }: UptimeBarsProps) {
  const worst = days.includes('down') ? 'down' : days.slice(-1)[0] === 'degraded' ? 'degraded' : 'up';
  const word = { up: 'Operational', degraded: 'Degraded', down: 'Incident' }[worst];
  return (
    <div className={cx('mn-uptime', className)} {...rest}>
      <div className="mn-uptime-head">
        <strong>{label}</strong>
        <span className={cx('mn-uptime-state', `is-${worst}`)}>{word}</span>
      </div>
      <div className="mn-uptime-bars" role="img" aria-label={`${days.filter((d) => d === 'up').length} of ${days.length} days fully operational`}>
        {days.map((d, i) => <span key={i} className={`is-${d}`} title={`${days.length - i} days ago: ${d}`} />)}
      </div>
      <div className="mn-uptime-foot">
        <span>{days.length} days ago</span>
        {uptime && <span>{uptime} uptime</span>}
        <span>Today</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- JSON viewer */

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function JsonNode({ k, v, depth, open: initial }: { k?: string; v: Json; depth: number; open: boolean }) {
  const [open, setOpen] = useState(initial);
  const key = k != null ? <span className="mn-json-key">{JSON.stringify(k)}: </span> : null;
  if (v === null || typeof v !== 'object') {
    const t = v === null ? 'null' : typeof v;
    return <div className="mn-json-row" style={{ paddingLeft: depth * 16 + 18 }}>{key}<span className={`mn-json-${t}`}>{JSON.stringify(v)}</span></div>;
  }
  const arr = Array.isArray(v);
  const entries = arr ? v.map((x, i) => [String(i), x] as const) : Object.entries(v);
  return (
    <>
      <button type="button" className="mn-json-row mn-json-toggle" style={{ paddingLeft: depth * 16 }} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight aria-hidden />
        {key}
        <span className="mn-json-punct">{arr ? '[' : '{'}</span>
        {!open && <span className="mn-json-more">{entries.length} {arr ? 'items' : 'keys'}</span>}
        {!open && <span className="mn-json-punct">{arr ? ']' : '}'}</span>}
      </button>
      {open && entries.map(([ck, cv]) => <JsonNode key={ck} k={arr ? undefined : ck} v={cv} depth={depth + 1} open={depth < 1} />)}
      {open && <div className="mn-json-row mn-json-punct" style={{ paddingLeft: depth * 16 + 18 }}>{arr ? ']' : '}'}</div>}
    </>
  );
}

export interface JsonViewerProps extends HTMLAttributes<HTMLDivElement> {
  data: Json;
  /** Copy button in the corner. Default true. */
  copyable?: boolean;
}

/** Collapsible JSON tree with typed colours (keys, strings, numbers, booleans, null). */
export function JsonViewer({ data, copyable = true, className, ...rest }: JsonViewerProps) {
  const text = useMemo(() => JSON.stringify(data, null, 2), [data]);
  return (
    <div className={cx('mn-json', className)} {...rest}>
      {copyable && <CopyButton value={text} iconOnly variant="ghost" size="sm" className="mn-json-copy" />}
      <JsonNode v={data} depth={0} open />
    </div>
  );
}

/* --------------------------------------------------------------- Log viewer */

export interface LogLine {
  time: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: ReactNode;
  source?: string;
}

export interface LogViewerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  lines: LogLine[];
  title?: ReactNode;
  /** Shows Pause / Resume; parent owns streaming. */
  live?: boolean;
  paused?: boolean;
  onPausedChange?: (paused: boolean) => void;
  onClear?: () => void;
  height?: number;
}

/** Terminal-style log stream with level filter, pause and clear. */
export function LogViewer({ lines, title = 'Logs', live, paused, onPausedChange, onClear, height = 280, className, ...rest }: LogViewerProps) {
  const [level, setLevel] = useState<'all' | 'warn' | 'error'>('all');
  const shown = lines.filter((l) => level === 'all' || (level === 'warn' ? l.level !== 'debug' && l.level !== 'info' : l.level === 'error'));
  return (
    <div className={cx('mn-logs', className)} {...rest}>
      <div className="mn-logs-head">
        <span className="mn-logs-title">
          {live && <span className={cx('mn-logs-live', paused && 'is-paused')} aria-hidden />}
          {title}
        </span>
        <span className="mn-spacer" />
        <MenuSelect
          aria-label="Minimum level" align="end" value={level} onChange={(v) => setLevel(v as typeof level)} trigger={(o) => <button type="button" className="mn-logs-filter">{o?.label}</button>}
          options={[{ value: 'all', label: 'All levels' }, { value: 'warn', label: 'Warnings and errors' }, { value: 'error', label: 'Errors only' }]}
        />
        {live && (
          <Button size="xs" variant="ghost" icon={paused ? Play : Pause} onClick={() => onPausedChange?.(!paused)}>
            {paused ? 'Resume' : 'Pause'}
          </Button>
        )}
        {onClear && <Button size="xs" variant="ghost" icon={Trash2} onClick={onClear}>Clear</Button>}
      </div>
      <div className="mn-logs-body" style={{ height }} role="log" aria-live={live && !paused ? 'polite' : 'off'}>
        {shown.length === 0 ? (
          <div className="mn-logs-empty">{lines.length ? 'No lines at this level.' : 'Waiting for output…'}</div>
        ) : (
          shown.map((l, i) => (
            <div key={i} className={cx('mn-logs-line', `is-${l.level}`)}>
              <span className="mn-logs-time">{l.time}</span>
              <span className="mn-logs-level">{l.level.toUpperCase()}</span>
              {l.source && <span className="mn-logs-src">{l.source}</span>}
              <span className="mn-logs-msg">{l.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Code tabs */

export interface CodeTab {
  label: string;
  code: string;
  /** 1-based line numbers to highlight. */
  highlight?: number[];
}

export interface CodeTabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tabs: CodeTab[];
  /** File name or caption in the header. */
  title?: ReactNode;
  lineNumbers?: boolean;
}

/** Code block with language / package-manager tabs, line numbers, highlighted lines and copy. */
export function CodeTabs({ tabs, title, lineNumbers = true, className, ...rest }: CodeTabsProps) {
  const [i, setI] = useState(0);
  const t = tabs[i];
  return (
    <div className={cx('mn-codetabs', className)} {...rest}>
      <div className="mn-codetabs-head">
        {title && <span className="mn-codetabs-title">{title}</span>}
        {tabs.length > 1 && (
          <div role="tablist" className="mn-codetabs-tabs">
            {tabs.map((x, j) => (
              <button key={x.label} type="button" role="tab" aria-selected={j === i} onClick={() => setI(j)}>{x.label}</button>
            ))}
          </div>
        )}
        <span className="mn-spacer" />
        <CopyButton value={t.code} iconOnly variant="ghost" size="sm" />
      </div>
      <pre className="mn-codetabs-body">
        <code>
          {t.code.split('\n').map((ln, n) => (
            <span key={n} className={cx('mn-codetabs-line', t.highlight?.includes(n + 1) && 'is-hl')}>
              {lineNumbers && <span className="mn-codetabs-num" aria-hidden>{n + 1}</span>}
              {ln || ' '}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

/* ----------------------------------------------------------------- API keys */

export interface SecretFieldProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  /** Characters left visible at the end when masked. Default 4. */
  reveal?: number;
  onRotate?: () => void;
}

/** Masked secret with reveal, copy and rotate. */
export function SecretField({ value, reveal = 4, onRotate, className, ...rest }: SecretFieldProps) {
  const [show, setShow] = useState(false);
  const masked = '•'.repeat(Math.max(8, value.length - reveal - 8)) + value.slice(-reveal);
  return (
    <div className={cx('mn-secret', className)} {...rest}>
      <code>{show ? value : `${value.slice(0, 8)}${masked}`}</code>
      <Button size="sm" variant="ghost" iconOnly icon={show ? EyeOff : Eye} aria-label={show ? 'Hide key' : 'Reveal key'} onClick={() => setShow(!show)} />
      <CopyButton value={value} iconOnly variant="ghost" size="sm" />
      {onRotate && <Button size="sm" variant="ghost" iconOnly icon={RotateCw} aria-label="Rotate key" onClick={onRotate} />}
    </div>
  );
}

/* --------------------------------------------------------- Permission matrix */

export interface PermissionMatrixProps {
  roles: string[];
  permissions: Array<{ id: string; label: ReactNode; description?: ReactNode }>;
  /** permissionId → roles that have it. */
  value: Record<string, string[]>;
  onChange?: (value: Record<string, string[]>) => void;
  /** Roles whose column can't be edited (e.g. Owner). */
  locked?: string[];
  caption?: string;
}

/** Roles across, permissions down, one checkbox per cell. */
export function PermissionMatrix({ roles, permissions, value, onChange, locked = [], caption = 'Role permissions' }: PermissionMatrixProps) {
  const toggle = (p: string, r: string) => {
    const has = value[p]?.includes(r);
    onChange?.({ ...value, [p]: has ? value[p].filter((x) => x !== r) : [...(value[p] ?? []), r] });
  };
  return (
    <div className="mn-table-wrap">
      <table className="mn-table mn-perm">
        <caption className="u-sr">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Permission</th>
            {roles.map((r) => <th key={r} scope="col" className="is-center">{r}</th>)}
          </tr>
        </thead>
        <tbody>
          {permissions.map((p) => (
            <tr key={p.id}>
              <th scope="row">
                <span className="mn-perm-label">{p.label}</span>
                {p.description && <span className="mn-perm-desc">{p.description}</span>}
              </th>
              {roles.map((r) => (
                <td key={r} className="is-center">
                  <input
                    type="checkbox"
                    className="mn-checkbox"
                    checked={!!value[p.id]?.includes(r)}
                    disabled={locked.includes(r) || !onChange}
                    onChange={() => toggle(p.id, r)}
                    aria-label={`${r}: ${typeof p.label === 'string' ? p.label : p.id}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------- Feature flag */

export interface FeatureFlagProps {
  name: ReactNode;
  /** Flag key, shown in mono. */
  flag: string;
  description?: ReactNode;
  enabled?: boolean;
  onEnabledChange?: (on: boolean) => void;
  /** Rollout percentage when partly on. */
  rollout?: number;
  environments?: Array<{ name: string; on: boolean }>;
}

/** Feature flag row: name, key, environments and a master switch. */
export function FeatureFlag({ name, flag, description, enabled, onEnabledChange, rollout, environments }: FeatureFlagProps) {
  return (
    <div className="mn-flag">
      <div className="mn-flag-main">
        <div className="mn-flag-title">
          <strong>{name}</strong>
          <code>{flag}</code>
        </div>
        {description && <p>{description}</p>}
        {(environments || rollout != null) && (
          <div className="mn-flag-envs">
            {environments?.map((e) => (
              <span key={e.name} className={cx('mn-flag-env', e.on && 'is-on')}>
                <span aria-hidden />
                {e.name}
              </span>
            ))}
            {rollout != null && <span className="mn-flag-rollout">{rollout}% rollout</span>}
          </div>
        )}
      </div>
      <Switch checked={enabled} onChange={(e) => onEnabledChange?.(e.target.checked)} aria-label={`Enable ${typeof name === 'string' ? name : flag}`} />
    </div>
  );
}
