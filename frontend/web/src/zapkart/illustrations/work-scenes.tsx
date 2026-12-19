/** Drawings for the store dashboard: empty queues, locked pages, failed loads. Use them through <Art name="…" />. */
import { circle, clay, dark, deep, green, ink, leaf, line, mint, paper, rect, stone, sun } from './iso';
import { BaggedOrder, Crate, Leaves, Pinned, Rack, Store, Tree } from './parts';
import { Ball, Box, Face, Lathe, Move, Solid, Tube } from './solids';

/** Delivery crate with a padlock: the page exists, this role cannot open it. */
export function NoAccessScene() {
  return (
    <>
      <Lathe at={[44, 40, -8]} rings={[[84, 0, leaf], [84, 8]]} cap={mint} />
      <Box at={[0, 0, 0]} size={[92, 72, 58]} r={4} top={paper} left={stone} right={paper} />
      <Box at={[-3, -3, 58]} size={[98, 78, 10]} r={4} top={mint} left={green} right={deep} />
      <Face plane="left" at={[0, 72, 58]}><path d="M8 18H84M8 38H84" fill="none" {...line} /></Face>
      <Face plane="right" at={[92, 72, 58]}><path d="M8 18H64M8 38H64" fill="none" {...line} /></Face>
      <Tube points={[[34, 80, 52], [34, 80, 68], [40, 80, 76], [52, 80, 76], [58, 80, 68], [58, 80, 52]]} r={3} fill={paper} />
      <Solid axis="y" shape={rect(26, 18, 40, 36, 6)} from={76} to={88} left={sun} right={clay} top={paper} />
      <Face plane="left" at={[46, 88, 40]}><circle r={5} fill={dark} /><path d="M0 2V13" stroke={dark} strokeWidth={4} strokeLinecap="round" /></Face>
    </>
  );
}

/** Pulled plug: the data did not arrive. */
export function LoadErrorScene() {
  return (
    <>
      <Box at={[-30, -20, -6]} size={[190, 110, 6]} r={18} top={mint} left={leaf} />
      <Box at={[-6, 0, 0]} size={[70, 56, 78]} r={6} top={paper} left={paper} right={stone} />
      <Face plane="left" at={[-6, 56, 78]}>
        <rect x={10} y={12} width={50} height={14} rx={4} fill={green} {...line} /><rect x={10} y={34} width={50} height={14} rx={4} fill={leaf} {...line} />
        <circle cx={18} cy={62} r={3} fill={clay} {...line} /><path d="M28 62H58" fill="none" {...line} />
      </Face>
      <Tube points={[[64, 34, 14], [84, 34, 4], [98, 40, 2]]} r={2} fill={dark} line={0} />
      <Solid axis="x" shape={rect(30, 2, 20, 16, 4)} from={98} to={112} left={green} right={deep} top={leaf} />
      <Tube points={[[112, 35, 10], [120, 35, 10]]} r={1.6} fill={paper} /><Tube points={[[112, 45, 10], [120, 45, 10]]} r={1.6} fill={paper} />
      <g className="mn-art-bob"><Pinned at={[128, 34, 34]}><path d="M-8 4L-14-6M0 0V-13M8 4L14-6" fill="none" {...line} strokeWidth={2} /></Pinned></g>
      <Box at={[136, 26, 0]} size={[14, 30, 34]} r={3} top={paper} left={paper} right={stone} />
      <Face plane="left" at={[136, 56, 34]}><path d="M4 12V18M10 12V18" {...line} strokeWidth={2} /></Face>
    </>
  );
}

/** Packed bag with a tick: nothing is waiting. */
export function AllDoneScene() {
  return (
    <>
      <Lathe at={[36, 34, -8]} rings={[[84, 0, leaf], [84, 8]]} cap={mint} />
      <BaggedOrder at={[6, 8, 0]} />
      <Pinned at={[74, 58, 42]}>
        <g className="mn-art-bob">
          <circle r={21} fill={paper} {...line} /><circle r={16} fill={green} {...line} />
          <path d="M-7 0L-2 6L8-6" fill="none" stroke={paper} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </Pinned>
    </>
  );
}

/** Bare rack and an empty crate. */
export function EmptyShelfScene() {
  return (
    <>
      <Box at={[-16, -14, -6]} size={[156, 124, 6]} r={18} top={mint} left={leaf} />
      <Rack at={[0, 0, 0]} full={false} />
      <Crate at={[34, 56, 0]} size={[60, 42, 24]} />
      <g className="mn-art-bob"><Leaves at={[64, 76, 46]} scale={0.6} /></g>
    </>
  );
}

/** Bar chart with nothing measured yet. */
export function NoDataScene() {
  const bars: [number, number, string, string][] = [[0, 22, leaf, mint], [30, 40, leaf, mint], [60, 30, leaf, mint], [90, 64, green, deep]];
  return (
    <>
      <Box at={[-18, -14, -6]} size={[154, 74, 6]} r={16} top={mint} left={leaf} />
      {bars.map(([x, h, left, right]) => <Box key={x} at={[x, 10, 0]} size={[20, 26, h]} r={3} top={paper} left={left} right={right} />)}
      <g className="mn-art-bob"><Ball at={[100, 23, 92]} r={9} fill={sun} /></g>
    </>
  );
}

/** Two name badges on a desk: nobody in the team yet. */
export function NoTeamScene() {
  const badge = (x: number, y: number, fill: string) => (
    <Move by={[x, y, 0]}>
      <Tube points={[[25, 2, 84], [25, 2, 70]]} r={2.5} fill={fill} />
      <Solid axis="y" shape={rect(0, 0, 50, 72, 6)} from={0} to={5} left={paper} right={stone} top={paper} />
      <Face plane="left" at={[0, 5, 72]}>
        <rect width={50} height={16} fill={fill} {...line} /><circle cx={25} cy={33} r={8} fill={mint} {...line} />
        <path d="M12 54C12 45 38 45 38 54Z" fill={mint} {...line} /><path d="M15 62H35" {...line} strokeWidth={2} />
      </Face>
    </Move>
  );
  return (
    <>
      <Lathe at={[52, 34, -8]} rings={[[84, 0, leaf], [84, 8]]} cap={mint} />
      {badge(6, 4, sun)}
      {badge(50, 44, green)}
    </>
  );
}

/** The new store, ready for its first order. */
export function StoreReadyScene() {
  return (
    <>
      <Store at={[0, 0, 0]} />
      <Tree at={[136, 40, 0]} size={1.2} />
      <Tube points={[[-14, 92, 0], [-14, 92, 54]]} r={1.4} fill={ink} line={0} />
      <Face plane="left" at={[-14, 92, 54]}><path className="mn-art-bob" d="M0 0H30L22 9L30 18H0Z" fill={clay} {...line} /></Face>
      <Solid shape={circle(-14, 92, 6)} from={-1} to={1} top={stone} left={stone} right={stone} />
    </>
  );
}
