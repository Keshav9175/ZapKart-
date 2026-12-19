/**
 * Log in drawing, flat and seen from the front: a paper bag lands, groceries drop in one by one,
 * then a hand picks the full bag up and carries it off. One loop is 8s; the timing lives in motion.css.
 * With reduced motion it is a still picture of the full bag.
 */
import type { CSSProperties, ReactNode } from 'react';
import { BOLT } from './iso';

const kraft = { front: '#f4b54f', side: '#e39a3b', inside: '#c47a26', fold: '#c97d24', label: '#f9d58f' };
const skin = { base: '#f6c09b', shade: '#e8a37a' };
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

      {/* Dust in front of the bag, where it lands */}
      {dust.map(({ x, y, r, dx, dy }) => (
        <g key={x} className="mn-art-bag-dust" style={drift(dx, dy)} fill="#ffffff">
          <circle cx={x - r * 0.7} cy={y} r={r * 0.65} /><circle cx={x + r * 0.7} cy={y} r={r * 0.65} /><circle cx={x} cy={y - r * 0.4} r={r * 0.85} />
        </g>
      ))}

      {/* The hand that carries the bag away. Fingers close over the front handle. */}
      <g className="mn-art-bag-hand">
        <path d="M296 110L440 62" stroke={skin.base} strokeWidth={34} strokeLinecap="round" />
        <path d="M372 86L452 58" stroke="#ffffff" strokeWidth={44} strokeLinecap="round" />
        <path d="M368 70L380 108" stroke="#cbefdb" strokeWidth={10} strokeLinecap="round" />
        <ellipse cx={268} cy={112} rx={34} ry={22} fill={skin.base} transform="rotate(-14 268 112)" />
        {[222, 236, 250, 264].map((x, i) => (
          <rect key={x} x={x} y={106 + (i === 0 ? 6 : 0)} width={13} height={30} rx={6.5} fill={skin.base} stroke={skin.shade} strokeWidth={2} />
        ))}
        <rect x={252} y={92} width={30} height={13} rx={6.5} fill={skin.base} stroke={skin.shade} strokeWidth={2} transform="rotate(-24 252 92)" />
      </g>
    </>
  );
}
