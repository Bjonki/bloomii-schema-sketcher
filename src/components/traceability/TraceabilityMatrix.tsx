import { Badge, Th, type Tone } from "@/components/ui";
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  type HardwareRequirement,
  type RequirementCoverage,
  type ResolvedTargets,
} from "@/lib/traceability";

function scoreTone(score: number): Tone {
  if (score >= 85) return "green";
  if (score >= 60) return "blue";
  if (score >= 40) return "amber";
  return "red";
}

const PRIORITY_TONE: Record<string, Tone> = { must: "red", should: "amber", could: "blue", future: "slate" };

function Count({ n }: { n: number }) {
  return <span className={n ? "font-semibold text-slate-700" : "text-slate-300"}>{n}</span>;
}

export function TraceabilityMatrix({
  requirements,
  coverageFor,
  targetsFor,
  gapCountFor,
  onSelect,
  selectedId,
}: {
  requirements: HardwareRequirement[];
  coverageFor: (id: string) => RequirementCoverage;
  targetsFor: (id: string) => ResolvedTargets;
  gapCountFor: (id: string) => number;
  onSelect: (id: string) => void;
  selectedId: string | null;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
      <table className="w-full min-w-[1100px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-greenhouse-100">
            <Th>Code</Th>
            <Th>Title</Th>
            <Th>Pri</Th>
            <Th>Status</Th>
            <Th>Blocks</Th>
            <Th>Comp</Th>
            <Th>Nets</Th>
            <Th>FW</Th>
            <Th>Tlm</Th>
            <Th>PCB</Th>
            <Th>Tests</Th>
            <Th>QA</Th>
            <Th>Risk</Th>
            <Th>Cov</Th>
            <Th>Gaps</Th>
          </tr>
        </thead>
        <tbody>
          {requirements.map((req) => {
            const cov = coverageFor(req.id);
            const t = targetsFor(req.id);
            const gaps = gapCountFor(req.id);
            return (
              <tr
                key={req.id}
                onClick={() => onSelect(req.id)}
                className={`cursor-pointer border-b border-greenhouse-50 transition-colors hover:bg-greenhouse-50 ${selectedId === req.id ? "bg-greenhouse-50" : ""}`}
              >
                <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{req.requirementCode}</td>
                <td className="max-w-[240px] truncate py-2 pr-3 text-slate-700" title={req.title}>{req.title}</td>
                <td className="py-2 pr-3"><Badge tone={PRIORITY_TONE[req.priority]}>{PRIORITY_LABEL[req.priority]}</Badge></td>
                <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{STATUS_LABEL[req.status]}</td>
                <td className="py-2 pr-3 text-center"><Count n={t.block.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.component.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.net.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.firmware_module.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.telemetry_field.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.pcb_constraint.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.test_case.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.qa_check.length} /></td>
                <td className="py-2 pr-3 text-center"><Count n={t.risk.length + t.fmea_item.length} /></td>
                <td className="py-2 pr-3"><Badge tone={scoreTone(cov.overallCoverageScore)}>{cov.overallCoverageScore}</Badge></td>
                <td className="py-2 pr-3 text-center">{gaps ? <Badge tone="amber">{gaps}</Badge> : <span className="text-slate-300">0</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
