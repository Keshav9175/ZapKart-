import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Portal } from '../core/Portal';
import { useClickOutside, useEscape } from '../core/utils';
import { Menu } from './Menu';

export interface ContextMenuProps extends HTMLAttributes<HTMLDivElement> {
  /** The menu content: <MenuItem>, <MenuLabel>, <MenuSeparator>. */
  menu: ReactNode;
  /** Accessible name of the menu. */
  menuLabel?: string;
  disabled?: boolean;
}

/**
 * Right-click (or Shift+F10 / the Menu key when focused) on the wrapped area opens `menu` at the pointer.
 * Only for shortcuts to actions that also exist elsewhere: a context menu is never the only way in.
 */
export function ContextMenu({ menu, menuLabel = 'Actions', disabled, className, children, onContextMenu, onKeyDown, ...rest }: ContextMenuProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);
  const open = pos !== null;

  const show = (x: number, y: number) => {
    prevFocus.current = document.activeElement as HTMLElement | null;
    setPos({ x, y });
  };
  const hide = (restore = false) => {
    setPos(null);
    if (restore) prevFocus.current?.focus?.();
  };

  useClickOutside([menuRef], () => hide(), open);
  useEscape(() => hide(true), open);

  useEffect(() => {
    if (!open) return;
    const off = () => hide();
    window.addEventListener('resize', off);
    window.addEventListener('scroll', off, true);
    return () => {
      window.removeEventListener('resize', off);
      window.removeEventListener('scroll', off, true);
    };
  }, [open]);

  // Keep the menu on screen, then focus its first item.
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || !pos) return;
    const r = el.getBoundingClientRect();
    const x = Math.max(8, Math.min(pos.x, window.innerWidth - r.width - 8));
    const y = Math.max(8, Math.min(pos.y, window.innerHeight - r.height - 8));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.querySelector<HTMLElement>('.mn-menu-item:not([disabled])')?.focus({ preventScroll: true });
  }, [pos]);

  return (
    <>
      <div
        className={className}
        onContextMenu={(e: MouseEvent<HTMLDivElement>) => {
          onContextMenu?.(e);
          if (disabled || e.defaultPrevented) return;
          e.preventDefault();
          show(e.clientX, e.clientY);
        }}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          onKeyDown?.(e);
          if (disabled) return;
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault();
            const r = (e.target as HTMLElement).getBoundingClientRect();
            show(r.left + 8, r.bottom + 4);
          }
        }}
        {...rest}
      >
        {children}
      </div>
      {open && (
        <Portal>
          <Menu
            ref={menuRef}
            aria-label={menuLabel}
            className="mn-context"
            style={{ left: pos.x, top: pos.y }}
            onClick={(e) => {
              if ((e.target as Element).closest('.mn-menu-item')) hide(true);
            }}
          >
            {menu}
          </Menu>
        </Portal>
      )}
    </>
  );
}
