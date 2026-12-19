import { useRef, type ReactNode } from 'react';
import { Portal } from '../core/Portal';
import { cx, useEscape, useFocusTrap, useScrollLock } from '../core/utils';
import { CloseButton } from '../primitives/Button';

export interface SheetProps {
  open?: boolean;
  onClose?: () => void;
  /** Accessible name; also shown as the heading when `title` is set. */
  label: string;
  title?: ReactNode;
  inline?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Bottom sheet: the mobile counterpart to menus and drawers. */
export function Sheet({ open = false, onClose, label, title, inline, className, children }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const live = !inline && open;
  useEscape(() => onClose?.(), live);
  useScrollLock(live);
  useFocusTrap(ref, live);

  const panel = (
    <div
      ref={ref}
      className={cx('mn-sheet', inline ? 'mn-sheet--inline' : open && 'is-open', className)}
      aria-label={label}
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-hidden={inline ? undefined : !open}
      inert={!inline && !open}
      tabIndex={-1}
    >
      <div className="mn-sheet-grip" />
      <div className="mn-sheet-body">
        {title && (
          <div className="u-row u-between u-mb-2">
            <p className="mn-h5 u-m-0">{title}</p>
            {onClose && !inline && <CloseButton onClick={onClose} />}
          </div>
        )}
        {children}
      </div>
    </div>
  );

  if (inline) return panel;
  return (
    <Portal>
      <div className={cx('mn-drawer-overlay', open && 'is-open')} onMouseDown={() => onClose?.()} aria-hidden />
      {panel}
    </Portal>
  );
}
