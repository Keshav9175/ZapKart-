/**
 * Log in drawing, flat and seen from the front: a paper bag lands, groceries drop in one by one,
 * then a hand picks the full bag up and carries it off. One loop is 8s; the timing lives in motion.css.
 * With reduced motion it is a still picture of the full bag.
 */
import type { CSSProperties, ReactNode } from 'react';
import { BOLT } from './iso';

const kraft = { front: '#f4b54f', side: '#e39a3b', inside: '#c47a26', fold: '#c97d24', label: '#f9d58f' };
const skin = { base: '#f6c09b', shade: '#e8a37a', line: '#d58a60', nail: '#fde0cd' };
const shirt = { base: '#ffffff', shade: '#dff1e7', fold: '#cfe6da', cuff: '#cbefdb', cuffShade: '#a9dfc1' };
const brand = 'var(--brand-600)';

/** Where the bag stands: the middle of its base. Squash and stretch pivot here. */
const BAG_BASE = { x: 237, y: 332 };

/** A grocery at its resting place in the bag. It falls in from above, in the order listed. */
function Item({ n, x, y, turn = 0, children }: { n: number; x: number; y: number; turn?: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`mn-art-item mn-art-item-${n}`}>
        <g transform={`rotate(${turn})`}>{children}</g>
      </g>
    </g>
  );
}

const Tomato = () => (
  <>
    <circle r={17} fill="#ef5a3c" />
    <circle cx={-6} cy={-5} r={4} fill="#ff8a6a" />
    <path d="M0-15L5-21L4-14L11-15L5-10L0-13L-5-10L-11-15L-4-14L-5-21Z" fill="#2e9b55" />
  </>
);

const Apple = () => (
  <>
    <circle cx={-7} r={16} fill="#e2403b" /><circle cx={7} r={16} fill="#e2403b" />
    <circle cx={-9} cy={-6} r={4} fill="#f2776d" />
    <rect x={-1.5} y={-24} width={3} height={12} rx={1.5} fill="#7a4a24" />
    <ellipse cx={8} cy={-20} rx={8} ry={4} fill="#4cb963" transform="rotate(-24 8 -20)" />
  </>
);

const Milk = () => (
  <>
    <rect x={-8} y={-44} width={16} height={16} fill="#ffffff" />
    <rect x={-9} y={-52} width={18} height={9} rx={3} fill={brand} />
    <rect x={-15} y={-32} width={30} height={62} rx={9} fill="#ffffff" />
    <rect x={-15} y={-10} width={30} height={18} fill="#cbefdb" />
    <path d="M-3-7L-7 1H-1L-3 6L4-2H-1L1-7Z" fill={brand} />
  </>
);

const Greens = () => (
  <>
    <rect x={-6} y={0} width={12} height={44} rx={5} fill="#a8d98a" />
    <circle cx={-15} cy={-4} r={15} fill="#2f9e55" /><circle cx={15} cy={-4} r={15} fill="#2f9e55" />
    <circle cy={-16} r={17} fill="#37ad5f" /><circle cy={4} r={13} fill="#2f9e55" />
    <circle cx={-6} cy={-20} r={5} fill="#5cc981" /><circle cx={12} cy={-8} r={4} fill="#5cc981" />
  </>
);

const Carrot = () => (
  <>
    <ellipse cx={-6} cy={-44} rx={5} ry={12} fill="#3aa65e" transform="rotate(-20 -6 -44)" />
    <ellipse cx={6} cy={-44} rx={5} ry={12} fill="#2e9b55" transform="rotate(20 6 -44)" />
    <ellipse cy={-48} rx={4} ry={12} fill="#45b86a" />
    <path d="M-12-34Q0-40 12-34L3 40Q0 44-3 40Z" fill="#ff8a3d" />
    <path d="M-7-16H-1M2-2H8M-5 12H0" stroke="#e2702a" strokeWidth={2.5} strokeLinecap="round" />
  </>
);

const Baguette = () => (
  <>
    <rect x={-13} y={-64} width={26} height={128} rx={13} fill="#e9a54b" />
    <path d="M-6-44L6-52M-6-24L6-32M-6-4L6-12M-6 16L6 8" stroke="#f8d29a" strokeWidth={3.5} strokeLinecap="round" />
  </>
);

/**
 * A right hand seen from the back, closed around the front handle. 0,0 is the top of the handle.
 * The sleeve runs far past the drawing, so its end is never on screen.
 */
