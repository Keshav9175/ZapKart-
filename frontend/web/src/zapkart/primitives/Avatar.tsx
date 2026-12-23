import { useEffect, useState, type HTMLAttributes, type ReactNode } from 'react';
import { cx, initials } from '../core/utils';
import type { IconType } from '../core/types';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type AvatarTint = 'blue' | 'violet' | 'emerald' | 'amber' | 'salmon' | 'cyan' | 'ink';

/*
 * The portrait library (DiceBear Notionists, ~500 KB) loads on first use, so it stays out of
 * the main bundle. Until it arrives an avatar shows its initials; after that, portraits render
 * synchronously from the cache.
 */
type Painter = (seed: string) => string;
let painter: Painter | null = null;
let loading: Promise<Painter> | null = null;
function loadPainter(): Promise<Painter> {
  loading ??= Promise.all([import('@dicebear/core'), import('@dicebear/notionists')]).then(([core, style]) => {
    painter = (seed) => core.createAvatar(style, { seed, randomizeIds: true, backgroundColor: ['transparent'] }).toString();
    return painter;
  });
  return loading;
}
const cache = new Map<string, string>();
function portrait(seed: string, paint: Painter): string {
  let svg = cache.get(seed);
  if (!svg) {
    svg = paint(seed);
    cache.set(seed, svg);
  }
  return svg;
}

/** Portrait SVG for a seed, or '' while the library loads. */
function usePortrait(seed: string, enabled: boolean): string {
  const [, setReady] = useState(painter !== null);
  useEffect(() => {
    if (!enabled || painter) return;
    let live = true;
    loadPainter().then(() => live && setReady(true)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled]);
  return enabled && painter ? portrait(seed, painter) : '';
}

const TINTS: AvatarTint[] = ['blue', 'emerald', 'amber', 'salmon', 'cyan', 'violet'];
function tintFor(name: string): AvatarTint {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Full name. Seeds the portrait and the initials, and becomes the accessible label. */
  name: string;
  /**
   * person (default): illustrated portrait.
   * org / team: initials (or an icon) on a square tile, never a face.
   */
  kind?: 'person' | 'org' | 'team';
  size?: AvatarSize;
  /** Background tint. Defaults to a stable tint derived from the name. */
  tint?: AvatarTint;
  /** Show initials instead of a portrait (e.g. a patient who has not consented to imagery). */
  initialsOnly?: boolean;
  /** Real photo URL; wins over the portrait. */
  src?: string;
  /** Icon for org/team avatars. */
  icon?: IconType;
  outline?: boolean;
  /** Presence dot. */
  status?: 'online' | false;
}

/**
 * People get an illustrated portrait; organisations and teams get initials or an icon.
 * Initials: 12px at xs (one letter), sm and md; 14 at lg, 20 at xl, 26 at 2xl. Never below 12px.
 */
export function Avatar({
  name, kind = 'person', size = 'md', tint, initialsOnly, src, icon: Icon, outline, status, className, ...rest
}: AvatarProps) {
  const isPerson = kind === 'person';
  const wantsArt = isPerson && !initialsOnly && !src && !Icon;
  const art = usePortrait(name, wantsArt);
  const showArt = art !== '';

  const content: ReactNode = src ? <img src={src} alt="" /> : Icon ? <Icon aria-hidden /> : showArt ? null : size === 'xs' ? initials(name).slice(0, 1) : initials(name);

  const el = (
    <span
      role="img"
      aria-label={name}
      className={cx(
        'mn-avatar',
        `mn-avatar--${size}`,
        !outline && `mn-avatar--${tint ?? tintFor(name)}`,
        !isPerson && 'mn-avatar--square',
        outline && 'mn-avatar--outline',
        showArt && 'has-art',
        className,
      )}
      {...(showArt ? { dangerouslySetInnerHTML: { __html: art } } : {})}
      {...rest}
    >
      {showArt ? undefined : content}
    </span>
  );

  if (!status) return el;
  return (
    <span className="mn-avatar-wrap">
      {el}
      <span className="mn-avatar-status" aria-label="Online" />
    </span>
  );
}

export interface AvatarStackProps extends HTMLAttributes<HTMLDivElement> {
  names: string[];
  /** Real photos, in the same order as the names. */
  photos?: (string | undefined)[];
  size?: AvatarSize;
  /** Show at most this many, then a "+N" tile. */
  max?: number;
}

/** Overlapping portraits for a care team or watchers. */
export function AvatarStack({ names, photos, size = 'sm', max = 4, className, ...rest }: AvatarStackProps) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <div className={cx('mn-avatar-stack', className)} aria-label={names.join(', ')} {...rest}>
      {shown.map((n, i) => (
        <Avatar key={i} name={n} src={photos?.[i]} size={size} />
      ))}
      {extra > 0 && (
        <span className={cx('mn-avatar', `mn-avatar--${size}`, 'mn-avatar--outline')} aria-label={`${extra} more`}>
          +{extra}
        </span>
      )}
    </div>
  );
}

/** Organisation tile with the person's portrait tucked into the corner (e.g. referring clinic + doctor). */
export function AvatarCombo({ org, person, className }: { org: string; person: string; className?: string }) {
  return (
    <span className={cx('mn-avatar-combo', className)}>
      <Avatar name={org} kind="org" />
      <Avatar name={person} size="xs" />
    </span>
  );
}
