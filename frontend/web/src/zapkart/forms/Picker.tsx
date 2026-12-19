import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useFloating } from '../core/floating';
import type { IconType } from '../core/types';
import { cx, useClickOutside } from '../core/utils';
import { useFieldControl } from './Field';

export interface PickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: IconType;
  /** The chosen value as text. Empty shows the placeholder. */
  text?: string;
  placeholder: string;
  /** Where focus goes when the panel opens. */
  focus: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  children: ReactNode;
}

/** Field that opens a panel. Shared by DatePicker, DateRange and TimePicker. */
export function Picker({ open, onOpenChange, icon: Icon, text, placeholder, focus, disabled, invalid, id, className, children, ...rest }: PickerProps) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const wired = useFieldControl({ id, disabled }, invalid);
  useFloating(open, trigger, panel);
  useClickOutside([root], () => onOpenChange(false), open);

  // Into the panel when it opens, back to the field when it closes
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    else if (wasOpen.current && (document.activeElement === document.body || root.current?.contains(document.activeElement))) trigger.current?.focus();
    wasOpen.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <div
      ref={root} className={cx('mn-combobox mn-picker', open && 'is-open', className)}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); onOpenChange(false); } }}
    >
      <button
        ref={trigger} type="button" className={cx('mn-combobox-trigger', wired.invalid && 'is-invalid')} id={wired.id} disabled={wired.disabled}
        role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-controls={undefined} aria-describedby={wired['aria-describedby']} aria-invalid={wired['aria-invalid']} aria-label={rest['aria-label']}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); onOpenChange(true); } }}
      >
        <Icon aria-hidden />
        <span className={cx(!text && 'is-placeholder')}>{text || placeholder}</span>
        <ChevronDown aria-hidden />
      </button>
      {open && <div ref={panel} popover="manual" className="mn-floating" role="dialog" aria-label={rest['aria-label'] ?? placeholder}>{children}</div>}
    </div>
  );
}
