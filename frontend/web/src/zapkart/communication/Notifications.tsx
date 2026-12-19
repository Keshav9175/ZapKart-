import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Avatar } from '../primitives/Avatar';
import { Button } from '../primitives/Button';
import { IconBox, type IconBoxProps } from '../primitives/IconBox';

export interface NotificationListProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  /** Unread count shown as a blue counter next to the title. */
  unreadCount?: number;
  /** Shows "Mark all read" while anything is unread. */
  onMarkAllRead?: () => void;
  /** Extra header actions (settings, filters). */
  actions?: ReactNode;
}

/** The notifications panel: header with unread count and "Mark all read", then a list of <Notification>s. */
export function NotificationList({
  title = 'Notifications', unreadCount = 0, onMarkAllRead, actions, className, children, ...rest
}: NotificationListProps) {
  return (
    <section className={cx('mn-notifs', className)} aria-label={typeof title === 'string' ? title : 'Notifications'} {...rest}>
      <div className="mn-notifs-head">
        {title}
        {unreadCount > 0 && (
          <span className="mn-count mn-count--primary" aria-label={`${unreadCount} unread`}>
            {unreadCount}
          </span>
        )}
        <span className="mn-spacer" />
        {actions}
        {onMarkAllRead && unreadCount > 0 && (
          <Button variant="link" size="xs" onClick={onMarkAllRead}>
            Mark all read
          </Button>
        )}
      </div>
      <div className="mn-notifs-list">{children}</div>
    </section>
  );
}

export interface NotificationProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** System or record event: an icon tile. */
  icon?: IconType;
  /** Icon tile tone. Status tones for status, `ai` for AI work only. Default neutral. */
  tone?: IconBoxProps['tone'];
  /** Event caused by a person: their full name, shown as a portrait (wins over `icon`). */
  person?: string;
  /** "4 min ago". */
  time: ReactNode;
  dateTime?: string;
  unread?: boolean;
}

/** One notification row. Bold the noun the reader will act on; keep it to one sentence. */
export function Notification({
  icon, tone = 'neutral', person, time, dateTime, unread, className, children, type = 'button', ...rest
}: NotificationProps) {
  return (
    <button type={type} className={cx('mn-notif', unread && 'is-unread', className)} {...rest}>
      {person ? <Avatar name={person} size="md" /> : icon ? <IconBox icon={icon} tone={tone} /> : <span />}
      <span className="mn-notif-text">
        {children}
        <time dateTime={dateTime}>{time}</time>
      </span>
      {unread ? <span className="mn-dot" role="img" aria-label="Unread" /> : <span />}
    </button>
  );
}
