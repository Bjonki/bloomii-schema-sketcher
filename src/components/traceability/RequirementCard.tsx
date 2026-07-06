import { Badge, Card, type Tone } from "@/components/ui";
import {
  CATEGORY_LABEL,
  COVERAGE_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  type HardwareRequirement,
  type RequirementCoverage,
} from "@/lib/traceability";

const PRIORITY_TONE: Record<string, Tone> = { must: "red", should: "amber", could: "blue", future: "slate" };

function scoreTone(score: number): Tone {
  if (score >= 85) return "green";
  if (score >= 60) return "blue";
  if (score >= 40) return "amber";
  return "red";
}

function CoverageBar({ label, level }: { label: string; level: string }) {
  const pct = level === "verified" || level === "passed" ? 100 : level === "good" ? 85 : level === "partial" ? 50 : 0;
  const color = pct >= 85 ? "bg-greenhouse-500" : pct >= 50 ? "bg-amber-400" : "bg-red-400";
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] text-slate-500">
        <span>{label}</span>
        <span>{COVERAGE_LABEL[level] ?? level}</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function RequirementCard({
  req,
  coverage,
  gapCount,
  onOpen,
}: {
  req: HardwareRequirement;
  coverage: RequirementCoverage;
  gapCount: number;
  onOpen: () => void;
}) {
  return (
    <Card className="p-3">
      <button onClick={onOpen} className="w-full text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-slate-400">{req.requirementCode}</div>
            <div className="truncate text-sm font-semibold text-slate-800" title={req.title}>{req.title}</div>
          </div>
          <Badge tone={scoreTone(coverage.overallCoverageScore)}>{coverage.overallCoverageScore}</Badge>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={PRIORITY_TONE[req.priority]}>{PRIORITY_LABEL[req.priority]}</Badge>
          <Badge tone="slate">{CATEGORY_LABEL[req.category]}</Badge>
          <span className="text-[11px] text-slate-400">{STATUS_LABEL[req.status]}</span>
          {gapCount > 0 && <Badge tone="amber">{gapCount} gap{gapCount === 1 ? "" : "s"}</Badge>}
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <CoverageBar label="Implementation" level={coverage.implementationCoverage} />
          <CoverageBar label="Tests" level={coverage.testCoverage} />
          {!coverage.isExclusion && <CoverageBar label="Risk" level={coverage.riskCoverage} />}
          {!coverage.isExclusion && <CoverageBar label="Artifacts" level={coverage.artifactCoverage} />}
          {coverage.isExclusion && (
            <div className="col-span-2 text-[11px] font-medium">
              {coverage.exclusionVerified ? <span className="text-greenhouse-700">Exclusion verified</span> : <span className="text-red-600">Exclusion NOT verified</span>}
            </div>
          )}
        </div>
      </button>
    </Card>
  );
}
