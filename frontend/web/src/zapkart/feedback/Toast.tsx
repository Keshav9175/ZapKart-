import { CircleAlert, CircleCheck, Info, Sparkles, X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../core/utils';

export type ToastTone = 'success' | 'danger' | 'ai' | 'info';

const ICONS = { success: CircleCheck, danger: CircleAlert, ai: Sparkles, info: Info };

export interface ToastProps {
  title: ReactNode;
  text?: ReactNode;
  tone?: ToastTone;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
  /** Render in place (docs, previews) instead of in the toast region. */
  static?: boolean;
  leaving?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * The toast surface. Normally you call `useToast().toast({...})`;
 * render <Toast static /> only to show one in place.
 */
export function Toast({ title, text, tone = 'success', action, onAction, onClose, static: isStatic, leaving, className, style }: ToastProps) {
  const Icon = ICONS[tone];
  return (
    <div className={cx('mn-toast', `mn-toast--${tone}`, isStatic && 'mn-toast--static', leaving && 'is-leaving', className)} style={style}>
      <Icon aria-hidden />
      <div className="mn-toast-body">
        <div className="mn-toast-title">{title}</div>
        {text && <div className="mn-toast-text">{text}</div>}
      </div>
      {action && (
        <button type="button" className="mn-toast-action" onClick={onAction}>
          {action}
        </button>
      )}
      <button type="button" className="mn-toast-close" aria-label="Dismiss" onClick={onClose}>
        <X className="mn-icon--sm" aria-hidden />
      </button>
    </div>
  );
}
