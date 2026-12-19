/** How long the cursor must rest on an area before its scrollbar shows. */
const REST = 3000;
/** Resting right on the hidden scrollbar means someone wants to drag it, so that is quicker. */
const REST_ON_BAR = 300;
/** After scrolling with the cursor somewhere else (keyboard, touch), the scrollbar goes away again. */
const AFTER_SCROLL = 1200;
const BAR = 14;

/**
 * Scrollbars are hidden until they are useful: while an area is being scrolled, or when the
 * cursor rests on it. Moving the cursor across the screen never shows one. The space is
 * always kept, so nothing shifts. `data-bar` marks an area whose scrollbar shows (see admin.css).
 */
export function startQuietScrollbars() {
  const shown = new Map<Element, number>();
  let [x, y] = [-1, -1];
  let rest = 0;
  let lastInput = 0;
  let pressed: Element | null = null;

  const scrolls = (e: Element) => {
    const s = getComputedStyle(e);
    return (e.scrollHeight - e.clientHeight > 1 && /auto|scroll/.test(s.overflowY)) || (e.scrollWidth - e.clientWidth > 1 && /auto|scroll/.test(s.overflowX));
  };
  const under = () => {
    let e = x < 0 ? null : document.elementFromPoint(x, y);
    while (e && !scrolls(e)) e = e.parentElement;
    return e;
  };
  const inside = (e: Element) => { const b = e.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
  const hide = (e: Element) => { window.clearTimeout(shown.get(e)); shown.delete(e); e.removeAttribute('data-bar'); };
  const show = (e: Element) => { if (!shown.has(e)) { shown.set(e, 0); e.setAttribute('data-bar', ''); } };

  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || Math.abs(e.clientX - x) + Math.abs(e.clientY - y) < 2) return;
    [x, y] = [e.clientX, e.clientY];
    shown.forEach((_, area) => { if (!inside(area)) hide(area); });
    window.clearTimeout(rest);
    rest = window.setTimeout(() => {
      const area = under();
      if (!area) return;
      const b = area.getBoundingClientRect();
      if (b.right - x < BAR || b.bottom - y < BAR) { show(area); return; }
      rest = window.setTimeout(() => { const still = under(); if (still) show(still); }, REST - REST_ON_BAR);
    }, REST_ON_BAR);
  };
  const leave = () => { window.clearTimeout(rest); [x, y] = [-1, -1]; shown.forEach((_, area) => hide(area)); };
  const input = () => { lastInput = performance.now(); };
  const scroll = (e: Event) => {
    const area = e.target;
    // A list that jumps back to the top by itself is not someone scrolling
    if (!(area instanceof Element) || (!shown.has(area) && pressed !== area && performance.now() - lastInput > 500)) return;
    show(area);
    window.clearTimeout(shown.get(area));
    shown.set(area, window.setTimeout(() => { if (!inside(area)) hide(area); }, AFTER_SCROLL));
  };

  const quiet = { passive: true, capture: true };
  document.addEventListener('pointermove', move, quiet);
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('wheel', input, quiet);
  document.addEventListener('touchmove', input, quiet);
  document.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End| $)/.test(e.key)) input(); }, quiet);
  document.addEventListener('pointerdown', (e) => { pressed = e.target as Element; }, quiet);
  document.addEventListener('pointerup', () => { pressed = null; }, quiet);
  document.addEventListener('scroll', scroll, quiet);
}
