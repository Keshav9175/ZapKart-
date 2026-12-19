import { BOLT, clay, dark, deep, green, ink, iso, leaf, line, mint, n, paper, rect, stone, sun, type V2, type V3 } from '@/zapkart/illustrations/iso';
import { Pinned, Tree } from '@/zapkart/illustrations/parts';
import { Box, Face, Flat, Lathe } from '@/zapkart/illustrations/solids';

const lay = (points: readonly V2[], z: number) => points.map(([x, y]): V3 => [x, y, z]);
const track = (...points: V3[]) => `M${points.map((p) => iso(...p).map(n).join(' ')).join('L')}`;

/** A small store on its own pad. A bag above it pops while it sends in orders. */
function MiniStore({ at: [x, y], delay = 0 }: { at: V3; delay?: number }) {
  return (
    <g>
      <Box at={[x - 5, y - 5, 0]} size={[42, 38, 3]} r={5} top={paper} left={stone} right={stone} />
      <Box at={[x, y, 3]} size={[32, 28, 24]} r={2} left={paper} right={stone} top={stone} />
      <Box at={[x - 2, y - 2, 27]} size={[36, 32, 6]} r={2} top={green} left={deep} right={deep} />
      <Face plane="left" at={[x + 4, y + 28, 23]}>
        <rect width={10} height={20} rx={1.5} fill={deep} {...line} />
        <rect x={14} y={3} width={11} height={9} rx={1.5} fill={mint} {...line} />
      </Face>
      <Face plane="right" at={[x + 32, y + 22, 21]}><rect width={14} height={9} rx={1.5} fill={mint} {...line} /></Face>
      <Pinned at={[x + 16, y + 14, 50]}>
        <g className="adm-art-ping" style={{ animationDelay: `${delay}s` }}>
          <rect x={-12} y={-9} width={24} height={18} rx={9} fill={paper} {...line} />
          <path d="M-5 -2.5h10l-1 7h-8z" fill={green} stroke={ink} strokeWidth={0.8} strokeLinejoin="round" />
          <path d="M-3 -2.5a3 3 0 0 1 6 0" fill="none" stroke={ink} strokeWidth={0.8} />
        </g>
      </Pinned>
    </g>
  );
}

/** The dashboard every store reports to. */
function Laptop() {
  const bars = [18, 28, 22, 36, 30, 44];
  return (
    <g>
      {/* screen, standing at the back of the base */}
      <Box at={[-10, 0, 6]} size={[156, 7, 104]} r={5} top={stone} left={dark} right={deep} />
      <Face plane="left" at={[-4, 7, 104]}>
        <rect width={144} height={94} rx={3} fill={dark} {...line} />
        {/* side menu */}
        <rect x={6} y={6} width={22} height={82} rx={3} fill={deep} />
        <path d={BOLT} transform="translate(11 10) scale(0.5)" fill={green} />
        {[30, 40, 50, 60].map((y, i) => <rect key={y} x={10} y={y} width={14} height={4} rx={2} fill={i === 0 ? leaf : green} opacity={i === 0 ? 1 : 0.55} />)}
        {/* numbers */}
        {[34, 70, 106].map((x, i) => (
          <g key={x} transform={`translate(${x} 6)`}>
            <rect width={32} height={18} rx={3} fill={deep} />
            <rect x={4} y={4} width={12} height={3} rx={1.5} fill={leaf} opacity={0.7} />
            <rect className="adm-art-tick" x={4} y={10} width={i === 1 ? 18 : 22} height={4} rx={2} fill={i === 2 ? sun : paper} style={{ animationDelay: `${i * 0.4}s` }} />
          </g>
        ))}
        {/* sales bars and trend */}
        <rect x={34} y={30} width={68} height={58} rx={3} fill={deep} />
        {bars.map((h, i) => (
          <rect key={i} className="adm-art-bar" x={40 + i * 10} y={83 - h} width={6} height={h} rx={1.5} fill={i === bars.length - 1 ? sun : i % 2 ? leaf : green} style={{ animationDelay: `${i * 0.2}s` }} />
        ))}
        <path className="adm-art-trend" d="M41 66L51 56L61 60L71 46L81 50L93 36" fill="none" stroke={paper} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
        {/* share of orders by store */}
        <rect x={106} y={30} width={32} height={58} rx={3} fill={deep} />
        <circle cx={122} cy={50} r={10} fill="none" stroke={green} strokeWidth={5} opacity={0.4} />
        <circle className="adm-art-donut" cx={122} cy={50} r={10} fill="none" stroke={leaf} strokeWidth={5} pathLength={1} transform="rotate(-90 122 50)" />
        {[70, 77].map((y) => <rect key={y} x={112} y={y} width={20} height={3} rx={1.5} fill={leaf} opacity={0.6} />)}
      </Face>
      {/* base and keyboard */}
      <Box at={[-10, 7, 0]} size={[156, 92, 6]} r={6} top={stone} left={paper} right={stone} />
      <Flat points={lay(rect(4, 14, 128, 46, 3), 6)} fill={paper} stroke={ink} strokeWidth={1} />
      <path d={[22, 30, 38, 46, 54].map((y) => track([10, y, 6], [126, y, 6])).join('')} stroke={stone} strokeWidth={2.5} strokeLinecap="round" fill="none" />
      <Flat points={lay(rect(48, 66, 40, 24, 3), 6)} fill={paper} stroke={ink} strokeWidth={1} />
    </g>
  );
}

