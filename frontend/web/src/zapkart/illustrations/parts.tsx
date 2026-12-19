/** Objects that appear in more than one ZapKart illustration. */
import type { ReactNode } from 'react';
import { BOLT, circle, clay, dark, deep, green, ink, iso, leaf, line, LINE, mint, n, paper, rect, stone, sun, trace, type V3 } from './iso';
import { Ball, Box, Face, Flat, Lathe, Move, OpenBox, Solid, Tube } from './solids';

/** Artwork drawn facing the viewer, pinned to a 3D point. */
export function Pinned({ at, turn = 0, scale = 1, children }: { at: V3; turn?: number; scale?: number; children: ReactNode }) {
  const [x, y] = iso(...at);
  return <g transform={`translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${scale})`}>{children}</g>;
}

/* --------------------------------------------------------------- Groceries */

export function Leaves({ at, scale = 1 }: { at: V3; scale?: number }) {
  return (
    <Pinned at={at} scale={scale}>
      <g {...line}>
        <path d="M0 4C-12 0-24-8-26-20C-20-24-12-22-9-17C-11-28-6-36 1-39C9-35 12-27 9-17C13-23 21-25 27-20C25-8 12 0 0 4Z" fill={green} />
        <path d="M0 4C-3-10-3-22 1-33M0 2C-6-6-13-12-20-16M0 2C6-6 13-12 21-16" fill="none" stroke={paper} />
      </g>
    </Pinned>
  );
}

export function Carrot({ at, turn = 0, scale = 1 }: { at: V3; turn?: number; scale?: number }) {
  return (
    <Pinned at={at} turn={turn} scale={scale}>
      <g {...line}>
        <path d="M-2-18C-12-26-12-34-8-38C-4-36-2-32 0-28C0-36 2-42 6-43C10-38 8-28 3-18Z" fill={green} />
        <path d="M-8-16C-8-21 9-21 9-16C9-2 4 12 0 20C-4 12-8-2-8-16Z" fill={clay} />
        <path d="M-7-8H-1M2 0H7M-4 7H0" fill="none" />
      </g>
    </Pinned>
  );
}

export function Baguette({ at, turn = 0, scale = 1 }: { at: V3; turn?: number; scale?: number }) {
  return (
    <Pinned at={at} turn={turn} scale={scale}>
      <g {...line}>
        <rect x={-9} y={-64} width={18} height={84} rx={9} fill={sun} />
        <path d="M-5-46L5-52M-5-32L5-38M-5-18L5-24M-5-4L5-10" fill="none" stroke={paper} strokeWidth={2} />
      </g>
    </Pinned>
  );
}

export function Bottle({ at: [x, y, z] }: { at: V3 }) {
  return (
    <g>
      <Lathe at={[x, y, z]} rings={[[9, 0, paper], [9, 26, paper], [4.5, 38, paper], [4.5, 44]]} />
      <Lathe at={[x, y, z + 44]} rings={[[5.5, 0, green], [5.5, 6]]} cap={green} />
    </g>
  );
}

export function Jar({ at: [x, y, z], fill = sun }: { at: V3; fill?: string }) {
  return (
    <g>
      <Lathe at={[x, y, z]} rings={[[9, 0, fill], [9, 6, paper], [9, 15, fill], [9, 20]]} />
      <Lathe at={[x, y, z + 20]} rings={[[8, 0, ink], [8, 4]]} cap={paper} />
    </g>
  );
}

export function Can({ at, fill = green }: { at: V3; fill?: string }) {
  return <Lathe at={at} rings={[[7.5, 0, paper], [7.5, 4, fill], [7.5, 18, paper], [7.5, 22]]} />;
}

/** Gable-top carton. */
export function Carton({ at: [x, y, z], fill = green }: { at: V3; fill?: string }) {
  const s = 18;
  const h = 26;
  const mid = y + s / 2;
  return (
    <g>
      <Box at={[x, y, z]} size={[s, s, h]} left={fill} right={paper} />
      <Solid axis="x" shape={[[y, z + h], [y + s, z + h], [mid + 1, z + h + 10], [mid + 1, z + h + 15], [mid - 1, z + h + 15], [mid - 1, z + h + 10]]} from={x} to={x + s} left={paper} right={stone} top={paper} />
      <Face plane="left" at={[x, y + s, z + h]}><circle cx={9} cy={13} r={5} fill={paper} {...line} /></Face>
    </g>
  );
}

