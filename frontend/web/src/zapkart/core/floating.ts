import { useLayoutEffect, type RefObject } from 'react';

const GAP = 4;
const EDGE = 8;

/**
 * Keeps an open panel next to its trigger. The panel needs `popover="manual"`: the browser then draws it
 * above everything, so a card, a scrolling table or a dialog never cuts it off. Opens upward when there is
 * more room there.
 */
export function useFloating(open: boolean, anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, matchWidth = false) {
  useLayoutEffect(() => {
    const a = anchor.current;
    const p = panel.current;
    if (!open || !a || !p) return;
    if (!p.matches(':popover-open')) p.showPopover();
    const place = () => {
      const r = a.getBoundingClientRect();
      if (matchWidth) p.style.width = `${Math.max(r.width, 160)}px`;
      const below = window.innerHeight - r.bottom - GAP - EDGE;
      const above = r.top - GAP - EDGE;
      const up = p.offsetHeight > below && above > below;
      p.style.setProperty('--room', `${up ? above : below}px`);
      p.style.left = `${Math.max(EDGE, Math.min(r.left, window.innerWidth - p.offsetWidth - EDGE))}px`;
      p.style.top = `${up ? r.top - GAP - p.offsetHeight : r.bottom + GAP}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(p);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      size.disconnect();
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, anchor, panel, matchWidth]);
}
