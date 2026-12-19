import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';

export interface TabItem {
  value: string;
  label: ReactNode;
  icon?: IconType;
  /** Count shown after the label. */
  count?: number | string;
  /** Wizard step number. */
  step?: number;
  /** Wizard step already completed. */
  done?: boolean;
  disabled?: boolean;
  /** Panel content. Leave out to render panels yourself. */
  content?: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** default: underline in ink · primary: underline in blue (use inside charts and records). */
  variant?: 'default' | 'primary';
  className?: string;
  panelClassName?: string;
  'aria-label'?: string;
}

/** Tabs with roving focus (arrow keys, Home, End). Panels render when items carry `content`. */
export function Tabs({ items, value, defaultValue, onChange, variant = 'default', className, panelClassName, ...rest }: TabsProps) {
  const [active, setActive] = useControllable(value, defaultValue ?? items[0]?.value ?? '', onChange);
  const base = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const hasPanels = items.some((i) => i.content !== undefined);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter((i) => !i.disabled);
    const idx = enabled.findIndex((i) => i.value === active);
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setActive(enabled[next].value);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-value="${CSS.escape(enabled[next].value)}"]`)?.focus();
  };

  return (
    <>
      <div ref={listRef} className={cx('mn-tabs', variant === 'primary' && 'mn-tabs--primary', className)} role="tablist" onKeyDown={onKey} aria-label={rest['aria-label']}>
        {items.map((t) => {
          const selected = t.value === active;
          const Icon = t.icon;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`${base}-tab-${t.value}`}
              data-value={t.value}
              aria-selected={selected}
              aria-controls={hasPanels ? `${base}-panel-${t.value}` : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={t.disabled}
              className={cx('mn-tab', selected && 'is-active', t.done && 'is-done')}
              onClick={() => setActive(t.value)}
            >
              {t.step !== undefined && <span className="mn-tab-num">{t.step}</span>}
              {Icon && <Icon aria-hidden />}
              {t.label}
              {t.count !== undefined && <span className="mn-count">{t.count}</span>}
            </button>
          );
        })}
      </div>
      {hasPanels &&
        items.map((t) => (
          <div
            key={t.value}
            role="tabpanel"
            id={`${base}-panel-${t.value}`}
            aria-labelledby={`${base}-tab-${t.value}`}
            hidden={t.value !== active}
            className={cx('mn-tabpanel', panelClassName)}
          >
            {t.content}
          </div>
        ))}
    </>
  );
}