/** Sign in is protected: a shield with a lock, floating. */
function Shield({ at }: { at: V3 }) {
  return (
    <>
      <Pinned at={[at[0], at[1], 0]}><ellipse rx={20} ry={8} fill={dark} opacity={0.16} /></Pinned>
      <Pinned at={at}>
        <g className="mn-art-bob">
          <path d="M3 -34L33 -24V2C33 22 18 34 3 40C-12 34 -27 22 -27 2V-24Z" fill={deep} {...line} />
          <path d="M0 -36L30 -26V0C30 20 15 32 0 38C-15 32 -30 20 -30 0V-26Z" fill={green} {...line} />
          <path d="M0 -29L23 -21V0C23 15 12 25 0 30C-12 25 -23 15 -23 0V-21Z" fill="none" stroke={leaf} strokeWidth={1.5} />
          <path d="M-7 -6V-11A7 7 0 0 1 7 -11V-6" fill="none" stroke={paper} strokeWidth={3.5} strokeLinecap="round" />
          <rect x={-12} y={-7} width={24} height={20} rx={4} fill={paper} {...line} />
          <circle cy={1} r={3} fill={dark} /><path d="M0 2V8" stroke={dark} strokeWidth={2.4} strokeLinecap="round" />
        </g>
      </Pinned>
    </>
  );
}

function Coins({ at: [x, y] }: { at: V3 }) {
  return (
    <g>
      {[0, 5, 10, 15].map((z) => <Lathe key={z} at={[x, y, z]} rings={[[11, 0, clay], [11, 5]]} cap={sun} />)}
      <Lathe at={[x + 26, y + 4, 0]} rings={[[11, 0, clay], [11, 5]]} cap={sun} />
      <Lathe at={[x + 26, y + 4, 5]} rings={[[11, 0, clay], [11, 5]]} cap={sun} />
    </g>
  );
}

/**
 * Beside the log in form: three stores send their orders along the routes into one dashboard,
 * and a shield keeps the way in locked. Built with the shared ZapKart drawing kit.
 */
export function LoginScene() {
  const route = { className: 'mn-art-route', stroke: deep, strokeWidth: 2, strokeLinecap: 'round', fill: 'none', opacity: 0.55 } as const;
  return (
    <svg className="mn-art adm-scene" viewBox="-276 -156 562 372" aria-hidden>
      <Box at={[-130, -130, -12]} size={[340, 330, 12]} r={32} top={mint} left={leaf} right={stone} />
      <Tree at={[-112, -24, 0]} size={1.2} /><Tree at={[-96, 18, 0]} size={0.85} />
      <MiniStore at={[94, -116, 0]} delay={0.6} />
      <MiniStore at={[-118, 70, 0]} />
      <path {...route} d={track([110, -80, 0], [110, 0, 0])} />
      <path {...route} d={track([-80, 86, 0], [-10, 86, 0])} />
      <path {...route} d={track([176, 150, 0], [176, 60, 0], [146, 60, 0])} />
      <Laptop />
      <Tree at={[186, -40, 0]} size={1} /><Tree at={[186, -96, 0]} size={0.8} />
      <Coins at={[-40, 140, 0]} />
      <MiniStore at={[160, 152, 0]} delay={1.2} />
      <Shield at={[60, 160, 46]} />
      <Tree at={[-108, 176, 0]} size={0.8} />
    </svg>
  );
}
