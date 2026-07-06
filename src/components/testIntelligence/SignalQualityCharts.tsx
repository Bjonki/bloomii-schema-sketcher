import { Card } from "@/components/ui";
import type { ChartSeries } from "@/lib/testIntelligence";

const W = 520;
const H = 120;
const PAD = 8;

const SIGNAL_COLOR: Record<string, string> = {
  temperature: "#dc2626",
  humidity: "#2563eb",
  soil_raw: "#92400e",
  light: "#d97706",
  rssi: "#059669",
  battery: "#7c3aed",
};

function SeriesChart({ series }: { series: ChartSeries }) {
  const values = series.points.map((p) => p.value);
  const present = values.filter((v): v is number => v != null);
  if (present.length === 0) return null;
  const min = Math.min(...present);
  const max = Math.max(...present);
  const span = max - min || 1;
  const n = series.points.length || 1;
  const x = (i: number) => PAD + (i / Math.max(1, n - 1)) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - 2 * PAD);

  // Build a path, breaking the line on missing values (gaps).
  let d = "";
  let penDown = false;
  series.points.forEach((p, i) => {
    if (p.value == null) {
      penDown = false;
      return;
    }
    const cmd = penDown ? "L" : "M";
    d += `${cmd}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
    penDown = true;
  });

  const color = SIGNAL_COLOR[series.signalName] ?? "#475569";

  return (
    <Card className="p-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">{series.signalName}{series.unit ? ` (${series.unit})` : ""}</span>
        <span className="text-[11px] text-slate-400">min {min} · max {max}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${series.signalName} over time`}>
        <rect x={0} y={0} width={W} height={H} fill="#f8fafc" rx={6} />
        <path d={d.trim()} fill="none" stroke={color} strokeWidth={1.5} />
        {series.markers.map((m, i) => (
          <line key={i} x1={x(m.index)} y1={PAD} x2={x(m.index)} y2={H - PAD} stroke="#ef4444" strokeWidth={1} strokeDasharray="3 2" />
        ))}
      </svg>
    </Card>
  );
}

/** Simple dependency-free SVG line charts for the analyzed signals. */
export function SignalQualityCharts({ charts }: { charts: ChartSeries[] }) {
  if (charts.length === 0) {
    return <p className="text-sm text-slate-500">No chartable signals in this dataset.</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {charts.map((c) => (
        <SeriesChart key={c.signalName} series={c} />
      ))}
    </div>
  );
}
