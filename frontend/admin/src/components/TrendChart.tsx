import { useRef, useState, type PointerEvent } from 'react';
import { ChartLine, Table2 } from 'lucide-react';
import { LineChart, SegmentedControl, Table } from '@/zapkart';

export interface TrendChartProps {
  label: string;
  points: { label: string; value: number; before?: number }[];
  format: (n: number) => string;
  valueName: string;
  beforeName?: string;
  height?: number;
}

/** Line over time with a read-out under the pointer, a quiet earlier period, and the same numbers as a table. */
export function TrendChart({ label, points, format, valueName, beforeName = 'Period before', height = 200 }: TrendChartProps) {
  const [view, setView] = useState('chart');
  const [at, setAt] = useState<{ i: number; x: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const compare = points.some((p) => p.before !== undefined);
  const move = (e: PointerEvent) => {
    const plot = box.current?.querySelector('.mn-line-chart')?.getBoundingClientRect();
    const outer = box.current?.getBoundingClientRect();
    if (!plot || !outer) return;
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - plot.left) / plot.width) * (points.length - 1))));
    setAt({ i, x: plot.left - outer.left + (i / Math.max(1, points.length - 1)) * plot.width });
  };
  const every = Math.max(1, Math.ceil(points.length / 6));
  const p = at && points[at.i];
  return (
    <div className="adm-trend">
      <SegmentedControl className="adm-trend-view" iconOnly aria-label="Show as" value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart', icon: ChartLine }, { value: 'table', label: 'Table', icon: Table2 }]} />
      {view === 'chart' ? (
        <div ref={box} className="adm-trend-plot" onPointerMove={move} onPointerLeave={() => setAt(null)}>
          <LineChart
            aria-label={label} height={height} min={0} area={false} formatY={format} legend={compare}
            series={[...(compare ? [{ name: beforeName, data: points.map((x) => x.before ?? 0), color: 'muted' as const }] : []), { name: valueName, data: points.map((x) => x.value), color: 'primary' as const }]}
            labels={points.filter((_, i) => i % every === 0).map((x) => x.label)}
          />
          {at && p && (
            <>
              <span className="adm-trend-line" style={{ left: at.x, height }} />
              <span className="adm-trend-tip" style={{ left: at.x }} data-side={at.i > points.length / 2 ? 'left' : 'right'}><span>{p.label}</span><strong>{format(p.value)}</strong>{p.before !== undefined && <span>Before: {format(p.before)}</span>}</span>
            </>
          )}
        </div>
      ) : (
        <Table caption={label} density="compact" wrap="flush" maxHeight={height + 48} rowKey="label" rows={points}
          columns={[{ key: 'label', header: 'Date' }, { key: 'value', header: valueName, numeric: true, render: (r) => format(r.value) }, ...(compare ? [{ key: 'before', header: beforeName, numeric: true, render: (r: TrendChartProps['points'][number]) => format(r.before ?? 0) }] : [])]} />
      )}
    </div>
  );
}