export function Packet({ at: [x, y, z], size = [20, 14, 28], fill = leaf }: { at: V3; size?: V3; fill?: string }) {
  return (
    <g>
      <Box at={[x, y, z]} size={size} left={fill} right={paper} />
      <Face plane="left" at={[x, y + size[1], z + size[2]]}><rect x={3} y={size[2] * 0.32} width={size[0] - 6} height={size[2] * 0.36} rx={2} fill={paper} {...line} /></Face>
    </g>
  );
}

/* --------------------------------------------------------- Bags and crates */

/** ZapKart delivery bag with groceries showing at the top. */
export function Bag({ at: [x, y, z] }: { at: V3 }) {
  return (
    <OpenBox at={[x, y, z]} size={[50, 34, 62]} left={green} right={deep} inside={stone} insideShade={dark}>
      <Baguette at={[x + 12, y + 10, z + 62]} turn={-14} />
      <Bottle at={[x + 34, y + 10, z + 40]} />
      <Leaves at={[x + 12, y + 24, z + 58]} scale={0.95} />
      <Carrot at={[x + 41, y + 16, z + 62]} turn={16} scale={0.9} />
      <Ball at={[x + 30, y + 26, z + 60]} r={11} fill={clay} />
    </OpenBox>
  );
}

/** Bolt printed on the near side of a Bag. Separate, so it draws on top of the bag walls. */
export function BaggedOrder({ at }: { at: V3 }) {
  const [x, y, z] = at;
  return (
    <g>
      <Bag at={at} />
      <Face plane="left" at={[x + 15, y + 34, z + 46]}><path d={BOLT} fill={paper} {...line} /></Face>
    </g>
  );
}

function Slats({ w, h }: { w: number; h: number }) {
  return (
    <>
      <path d={`M0 ${h / 3}H${w}M0 ${(h * 2) / 3}H${w}`} fill="none" {...line} />
      <rect x={w * 0.36} y={h * 0.11} width={w * 0.28} height={h * 0.14} rx={h * 0.07} fill={dark} />
    </>
  );
}

export function Crate({ at: [x, y, z], size: [w, d, h] = [76, 52, 30], children }: { at: V3; size?: V3; children?: ReactNode }) {
  return (
    <g>
      <OpenBox at={[x, y, z]} size={[w, d, h]} left={sun} right={paper} inside={stone} insideShade={dark}>{children}</OpenBox>
      <Face plane="left" at={[x, y + d, z + h]}><Slats w={w} h={h} /></Face>
      <Face plane="right" at={[x + w, y + d, z + h]}><Slats w={d} h={h} /></Face>
    </g>
  );
}

/* ------------------------------------------------------------------ Places */

export function Tree({ at: [x, y, z], size = 1 }: { at: V3; size?: number }) {
  return (
    <g>
      <Tube points={[[x, y, z], [x, y, z + 16 * size]]} r={1} fill={ink} line={0} />
      <Ball at={[x, y, z + 26 * size]} r={14 * size} fill={green} />
    </g>
  );
}

/** Map pin standing on a point. */
export function Pin({ at, scale = 1 }: { at: V3; scale?: number }) {
  return (
    <Pinned at={at} scale={scale}>
      <ellipse rx={10} ry={5} fill={dark} opacity={0.18} />
      <g className="mn-art-bob">
        <path d="M0-4C-6-16-18-24-18-38A18 18 0 0 1 18-38C18-24 6-16 0-4Z" fill={clay} {...line} />
        <circle cy={-38} r={7} fill={paper} {...line} />
      </g>
    </Pinned>
  );
}

function Awning({ x, w, y, z }: { x: number; w: number; y: number; z: number }) {
  const count = 9;
  const s = w / count;
  const [out, drop, lip] = [y + 20, z - 14, z - 20];
  return (
    <g>
      <Solid axis="x" shape={[[y, z], [out, drop], [out, lip], [y, z - 6]]} from={x} to={x + w} top={paper} left={paper} right={deep} />
      {Array.from({ length: count }, (_, i) => i % 2 === 0 && (
        <g key={i} stroke={ink} strokeWidth={LINE}>
          <Flat points={[[x + i * s, y, z], [x + (i + 1) * s, y, z], [x + (i + 1) * s, out, drop], [x + i * s, out, drop]]} fill={green} />
          <Flat points={[[x + i * s, out, drop], [x + (i + 1) * s, out, drop], [x + (i + 1) * s, out, lip], [x + i * s, out, lip]]} fill={deep} />
        </g>
      ))}
    </g>
  );
}

