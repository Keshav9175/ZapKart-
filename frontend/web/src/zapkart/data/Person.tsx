import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { Avatar, type AvatarSize } from '../primitives/Avatar';

export interface PersonProps extends HTMLAttributes<HTMLSpanElement> {
  /** Full name. Seeds the avatar. */
  name: string;
  /** Real photo URL. Without one, the illustrated portrait shows. */
  photo?: string;
  /** Second line: role, MRN, organisation. */
  meta?: ReactNode;
  /** Avatar size. Default md (32). */
  size?: AvatarSize;
  /** person (portrait, default) · org / team (initials tile). */
  kind?: 'person' | 'org' | 'team';
  /** Initials instead of a portrait. */
  initialsOnly?: boolean;
  /** Presence dot on the avatar. */
  online?: boolean;
  /** Replace the avatar entirely, e.g. with <AvatarCombo>. */
  avatar?: ReactNode;
  /** Text shown instead of `name` (e.g. "Hannah Lee (You)"). */
  label?: ReactNode;
}

/** Avatar plus name and one line of meta. The building block for owner cells, assignees and authors. */
export function Person({ name, photo, meta, size = 'md', kind = 'person', initialsOnly, online, avatar, label, className, ...rest }: PersonProps) {
  return (
    <span className={cx('mn-person', className)} {...rest}>
      {avatar ?? <Avatar name={name} src={photo} size={size} kind={kind} initialsOnly={initialsOnly} status={online ? 'online' : false} />}
      <span className="mn-person-text">
        <span className="mn-person-name">{label ?? name}</span>
        {meta != null && <span className="mn-person-meta">{meta}</span>}
      </span>
    </span>
  );
}
