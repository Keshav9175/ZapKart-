import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Portal } from './Portal';
import { Toast, type ToastTone } from '../feedback/Toast';

export interface ToastOptions {
  title: ReactNode;
  text?: ReactNode;
  tone?: ToastTone;
  /** Label for a single inline action, e.g. "Undo". */
  action?: string;
  onAction?: () => void;
  /** Milliseconds before it leaves. 0 keeps it until dismissed. Default 4200. */
  duration?: number;
}

interface Item extends ToastOptions {
  id: number;
  leaving: boolean;
}

interface ToastContextValue {
  toast: (opts: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Map<number, number>());

  const remove = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const dismiss = useCallback(
    (id: number) => {
      window.clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      window.setTimeout(() => remove(id), 200);
    },
    [remove],
  );

  const toast = useCallback(
    (opts: ToastOptions) => {
      const id = ++seq.current;
      setItems((list) => [...list, { ...opts, id, leaving: false }]);
      const ms = opts.duration ?? 4200;
      if (ms > 0) timers.current.set(id, window.setTimeout(() => dismiss(id), ms));
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => map.forEach((t) => window.clearTimeout(t));
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Portal>
        <div className="mn-toast-region" role="status" aria-live="polite">
          {items.map((t) => (
            <Toast
              key={t.id}
              tone={t.tone}
              title={t.title}
              text={t.text}
              action={t.action}
              leaving={t.leaving}
              onAction={() => {
                t.onAction?.();
                dismiss(t.id);
              }}
              onClose={() => dismiss(t.id)}
            />
          ))}
        </div>
      </Portal>
    </ToastContext.Provider>
  );
}

/** `const { toast } = useToast(); toast({ title: 'Note signed', tone: 'success' })` */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ZapKartProvider> or <ToastProvider>.');
  return ctx;
}
