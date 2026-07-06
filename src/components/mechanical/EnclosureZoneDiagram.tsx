import { Download } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { buildEnclosureZoneSvg, computeEnclosureZones, type EnclosureZone } from "@/lib/mechanical";

const ZONE_FILL: Record<EnclosureZone["tone"], string> = {
  board: "#f8fafc",
  usb: "#bae6fd",
  soil: "#fed7aa",
  antenna: "#fecaca",
  sensor: "#bbf7d0",
  light: "#fef08a",
  debug: "#e9d5ff",
  label: "#e2e8f0",
  mount: "#94a3b8",
  caution: "#fca5a5",
};

const LEGEND: { tone: EnclosureZone["tone"]; label: string }[] = [
  { tone: "usb", label: "USB" },
  { tone: "soil", label: "Soil cable" },
  { tone: "antenna", label: "Antenna keepout" },
  { tone: "sensor", label: "Temp/RH airflow" },
  { tone: "light", label: "Light window" },
  { tone: "debug", label: "Debug" },
  { tone: "label", label: "QR / label" },
  { tone: "mount", label: "Mount holes" },
  { tone: "caution", label: "Condensation caution" },
];

export function EnclosureZoneDiagram() {
  const project = useProjectStore((s) => s.project);
  const concept = useProjectStore((s) => s.enclosureConcept);
  const zones = computeEnclosureZones(concept);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Simplified concept — not a mechanical drawing or CAD. Board edges follow the concept's side settings.</p>
        <Button onClick={() => downloadTextFile(makeFilename(project, "enclosure_zone_diagram", "svg"), buildEnclosureZoneSvg(concept), "image/svg+xml")}><Download size={14} /> Download SVG</Button>
      </div>
      <div className="rounded-xl border border-greenhouse-100 bg-white p-3">
        <svg viewBox="0 0 100 100" className="mx-auto block h-[420px] w-full max-w-[520px]" fontFamily="sans-serif">
          <rect x="0" y="0" width="100" height="100" fill="#ffffff" />
          {zones.map((z) => {
            const stroke = z.tone === "board" ? "#334155" : z.caution ? "#dc2626" : "#64748b";
            return (
              <g key={z.id}>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} fill={ZONE_FILL[z.tone]} stroke={stroke} strokeWidth={0.4} strokeDasharray={z.tone === "antenna" || z.caution ? "1.5,1" : undefined} rx={1} />
                {z.label && <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 1} fontSize={2.1} textAnchor="middle" fill="#334155">{z.label}</text>}
              </g>
            );
          })}
          <text x={50} y={6} fontSize={3} textAnchor="middle" fill="#0f172a">{concept.name}</text>
        </svg>
      </div>
      <div className="flex flex-wrap gap-2">
        {LEGEND.map((l) => (
          <span key={l.tone} className="inline-flex items-center gap-1 text-[11px] text-slate-600">
            <span className="h-3 w-3 rounded" style={{ backgroundColor: ZONE_FILL[l.tone] }} /> {l.label}
          </span>
        ))}
      </div>
    </div>
  );
}
