import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** Join class names, skipping falsy values. */
export function cx(...parts: Array<string | false | null | undefined | 0>): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * State that can be controlled (value + onChange) or uncontrolled (defaultValue).
 * Mirrors the native input contract so every ZapKart control behaves the same way.
 */
export function useControllable<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
): [T, (next: T) => void] {
  const [inner, setInner] = useState<T>(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? (value as T) : inner;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setInner(next);
      onChange?.(next);
    },
    [controlled, onChange],
  );
  return [current, set];
}

/** Call `handler` when a pointer goes down outside every given ref. */
export function useClickOutside(
  refs: Array<RefObject<HTMLElement | null>>,
  handler: () => void,
  active = true,
) {
  const saved = useRef(handler);
  saved.current = handler;
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (refs.some((r) => r.current?.contains(t))) return;
      saved.current();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}

const escapes: object[] = [];

/** Call `handler` when Escape is pressed while `active`. With several open, only the last one opened closes. */
export function useEscape(handler: () => void, active = true) {
  const saved = useRef(handler);
  saved.current = handler;
  useEffect(() => {
    if (!active) return;
    const me = {};
    escapes.push(me);
    let top = false;
    // Read who is on top before any handler runs, so one press closes one thing
    const look = () => { top = escapes[escapes.length - 1] === me; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && top) saved.current();
    };
    document.addEventListener('keydown', look, true);
    document.addEventListener('keydown', onKey);
    return () => {
      escapes.splice(escapes.indexOf(me), 1);
      document.removeEventListener('keydown', look, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [active]);
}

/** Lock page scroll while an overlay is open. */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Move focus into `ref` when `active` turns on, keep Tab inside it,
 * and give focus back to whatever had it before when it turns off.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const focusFirst = () => {
      const first = node?.querySelector<HTMLElement>('[data-autofocus]') ?? node?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? node)?.focus({ preventScroll: true });
    };
    const id = window.setTimeout(focusFirst, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [active, ref]);
}

/** Two initials from a full name: "Maria Delgado" → "MD". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] ?? '';
  return (first + last).toUpperCase();
}

/** Public asset URL that respects Vite's base path. */
export function asset(path: string): string {
  // A photo the person just picked already has a full address
  return /^(blob|data|https?):/.test(path) ? path : import.meta.env.BASE_URL + path.replace(/^\//, '');
}
