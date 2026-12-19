import { memo, type ComponentType, type SVGAttributes } from 'react';
import { cx } from '../core/utils';
import { ClosedScene, ComingSoonScene, EmptyCartScene, NoAddressScene, NoOrdersScene, NoResultsScene, NoServiceScene } from './scenes';
import { BagScene } from './bag';
import { AllDoneScene, EmptyShelfScene, LoadErrorScene, NoAccessScene, NoDataScene, NoTeamScene, StoreReadyScene } from './work-scenes';

export type ArtName = 'empty-cart' | 'no-results' | 'no-service' | 'closed' | 'no-orders' | 'no-address' | 'coming-soon'
  | 'no-access' | 'load-error' | 'all-done' | 'empty-shelf' | 'no-data' | 'no-team' | 'store-ready' | 'bag-filling';

const scenes: Record<ArtName, { box: string; Scene: ComponentType }> = {
  'empty-cart': { box: '-110 -122 246 242', Scene: EmptyCartScene },
  'no-results': { box: '-110 -134 240 260', Scene: NoResultsScene },
  'no-service': { box: '-120 -100 320 280', Scene: NoServiceScene },
  closed: { box: '-110 -150 260 270', Scene: ClosedScene },
  'no-orders': { box: '-150 -170 370 340', Scene: NoOrdersScene },
  'no-address': { box: '-140 -190 320 350', Scene: NoAddressScene },
  'coming-soon': { box: '-160 -150 370 350', Scene: ComingSoonScene },
  'no-access': { box: '-110 -100 220 230', Scene: NoAccessScene },
  'load-error': { box: '-130 -110 290 260', Scene: LoadErrorScene },
  'all-done': { box: '-110 -130 220 240', Scene: AllDoneScene },
  'empty-shelf': { box: '-130 -134 270 290', Scene: EmptyShelfScene },
  'no-data': { box: '-90 -80 230 200', Scene: NoDataScene },
  'no-team': { box: '-110 -100 220 220', Scene: NoTeamScene },
  'store-ready': { box: '-130 -150 290 280', Scene: StoreReadyScene },
  'bag-filling': { box: '96 40 300 320', Scene: BagScene },
};

export interface ArtProps extends SVGAttributes<SVGSVGElement> {
  name: ArtName;
  /** Describe the scene when it carries meaning. Leave out when the text next to it already says it. */
  label?: string;
}

/** ZapKart drawing for an empty state, or the log in page (bag-filling). Not for other page sections: those use product photos. */
export const Art = memo(function Art({ name, label, className, ...rest }: ArtProps) {
  const { box, Scene } = scenes[name];
  return (
    <svg className={cx('mn-art', className)} viewBox={box} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} {...rest}>
      <Scene />
    </svg>
  );
});
