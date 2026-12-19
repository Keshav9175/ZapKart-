import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/** Render children into document.body (overlays, toasts, menus that must escape overflow). */
export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
