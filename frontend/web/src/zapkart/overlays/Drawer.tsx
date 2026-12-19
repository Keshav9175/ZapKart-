import { useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { Portal } from '../core/Portal';
import { cx, useEscape, useFocusTrap, useScrollLock } from '../core/utils';
import { CloseButton } from '../primitives/Button';

export interface DrawerProps {
  open?: boolean;
  onClose?: () => void;
  title: ReactNode;
  /** Element before the title, e.g. a colour swatch or an avatar. */
  leading?: ReactNode;
  /** Slot under the header, usually numbered <Tabs>. */
  tabs?: ReactNode;
  /** Save button sits bottom-left, cancel follows it. */
  footer?: ReactNode;
  /** Render in the page flow (previews, split layouts) instead of sliding over it. */
  inline?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** Edit an item without leaving the list. */
export function Drawer({ open = false, onClose, title, leading, tabs, footer, inline, className, style, children }: DrawerProps) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const live = !inline && open;
  useEscape(() => onClose?.(), live);
  useScrollLock(live);
  useFocusTrap(ref, live);

  const panel = (
    <aside
      ref={ref}
      className={cx('mn-drawer', inline ? 'mn-drawer--inline' : open && 'is-open', className)}
      style={style}
      aria-labelledby={titleId}
      aria-hidden={inline ? undefined : !open}
      inert={!inline && !open}
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : true}
      tabIndex={-1}
    >
      <div className="mn-drawer-header">
        {leading}
        <h3 className="mn-drawer-title" id={titleId}>{title}</h3>
        {onClose && <CloseButton onClick={onClose} />}
      </div>
      {tabs}
      <div className="mn-drawer-body">{children}</div>
      {footer && <div className="mn-drawer-footer">{footer}</div>}
    </aside>
  );

  if (inline) return panel;
  return (
    <Portal>
      <div className={cx('mn-drawer-overlay', open && 'is-open')} onMouseDown={() => onClose?.()} aria-hidden />
      {panel}
    </Portal>
  );
}
