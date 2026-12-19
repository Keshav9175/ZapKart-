/** Drawings for empty moments: nothing in the cart, no results, no orders yet. Use them through <Art name="…" />. */
import { circle, dark, deep, clay, green, ink, iso, leaf, line, LINE, mint, n, paper, rect, stone, sun, type V2, type V3 } from './iso';
import { BaggedOrder, Carrot, Carton, Leaves, Pin, Pinned, Rack, Scooter, Store, Tree } from './parts';
import { Ball, Box, Face, Flat, Lathe, Move, OpenBox, Solid, Tube } from './solids';

const lay = (points: readonly V2[], z: number) => points.map(([x, y]): V3 => [x, y, z]);
/** Line through 3D points, for roads and belts. */
const track = (...points: V3[]) => `M${points.map((p) => iso(...p).map(n).join(' ')).join('L')}`;

function CartWheel({ x, y }: { x: number; y: number }) {
  return <Solid axis="y" shape={circle(x, 6, 6)} from={y} to={y + 3} left={paper} right={dark} top={dark} />;
}

function Bars({ w }: { w: number }) {
  const upright = Array.from({ length: Math.ceil(w / 12) - 1 }, (_, i) => `M${(i + 1) * 12} 0V46`).join('');
  return <path d={`M0 15H${w}M0 30H${w}${upright}`} fill="none" {...line} strokeWidth={0.8} />;
}

/** Groceries hop out of the cart one by one and fall back in. At rest they hide behind its front walls. */
export function EmptyCartScene() {
  return (
    <>
      <Lathe at={[50, 34, -8]} rings={[[84, 0, leaf], [84, 8]]} cap={mint} />
      <CartWheel x={14} y={4} /><CartWheel x={86} y={4} />
      <Box at={[6, 4, 14]} size={[88, 52, 3]} left={green} right={deep} top={leaf} />
      <CartWheel x={14} y={52} /><CartWheel x={86} y={52} />
      <g className="mn-art-cart">
      <Tube points={[[10, 56, 18], [4, 58, 36]]} r={1} fill={ink} line={0} /><Tube points={[[92, 56, 18], [96, 58, 36]]} r={1} fill={ink} line={0} />
      <Tube points={[[2, 6, 80], [-14, 6, 98]]} r={1.2} fill={ink} line={0} />
      <OpenBox at={[0, 0, 34]} size={[100, 60, 46]} left={paper} right={paper} inside={stone} insideShade={leaf}>
        <g className="mn-art-hop"><Carton at={[30, 18, 34]} /></g>
        <g className="mn-art-hop"><Carrot at={[60, 24, 62]} turn={10} /></g>
        <g className="mn-art-hop"><Ball at={[54, 36, 50]} r={13} fill={sun} /><Leaves at={[54, 36, 64]} scale={0.34} /></g>
      </OpenBox>
      <Face plane="left" at={[0, 60, 80]}><Bars w={100} /></Face><Face plane="right" at={[100, 60, 80]}><Bars w={60} /></Face>
      <Tube points={[[2, 54, 80], [-14, 54, 98]]} r={1.2} fill={ink} line={0} /><Tube points={[[-14, 2, 98], [-14, 58, 98]]} r={3} fill={green} />
      </g>
    </>
  );
}

export function NoResultsScene() {
  return (
    <>
      <Box at={[-16, -14, -6]} size={[150, 110, 6]} r={18} top={mint} left={leaf} />
      <Rack at={[0, 0, 0]} full={false} />
      <Carton at={[14, 8, 52]} />
      <Pinned at={[96, 62, 62]}>
        <g className="mn-art-bob" strokeLinecap="round">
          <path d="M24 28L46 54" stroke={ink} strokeWidth={8} /><path d="M24 28L46 54" stroke={green} strokeWidth={6} />
          <circle r={32} fill={paper} fillOpacity={0.86} stroke={ink} strokeWidth={5} /><circle r={32} fill="none" stroke={green} strokeWidth={5} />
          <path d="M-9-9L9 9M9-9L-9 9" stroke={ink} strokeWidth={2} /><path d="M-20-8A22 22 0 0 1-8-20" stroke={ink} strokeWidth={1} fill="none" />
        </g>
      </Pinned>
    </>
  );
}

export function NoServiceScene() {
  return (
    <>
      <Box at={[-10, 0, 0]} size={[130, 120, 10]} r={16} top={mint} left={green} right={deep} />
      <Flat points={lay([[-10, 88], [120, 88], [120, 104], [-10, 104]], 10)} fill={paper} stroke={ink} strokeWidth={LINE} />
      <g transform="translate(0 -10) scale(0.72)"><Store at={[14, 14, 0]} /></g>
      <path className="mn-art-route" d={track([0, 96, 10], [112, 96, 10])} stroke={green} strokeWidth={2} strokeLinecap="round" fill="none" />
      <path d={track([128, 96, 4], [164, 86, 4])} stroke={ink} strokeWidth={1.5} strokeDasharray="1 6" strokeLinecap="round" fill="none" />
      <Box at={[170, 24, 0]} size={[76, 84, 10]} r={16} top={stone} left={paper} right={stone} />
      <Tree at={[226, 44, 10]} size={0.8} />
      <Pin at={[204, 72, 10]} scale={1.2} />
    </>
  );
}

