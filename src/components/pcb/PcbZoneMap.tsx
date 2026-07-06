import { useMemo } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { computeZones, type PcbConstraintCategory } from "@/lib/pcb";

const ZONE_FILL: Record<PcbConstraintCategory, string> = {
  power: "#fde68a",
  rf_antenna: "#fecaca",
  sensor_placement: "#bbf7d0",
  analog: "#bfdbfe",
  debug: "#e9d5ff",
  mechanical: "#e2e8f0",
  board_outline: "#e2e8f0",
  digital: "#c7d2fe",
  connector: "#fed7aa",
  test_points: "#e9d5ff",
  environmental: "#a7f3d0",
  enclosure: "#e2e8f0",
  manufacturability: "#f1f5f9",
  compliance_future: "#f1f5f9",
};

/** Simplified conceptual board-zone diagram (NOT a real PCB). */
export function PcbZoneMap({ embedded = false }: { embedded?: boolean }) {
  const board = useProjectStore((s) => s.pcbBoard);
  const zones = useMemo(() => computeZones(board), [board]);

  // Aspect ratio from configured board dimensions (clamped).
  const ratio = Math.max(0.4, Math.min(2.5, board.widthMm / Math.max(1, board.heightMm)));
  const W = 320;
  const H = Math.round(W / ratio);

  return (
    <div className={embedded ? "" : "rounded-xl border border-greenhouse-100 bg-white p-4 shadow-card"}>
      {!embedded && <h3 className="mb-1 text-sm font-semibold text-slate-700">Conceptual zone map</h3>}
      <p className="mb-3 text-[11px] text-slate-400">
        Simplified board-zone guide — not a real PCB. {board.widthMm}×{board.heightMm} mm.
      </p>
      <svg viewBox={`0 0 100 100`} width={W} height={H} className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50" role="img" aria-label="PCB conceptual zone map">
        <rect x={1} y={1} width={98} height={98} rx={2} fill="white" stroke="#94a3b8" strokeWidth={0.6} />
        {zones.map((z) => (
          <g key={z.id}>
            <rect
              x={z.x}
              y={z.y}
              width={z.w}
              height={z.h}
              rx={1.5}
              fill={ZONE_FILL[z.category] ?? "#e2e8f0"}
              stroke={z.keepout ? "#dc2626" : "#64748b"}
              strokeWidth={z.keepout ? 0.8 : 0.4}
              strokeDasharray={z.keepout ? "2 1" : undefined}
            />
            <text x={z.x + z.w / 2} y={z.y + z.h / 2 - 0.5} textAnchor="middle" fontSize={2.6} fontWeight={600} fill="#334155">
              {z.name}
            </text>
            {z.note && (
              <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 3} textAnchor="middle" fontSize={2} fill="#64748b">
                {z.note}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
        <span className="inline-block h-2 w-3 rounded-sm border border-dashed border-red-500" /> Antenna keepout (RF)
      </div>
    </div>
  );
}