const Hand = () => (
  <g strokeLinecap="round" fill="none">
    {/* Forearm, wrist, back of the hand and thumb: one shape, with the shaded side on top */}
    <path d="M50-104C37-90 27-75 15-64C5-55-5-50-14-43C-27-34-34-24-36-11C-37-3-35 5-29 5C-23 5-22-2-21-8L25-9C26-24 27-36 34-46C43-56 59-67 73-79Z" fill={skin.base} />
    <path d="M73-79C59-67 43-56 34-46C27-36 26-24 25-9L19-9C20-25 21-38 28-48C38-60 54-73 67-86Z" fill={skin.shade} opacity={0.6} />
    {/* Little finger to first finger, darker where they curl under the handle */}
    <g fill={skin.base}>
      <path d="M13-15C14-21 24-20 25-13C26-6 25-1 24 4C22 11 13 10 13 3Z" />
      <path d="M1-19C2-26 13-25 13-18C14-8 14 0 13 7C12 14 1 14 1 7Z" />
      <path d="M-11-20C-11-27 1-27 1-20C2-9 2 2 1 9C0 16-11 16-11 9Z" />
      <path d="M-23-15C-23-22-11-23-11-16C-10-7-10 0-11 6C-12 13-23 13-23 6Z" />
    </g>
    <g fill={skin.shade} opacity={0.75}>
      <path d="M13 1Q18 4 24.4 1L24 4C22 11 13 10 13 3Z" />
      <path d="M1 4Q7 7.5 13.3 4L13 7C12 14 1 14 1 7Z" />
      <path d="M-11 6Q-5 9.5 1.2 6L1 9C0 16-11 16-11 9Z" />
      <path d="M-23 3Q-17 6.5-10.7 3L-11 6C-12 13-23 13-23 6Z" />
    </g>
    {/* Between the fingers, the fold of the thumb, then the knuckles */}
    <path d="M-11-11V8M1-12V9M13-10V5M-21-6C-21-14-18-21-11-28" stroke={skin.line} strokeWidth={1.5} />
    <path d="M-8-23Q-5-26-2-24M4-22Q7-25 10-22.5M16-17.5Q19-20 22-17" stroke={skin.line} strokeWidth={1.5} opacity={0.75} />
    <path d="M-33.5-6C-33.5-9.5-27-9.5-27-6C-27-2-28 2-30.3 2C-32.8 2-33.5-2-33.5-6Z" fill={skin.nail} />
    {/* Sleeve and cuff */}
    <g transform="translate(23 -55) rotate(-43)">
      <path d="M44-22C220-28 400-31 560-33V33C400 31 220 28 44 22Z" fill={shirt.base} />
      <path d="M44 22C220 28 400 31 560 33V18C400 17 220 13 44 9Z" fill={shirt.shade} />
      <path d="M66-14Q76-8 78 2M96-20Q106-12 107 0M70 16Q78 13 84 7" stroke={shirt.fold} strokeWidth={2.2} />
      <rect x={38} y={-24} width={15} height={48} rx={5} fill={shirt.cuff} />
      <path d="M38 9H53V19A5 5 0 0 1 48 24H43A5 5 0 0 1 38 19Z" fill={shirt.cuffShade} />
    </g>
  </g>
);

/** Dust kicked up where the bag lands: puff place and size, and the way it drifts (screen px). */
const dust = [
  { x: 150, y: 330, r: 16, dx: -40, dy: -14 },
  { x: 182, y: 338, r: 12, dx: -22, dy: 2 },
  { x: 296, y: 338, r: 12, dx: 22, dy: 2 },
  { x: 324, y: 330, r: 16, dx: 40, dy: -14 },
]
const drift = (dx: number, dy: number) => ({ '--dx': `${dx}px`, '--dy': `${dy}px` }) as CSSProperties;

export function BagScene() {
  return (
    <>
      <ellipse className="mn-art-bag-shadow" cx={BAG_BASE.x} cy={BAG_BASE.y + 4} rx={104} ry={9} fill="rgb(0 40 22 / 0.28)" />

      {/* The bag and the hand leave as one picture, so the bag never shows through the hand while they fade */}
      <g className="mn-art-bag-leave">
        <g className="mn-art-bag-carry">
          <g className="mn-art-bag-squash">
            {/* Back of the bag, seen over the front edge, with its handle */}
            <path d="M176 162H300V200H176Z" fill={kraft.inside} />
            <path d="M196 166C196 112 258 112 258 166" fill="none" stroke={kraft.inside} strokeWidth={9} strokeLinecap="round" />

            <Item n={1} x={284} y={190}><Tomato /></Item>
            <Item n={2} x={212} y={194}><Apple /></Item>
            <Item n={3} x={262} y={178}><Milk /></Item>
            <Item n={4} x={234} y={170}><Greens /></Item>
            <Item n={5} x={286} y={162} turn={18}><Carrot /></Item>
            <Item n={6} x={198} y={150} turn={-16}><Baguette /></Item>

            {/* Folded side */}
            <path d="M124 332L130 172L176 170L170 332Z" fill={kraft.side} />
            <path d="M152 176V292M152 292L126 330M152 292L170 330" fill="none" stroke={kraft.fold} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
            {/* Front, its handle and the ZapKart label */}
            <path d="M176 170H300L304 332H170Z" fill={kraft.front} />
            <path d="M210 172C210 114 272 114 272 172" fill="none" stroke={kraft.side} strokeWidth={9} strokeLinecap="round" />
            <rect x={203} y={174} width={14} height={9} rx={2} fill={kraft.fold} /><rect x={265} y={174} width={14} height={9} rx={2} fill={kraft.fold} />
            <circle cx={238} cy={234} r={23} fill={brand} />
            <path d={BOLT} fill="#ffffff" transform="translate(226.6 217.8) scale(1.2)" />
            <rect x={206} y={274} width={64} height={7} rx={3.5} fill={kraft.label} />
            <rect x={218} y={289} width={40} height={7} rx={3.5} fill={kraft.label} />
          </g>
        </g>

        <g className="mn-art-bag-hand">
          <g transform="translate(241 128)"><Hand /></g>
        </g>
      </g>

      {/* Dust in front of the bag, where it lands */}
      {dust.map(({ x, y, r, dx, dy }) => (
        <g key={x} className="mn-art-bag-dust" style={drift(dx, dy)} fill="#ffffff">
          <circle cx={x - r * 0.7} cy={y} r={r * 0.65} /><circle cx={x + r * 0.7} cy={y} r={r * 0.65} /><circle cx={x} cy={y - r * 0.4} r={r * 0.85} />
        </g>
      ))}
    </>
  );
}
