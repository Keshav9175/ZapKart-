import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { Illustration, type IllustrationName } from '../primitives/Illustration';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  text?: ReactNode;
  /** Spot illustration. Only for empty, success and error moments. */
  illustration?: IllustrationName;
  /** Larger drawing instead of the spot illustration, e.g. `<Art name="empty-cart" />`. */
  art?: ReactNode;
  /** Buttons under the text. */
  actions?: ReactNode;
  /** Error page layout with a large code such as 404. */
  code?: ReactNode;
  /** It is the whole page: the title becomes the page's main heading, for screen readers. */
  page?: boolean;
}

/** Empty, success and error states. Say what happened and what to do next. */
export function EmptyState({ title, text, illustration, art, actions, code, page, className, ...rest }: EmptyStateProps) {
  const Title = page ? 'h1' : 'p';
  return (
    <div className={cx(code !== undefined ? 'mn-error-page' : 'mn-empty', className)} {...rest}>
      {art && <div className="mn-empty-art mn-empty-art--scene">{art}</div>}
      {illustration && !art && (
        <div className="mn-empty-art">
          <Illustration name={illustration} />
        </div>
      )}
      {code !== undefined && <span className="mn-error-code">{code}</span>}
      <Title className="mn-empty-title">{title}</Title>
      {text && <p className="mn-empty-text">{text}</p>}
      {actions && <div className="u-row u-wrap u-center">{actions}</div>}
    </div>
  );
}
