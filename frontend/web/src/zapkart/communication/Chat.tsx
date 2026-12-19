import type { HTMLAttributes, ReactNode } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { cx } from '../core/utils';
import { Avatar } from '../primitives/Avatar';
import { Photos } from './Photos';

export interface ChatProps extends HTMLAttributes<HTMLDivElement> {
  /** Accessible name for the conversation log. */
  label?: string;
}

/** A conversation log. Holds `<ChatDay>` dividers and `<Message>` rows. */
export function Chat({ label = 'Conversation', className, children, ...rest }: ChatProps) {
  return (
    <div role="log" aria-label={label} aria-live="polite" className={cx('mn-chat', className)} {...rest}>
      {children}
    </div>
  );
}

/** Centered day divider inside a chat: "Today", "Mon, Dec 14". */
export function ChatDay({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cx('mn-chat-day', className)} {...rest}>
      {children}
    </span>
  );
}

export type MessageDirection = 'in' | 'out' | 'ai' | 'note';

export interface MessageProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * in (default): from the other person, left-aligned.
   * out: from our side, right-aligned on light green.
   * note: a private note for the team. Full width on yellow with a lock, so nobody mistakes it for a reply.
   * ai: an AI draft or suggestion, violet. Use only for AI output.
   */
  from?: MessageDirection;
  /** Sender's full name. People get a portrait; AI messages get a sparkles tile. */
  author?: string;
  /** Replace the default avatar, or pass `false` to hide it (e.g. consecutive messages). */
  avatar?: ReactNode | false;
  /** Small line under the bubble: "Maria Delgado · 9:12 AM", "Read 9:20 AM". */
  meta?: ReactNode;
  /** Show the three-dot typing indicator instead of a bubble. */
  typing?: boolean;
  /** Photos under the text. Each one opens larger. */
  photos?: string[];
  /** First line of a private note. */
  noteLabel?: ReactNode;
}

/** One chat message: avatar, bubble and meta line. */
export function Message({ from = 'in', author, avatar, meta, typing, photos, noteLabel = 'Private note', className, children, ...rest }: MessageProps) {
  const art =
    avatar === false || from === 'note'
      ? null
      : avatar ?? (from === 'ai'
          ? <Avatar name={author ?? 'AI assistant'} icon={Sparkles} tint="violet" size="sm" />
          : author
            ? <Avatar name={author} size="sm" />
            : null);

  return (
    <div className={cx('mn-msg', from !== 'in' && `mn-msg--${from}`, className)} {...rest}>
      {art}
      {typing ? (
        <span className="mn-typing" role="status" aria-label={author ? `${author} is typing` : 'Typing'}>
          <i />
          <i />
          <i />
        </span>
      ) : (
        <div className="mn-msg-content">
          <div className="mn-msg-bubble">
            {from === 'note' && <span className="mn-msg-label"><Lock aria-hidden />{noteLabel}</span>}
            {children && <span className="mn-msg-text">{children}</span>}
            {photos && photos.length > 0 && <Photos photos={photos} />}
          </div>
          {meta && <div className="mn-msg-meta">{meta}</div>}
        </div>
      )}
    </div>
  );
}
