import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, Sparkles, TriangleAlert, X } from 'lucide-react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';

export type AlertTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'ai';

const ICONS: Record<AlertTone, IconType> = {
  neutral: Info,
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
  ai: Sparkles,
};

export interface AlertProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** neutral (default) · info · success · warning · danger · ai. Status tones describe status only; ai marks AI output only. */
  tone?: AlertTone;
  /** P2 headline: what happened. */
  title?: ReactNode;
  /** P3 detail: why it matters or what to do. Children render here too. */
  text?: ReactNode;
  /** Override the tone's default icon (e.g. Siren for critical results). Pass `false` to hide it. */
  icon?: IconType | false;
  /** Small buttons under the text. */
  actions?: ReactNode;
  /** Show a dismiss button. The alert hides itself, then calls `onDismiss`. */
  dismissible?: boolean;
  onDismiss?: () => void;
}

/** Inline message inside a page or panel. Danger and warning alerts are announced to screen readers. */
export function Alert({
  tone = 'neutral', title, text, icon, actions, dismissible, onDismiss, className, children, role, ...rest
}: AlertProps) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const Icon = icon === false ? null : icon ?? ICONS[tone];
  return (
    <div
      className={cx('mn-alert', tone !== 'info' && `mn-alert--${tone}`, className)}
      role={role ?? (tone === 'danger' || tone === 'warning' ? 'alert' : undefined)}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      <div className="mn-alert-body">
        {title && <p className="mn-alert-title">{title}</p>}
        {text && <p className="mn-alert-text">{text}</p>}
        {children}
        {actions && <div className="mn-alert-actions">{actions}</div>}
      </div>
      {dismissible && (
        <button
          type="button"
          className="mn-alert-close"
          aria-label="Dismiss"
          onClick={() => {
            setOpen(false);
            onDismiss?.();
          }}
        >
          <X className="mn-icon--sm" aria-hidden />
        </button>
      )}
    </div>
  );
}

export interface BannerProps extends HTMLAttributes<HTMLDivElement> {
  /** neutral (default, ink) · primary (announcements) · warning (degraded service). */
  tone?: 'neutral' | 'primary' | 'warning';
  icon?: IconType;
  /** Show a dismiss button. The banner hides itself, then calls `onDismiss`. */
  dismissible?: boolean;
  onDismiss?: () => void;
}

/** Full-width strip above the app for maintenance windows and announcements. One at a time. */
export function Banner({ tone = 'neutral', icon: Icon, dismissible, onDismiss, className, children, ...rest }: BannerProps) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div
      className={cx('mn-banner', tone !== 'neutral' && `mn-banner--${tone}`, dismissible && 'is-dismissible', className)}
      role={tone === 'warning' ? 'alert' : undefined}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
      {dismissible && (
        <button
          type="button"
          className="mn-banner-close"
          aria-label="Dismiss"
          onClick={() => {
            setOpen(false);
            onDismiss?.();
          }}
        >
          <X className="mn-icon--sm" aria-hidden />
        </button>
      )}
    </div>
  );
}
