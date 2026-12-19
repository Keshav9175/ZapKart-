import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** True when the person asked their device for less motion. */
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const onScreen = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

/**
 * Sends a copy of the photo inside `source` to the cart button, so people see where the item went.
 * Any element with `data-cart-target` can receive it. Does nothing inside the open cart.
 */
export function flyToCart(source: Element | null | undefined, delay = 0) {
  const photo = source?.querySelector<HTMLImageElement>('[data-fly-photo] img') ?? source?.querySelector('img');
  if (!photo || prefersStill() || source?.closest('.mn-drawer')) return;
  const target = [...document.querySelectorAll('[data-cart-target]')].map((el) => el.getBoundingClientRect()).find(onScreen);
  const from = photo.getBoundingClientRect();
  if (!target || !onScreen(from)) return;

  const dx = target.left + target.width / 2 - (from.left + from.width / 2);
  const dy = target.top + target.height / 2 - (from.top + from.height / 2);
  // Two layers with different easing turn a straight line into an arc.
  const outer = document.createElement('div');
  outer.className = 'mn-fly';
  outer.setAttribute('aria-hidden', 'true');
  Object.assign(outer.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  const inner = photo.cloneNode() as HTMLImageElement;
  inner.removeAttribute('class');
  outer.append(inner);
  document.body.append(outer);

  const timing = { duration: 560, delay, fill: 'both' } as const;
  inner.animate(
    [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { opacity: 1, offset: 0.8 }, { transform: `translateY(${dy}px) scale(0.16)`, opacity: 0.2 }],
    { ...timing, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
  );
  const flight = outer.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { ...timing, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' });
  flight.onfinish = flight.oncancel = () => outer.remove();
}

/** Counts from the last number to the new one. */
export function useCountUp(value: number, duration = 320) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value) return;
    const start = performance.now();
    const length = prefersStill() ? 0 : duration;
    let frame = requestAnimationFrame(function tick(now) {
      const t = length ? Math.min(1, Math.max(0, (now - start) / length)) : 1;
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      setShown(value);
    };
  }, [value, duration]);
  return shown;
}


/**
 * When items inside a list are added, removed or reordered, the ones that stay glide to their new
 * place and new ones pop in. Give the items stable keys.
 */
export function useGlide(ref: RefObject<HTMLElement | null>) {
  const last = useRef({ width: 0, places: new Map<Element, number>() });
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const before = last.current;
    const width = list.clientWidth;
    const items = [...list.children] as HTMLElement[];
    last.current = { width, places: new Map(items.map((el) => [el, el.offsetLeft])) };
    // Nothing to compare with yet, or the page was resized.
    if (before.width !== width || prefersStill()) return;
    for (const el of items) {
      const from = before.places.get(el);
      if (from === undefined) {
        el.animate([{ transform: 'scale(0.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0, 0, 0.2, 1)' });
      } else if (from !== el.offsetLeft) {
        const gap = Math.max(-width, Math.min(width, from - el.offsetLeft));
        // "add" lets a second move start before the first one ends, without a jump.
        el.animate([{ transform: `translateX(${gap}px)` }, { transform: 'translateX(0)' }], { duration: 320, easing: 'cubic-bezier(0.2, 0, 0, 1)', composite: 'add' });
      }
    }
  });
}