export function ClosedScene() {
  return (
    <>
      <Pinned at={[104, 0, 168]}><g className="mn-art-bob"><path d="M8-26A26 26 0 1 0 26 8A21 21 0 0 1 8-26Z" fill={sun} {...line} /></g></Pinned>
      <Store at={[0, 0, 0]} closed />
      <Tree at={[136, 40, 0]} size={1.2} />
    </>
  );
}

export function ComingSoonScene() {
  return (
    <>
      <Box at={[-20, -20, -6]} size={[244, 180, 6]} r={20} top={mint} left={leaf} />
      <Rack at={[4, -8, 0]} />
      <Move by={[0, 80, 0]}>
        {[10, 182].map((x) => <Box key={x} at={[x, 6, 0]} size={[5, 40, 30]} left={paper} right={stone} top={paper} />)}
        <Box at={[0, 0, 30]} size={[204, 52, 12]} r={6} top={stone} left={green} right={deep} />
        <Flat points={lay(rect(5, 7, 194, 38, 4), 42)} fill={dark} />
        <path className="mn-art-belt" d={track([10, 26, 42], [194, 26, 42])} stroke={leaf} strokeWidth={1.5} strokeLinecap="round" fill="none" />
        <Box at={[104, -6, 42]} size={[14, 8, 116]} left={green} right={deep} />
        <g className="mn-art-slide"><BaggedOrder at={[20, 9, 42]} /></g>
        <Box at={[104, 50, 30]} size={[14, 8, 128]} left={green} right={deep} />
        <Box at={[100, -10, 154]} size={[22, 72, 22]} r={4} right={stone} left={paper} />
        <Face plane="right" at={[122, 56, 171]}><rect width={60} height={12} rx={6} fill={dark} /><circle className="mn-art-blink" cx={9} cy={6} r={3} fill={sun} /><path d="M19 6H50" stroke={leaf} strokeWidth={2.5} strokeLinecap="round" /></Face>
      </Move>
    </>
  );
}

export function NoOrdersScene() {
  return (
    <>
      <Box at={[-50, -60, -8]} size={[260, 170, 8]} r={22} top={mint} left={leaf} />
      <Flat points={lay(rect(-50, -24, 260, 70), 0)} fill={stone} stroke={ink} strokeWidth={LINE} />
      <path className="mn-art-belt" d={track([-44, 38, 0], [204, 38, 0])} stroke={paper} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Tree at={[-20, -42, 0]} size={1.2} /><Tree at={[70, -44, 0]} size={1.5} /><Tree at={[170, -42, 0]} size={1.2} />
      <Scooter at={[36, 8, 0]} scale={1.3} />
      <path className="mn-art-wind" d={`${track([-60, 20, 80], [-26, 20, 80])}${track([-72, 20, 56], [-44, 20, 56])}${track([-56, 20, 32], [-34, 20, 32])}`} stroke={ink} strokeWidth={1} strokeLinecap="round" fill="none" />
      <Tree at={[6, 90, 0]} /><Tree at={[180, 86, 0]} size={0.9} />
    </>
  );
}

export function NoAddressScene() {
  return (
    <>
      <Box at={[-30, -10, -8]} size={[220, 130, 8]} r={20} top={mint} left={leaf} />
      <Box at={[0, 0, 0]} size={[154, 14, 178]} right={stone} left={paper} />
      <Face plane="left" at={[34, 14, 152]}>
        <path d="M-7 152V-3A4 4 0 0 1-3-7H83A4 4 0 0 1 87-3V152Z" fill={stone} {...line} />
        <rect width={80} height={152} rx={2} fill={green} {...line} />
        <g fill={deep} {...line}><rect x={10} y={12} width={26} height={52} rx={3} /><rect x={44} y={12} width={26} height={52} rx={3} /><rect x={10} y={78} width={60} height={60} rx={3} /></g>
        <circle cx={72} cy={71} r={3.5} fill={sun} {...line} />
      </Face>
      <Face plane="left" at={[131, 14, 100]}><rect width={12} height={18} rx={4} fill={dark} /><circle className="mn-art-blink" cx={6} cy={9} r={3} fill={sun} /></Face>
      <Flat points={lay(rect(26, 30, 100, 50, 4), 0)} fill={deep} stroke={ink} strokeWidth={LINE} />
      <Flat points={lay(rect(32, 36, 88, 38, 2), 0)} fill="none" stroke={leaf} strokeWidth={1} />
      <BaggedOrder at={[50, 36, 0]} />
      <Lathe at={[156, 44, 0]} rings={[[11, 0, clay], [15, 24]]} cap={dark} />
      <Leaves at={[156, 44, 26]} scale={1.25} />
    </>
  );
}
