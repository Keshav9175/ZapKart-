import type { LucideIcon } from 'lucide-react';

/** A Lucide icon component, e.g. `import { Plus } from 'lucide-react'`. */
export type IconType = LucideIcon;

/** Control heights: xs 24 · sm 28 · md 32 · lg 40 · xl 48. */
export type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** Status tones. Blue = action/selection, violet = AI only, the rest = status only. */
export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai' | 'info';

/** Tag hues, shown only as small swatches. */
export type Hue =
  | 'blue' | 'violet' | 'emerald' | 'green' | 'amber' | 'orange' | 'salmon' | 'pink'
  | 'cyan' | 'ocean' | 'indigo' | 'lime' | 'yellow' | 'slate' | 'stone' | 'ink';