/** The neighbourhood store: awning, full shelves in the window, bolt on the roof. */
export function Store({ at, closed }: { at: V3; closed?: boolean }) {
  const [w, d, h] = [112, 70, 70];
  return (
    <Move by={at}>
      <Box at={[-8, -8, 0]} size={[w + 16, d + 34, 5]} r={8} top={mint} left={leaf} right={paper} />
      <Box at={[0, 0, 5]} size={[w, d, h]} r={4} left={paper} right={stone} />
      <Box at={[8, 8, h + 5]} size={[w - 16, d - 16, 4]} top={stone} left={paper} right={stone} />
      <Face plane="left" at={[8, d, h - 14]}>
        {closed ? (
          <>
            <rect width={96} height={50} rx={3} fill={stone} {...line} />
            <path d="M0 10H96M0 18H96M0 26H96M0 34H96M0 42H96" fill="none" {...line} />
            <circle cx={48} cy={46} r={2.5} fill={dark} />
          </>
        ) : (
          <>
            <rect width={66} height={46} rx={3} fill={mint} {...line} />
            <path d="M3 24.5H63M3 42.5H63" {...line} />
            <g {...line}>
              <rect x={7} y={11} width={8} height={13} fill={green} /><rect x={17} y={8} width={7} height={16} fill={paper} /><rect x={26} y={13} width={10} height={11} rx={2} fill={sun} />
              <rect x={39} y={10} width={7} height={14} rx={3} fill={leaf} /><rect x={49} y={12} width={11} height={12} fill={paper} />
              <circle cx={11} cy={37} r={5} fill={clay} /><circle cx={21} cy={37} r={5} fill={clay} /><circle cx={31} cy={37} r={5} fill={sun} /><circle cx={41} cy={37} r={5} fill={leaf} />
              <rect x={49} y={30} width={10} height={12} fill={green} />
            </g>
            <g transform="translate(72 0)">
              <rect width={26} height={56} rx={2} fill={deep} {...line} /><rect x={5} y={8} width={16} height={26} rx={2} fill={mint} {...line} /><circle cx={21} cy={40} r={1.6} fill={paper} />
            </g>
          </>
        )}
      </Face>
      <Face plane="right" at={[w, d - 14, h - 10]}><rect width={42} height={30} rx={3} fill={mint} {...line} /><path d="M21 0V30M0 15H42" fill="none" {...line} /></Face>
      <Awning x={2} w={w - 4} y={d} z={h - 2} />
      <Solid axis="y" shape={rect(38, h + 9, 32, 5)} from={26} to={42} left={dark} right={dark} top={dark} />
      <Solid axis="y" shape={trace(`M60 ${h + 58} L40 ${h + 34} L52 ${h + 34} L46 ${h + 13} L70 ${h + 40} L58 ${h + 40} L65 ${h + 58}`)} from={30} to={38} left={green} right={deep} top={leaf} />
    </Move>
  );
}

/* ----------------------------------------------------------------- Scooter */

function Wheel({ x }: { x: number }) {
  return (
    <g>
      <Solid axis="y" shape={circle(x, 13, 13)} from={-5} to={5} left={dark} right={dark} top={dark} />
      <Solid axis="y" shape={circle(x, 13, 6.5)} from={5} to={6} left={paper} right={stone} top={stone} line={1} />
      <Face plane="left" at={[x, 6, 13]}><path className="mn-art-wheel" d="M0-6V6M-6 0H6" {...line} /></Face>
    </g>
  );
}

