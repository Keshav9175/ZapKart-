import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';

/**
 * Type roles, ordered by priority.
 * P1 (what the screen is about): display, page-title, app-title, section-title, item-title, data-lg, data
 * P2 (what people scan for):     body, label
 * P3 (supports a decision):      meta, code
 * P4 (rarely needed):            caption
 */
export type TextRole =
  | 'display' | 'page-title' | 'app-title' | 'section-title' | 'item-title'
  | 'body' | 'label' | 'meta' | 'caption' | 'data-lg' | 'data' | 'code';

const defaultTag: Record<TextRole, ElementType> = {
  display: 'h1',
  'page-title': 'h1',
  'app-title': 'h2',
  'section-title': 'h3',
  'item-title': 'p',
  body: 'p',
  label: 'span',
  meta: 'span',
  caption: 'span',
  'data-lg': 'span',
  data: 'span',
  code: 'code',
};

export interface TextProps extends HTMLAttributes<HTMLElement> {
  /** The type role. Size, weight and colour come from priority, never set them by hand. */
  as?: ElementType;
  variant?: TextRole;
  children?: ReactNode;
}

/** Text with a priority role: `<Text variant="meta">Updated 2h ago</Text>`. */
export function Text({ variant = 'body', as, className, children, ...rest }: TextProps) {
  const Tag = as ?? defaultTag[variant];
  return (
    <Tag className={cx(`mn-t-${variant}`, className)} {...rest}>
      {children}
    </Tag>
  );
}
