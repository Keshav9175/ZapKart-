import type { SVGAttributes } from 'react';
import { asset, cx } from '../core/utils';

export type IllustrationName = 'patients' | 'inbox' | 'calendar' | 'search' | 'lab' | 'ai' | 'success' | 'error';

export const illustrationNames: IllustrationName[] = ['patients', 'inbox', 'calendar', 'search', 'lab', 'ai', 'success', 'error'];

/** Line illustration from the sprite. Use only in empty, success and error states, never as decoration. */
export function Illustration({ name, className, ...rest }: { name: IllustrationName } & SVGAttributes<SVGSVGElement>) {
  return (
    <svg className={cx('mn-illo', className)} viewBox="0 0 200 150" aria-hidden {...rest}>
      <use href={`${asset('illustrations.svg')}#illo-${name}`} />
    </svg>
  );
}