/** Delivery scooter and rider, driving to the lower right. Origin is on the ground at the rear of the seat. */
export function Scooter({ at, scale = 1 }: { at: V3; scale?: number }) {
  const [ox, oy] = iso(...at);
  return (
    <g transform={`translate(${n(ox)} ${n(oy)}) scale(${scale})`}>
      <Flat points={rect(-20, -14, 130, 30, 14).map(([x, y]): V3 => [x, y, 0])} fill={dark} opacity={0.14} />
      <g className="mn-art-ride">
        <Tube points={[[34, -7, 50], [60, -8, 46], [64, -7, 20]]} r={5.5} fill={dark} line={0.5} />
        <Wheel x={12} />
        <Solid
          axis="y" from={-9} to={9} left={green} right={deep} top={leaf}
          shape={trace('M42 12 L72 12 C80 12 82 17 84 25 L91 62 C92 69 90 73 86 73 C82 73 81 70 80 66 L73 31 C72 26 70 22 65 22 L52 22 C48 22 47 26 46 33 C45 41 42 46 36 46 L2 46 C-5 46 -8 42 -6 36 C-4 26 4 20 14 20 C24 20 34 18 38 14')}
        />
        <Wheel x={92} />
        <Solid axis="y" from={-7} to={7} left={green} right={deep} top={leaf} shape={trace('M76 21 C80 34 104 34 108 18 L104 16 C100 27 84 27 80 18')} />
        <Solid axis="y" from={-8} to={8} left={dark} right={dark} top={dark} shape={rect(4, 46, 42, 6, 3)} />
        <Box at={[-24, -18, 54]} size={[38, 36, 36]} r={4} left={green} right={deep} top={leaf} />
        <Box at={[-25, -19, 84]} size={[40, 38, 6]} r={4} left={paper} right={paper} />
        <Face plane="left" at={[-14, 18, 81]}><path d={BOLT} fill={paper} {...line} /></Face>
        <Solid axis="x" from={88} to={92} shape={circle(0, 56, 5.5)} left={paper} right={sun} />
        <Tube points={[[86, -15, 76], [84, 0, 74], [86, 15, 76]]} r={2.5} fill={dark} line={0} />
        <Tube points={[[44, -9, 84], [62, -13, 74], [82, -12, 77]]} r={4.5} fill={paper} />
        <Tube points={[[32, 0, 60], [42, 0, 86]]} r={12} fill={paper} />
        <Tube points={[[32, 9, 54], [58, 10, 48], [62, 9, 21]]} r={6} fill={dark} line={0.5} />
        <Tube points={[[61, 9, 18], [68, 9, 17]]} r={4} fill={paper} />
        <Tube points={[[42, 10, 86], [58, 15, 72], [82, 14, 77]]} r={5} fill={paper} />
        <Ball at={[50, 0, 113]} r={14} fill={green} />
        <Pinned at={[50, 0, 113]}><path d="M1-5C6-8 12-7 13.4-4C14 1 12 6 8 8.5C4 7 1 2 1-5Z" fill={dark} {...line} /></Pinned>
      </g>
    </g>
  );
}

/* ----------------------------------------------------------------- Shelves */

const rackPost = { left: paper, right: stone, top: paper };

export function Rack({ at, full = true }: { at: V3; full?: boolean }) {
  const [w, d] = [116, 34];
  const shelf = (z: number) => <Box at={[0, 0, z]} size={[w, d, 3]} left={green} right={deep} />;
  return (
    <Move by={at}>
      {[[0, 0], [w - 3, 0], [0, d - 3]].map(([x, y]) => <Box key={`${x}-${y}`} at={[x, y, 0]} size={[3, 3, 128]} {...rackPost} />)}
      {shelf(6)}
      {full && (
        <>
          <Crate at={[8, 4, 11]} size={[42, 26, 16]}><Ball at={[20, 12, 28]} r={8} fill={clay} /><Ball at={[34, 12, 28]} r={8} fill={clay} /><Ball at={[26, 21, 27]} r={8} fill={clay} /></Crate>
          <Packet at={[58, 8, 11]} fill={sun} /><Packet at={[84, 8, 11]} fill={leaf} />
        </>
      )}
      {shelf(47)}
      {full && <><Jar at={[16, 16, 52]} fill={sun} /><Jar at={[38, 16, 52]} fill={leaf} /><Jar at={[60, 16, 52]} fill={clay} /><Carton at={[78, 8, 52]} /></>}
      {shelf(98)}
      {full && <><Packet at={[8, 8, 103]} size={[24, 16, 22]} fill={green} /><Can at={[46, 16, 103]} fill={clay} /><Can at={[66, 16, 103]} fill={green} /><Can at={[86, 16, 103]} fill={sun} /></>}
      <Box at={[w - 3, d - 3, 0]} size={[3, 3, 128]} {...rackPost} />
    </Move>
  );
}
