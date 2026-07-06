import { X, Plus, CheckCheck } from "lucide-react";
import { Badge, Button, Select, SeverityDot, type Tone } from "@/components/ui";
import {
  CATEGORY_LABEL,
  COVERAGE_LABEL,
  PRIORITY_LABEL,
  RELATIONSHIP_LABEL,
  REQUIREMENT_STATUSES,
  STATUS_LABEL,
  TARGET_TYPE_LABEL,
  type HardwareRequirement,
  type RequirementCoverage,
  type ResolvedTargets,
  type TraceTargetType,
  type TraceabilityGap,
  type TraceabilityLink,
} from "@/lib/traceability";

const PRIORITY_TONE: Record<string, Tone> = { must: "red", should: "amber", could: "blue", future: "slate" };

const TARGET_ORDER: TraceTargetType[] = [
  "block",
  "component",
  "net",
  "pin",
  "firmware_module",
  "telemetry_field",
  "pcb_constraint",
  "test_case",
  "qa_check",
  "risk",
  "fmea_item",
  "decision",
];

export function RequirementDetailDrawer({
  req,
  coverage,
  gaps,
  targets,
  suggestions,
  describe,
  onAcceptLink,
  onAcceptAll,
  onUpdateStatus,
  onClose,
}: {
  req: HardwareRequirement;
  coverage: RequirementCoverage;
  gaps: TraceabilityGap[];
  targets: ResolvedTargets;
  suggestions: TraceabilityLink[];
  describe: (type: TraceTargetType, id: string) => string;
  onAcceptLink: (link: TraceabilityLink) => void;
  onAcceptAll: (links: TraceabilityLink[]) => void;
  onUpdateStatus: (status: HardwareRequirement["status"]) => void;
  onClose: () => void;
}) {
  const nextAction =
    gaps.find((g) => g.severity === "critical")?.recommendation ??
    gaps.find((g) => g.severity === "error")?.recommendation ??
    gaps[0]?.recommendation ??
    "Coverage looks complete — keep the links current as the design evolves.";

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-slate-400">{req.requirementCode}</div>
            <h2 className="text-base font-bold text-greenhouse-800">{req.title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge tone={PRIORITY_TONE[req.priority]}>{PRIORITY_LABEL[req.priority]}</Badge>
              <Badge tone="slate">{CATEGORY_LABEL[req.category]}</Badge>
              <Badge tone={coverage.overallCoverageScore >= 75 ? "green" : coverage.overallCoverageScore >= 45 ? "amber" : "red"}>Coverage {coverage.overallCoverageScore}</Badge>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4 text-sm">
          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Description</h3>
            <p className="text-slate-700">{req.description}</p>
            <p className="mt-2 text-slate-600"><span className="font-medium text-slate-500">Rationale:</span> {req.rationale}</p>
            <p className="mt-1 text-xs text-slate-400">Source: {req.source}</p>
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Status</h3>
            <Select
              value={req.status}
              onChange={(v) => onUpdateStatus(v as HardwareRequirement["status"])}
              options={REQUIREMENT_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
              className="max-w-xs"
            />
          </section>

          {req.acceptanceCriteria.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Acceptance criteria</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
                {req.acceptanceCriteria.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Coverage explanation</h3>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <Badge tone="slate">Impl: {COVERAGE_LABEL[coverage.implementationCoverage]}</Badge>
              <Badge tone="slate">Tests: {COVERAGE_LABEL[coverage.testCoverage]}</Badge>
              {!coverage.isExclusion && <Badge tone="slate">Risk: {COVERAGE_LABEL[coverage.riskCoverage]}</Badge>}
              {!coverage.isExclusion && <Badge tone="slate">Artifacts: {COVERAGE_LABEL[coverage.artifactCoverage]}</Badge>}
            </div>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {coverage.explanation.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Linked artifacts</h3>
            <div className="space-y-2">
              {TARGET_ORDER.map((type) => {
                const ids = targets[type];
                if (!ids || ids.length === 0) return null;
                return (
                  <div key={type}>
                    <div className="text-[11px] font-medium text-slate-500">{TARGET_TYPE_LABEL[type]}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {ids.map((id) => (
                        <span key={id} className="rounded-md border border-greenhouse-100 bg-greenhouse-50 px-1.5 py-0.5 text-[11px] text-greenhouse-800">
                          {describe(type, id)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suggested missing links</h3>
              {suggestions.length > 0 && (
                <Button variant="primary" onClick={() => onAcceptAll(suggestions)}>
                  <CheckCheck size={13} /> Accept all
                </Button>
              )}
            </div>
            {suggestions.length === 0 ? (
              <p className="text-xs text-slate-400">No additional links suggested.</p>
            ) : (
              <ul className="space-y-1">
                {suggestions.map((link) => (
                  <li key={link.id} className="flex items-center justify-between gap-2 rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-1.5">
                    <span className="min-w-0 text-xs text-slate-700">
                      <span className="text-slate-400">{RELATIONSHIP_LABEL[link.relationship]}</span>{" "}
                      <span className="font-medium">{describe(link.targetType, link.targetId)}</span>{" "}
                      <span className="text-slate-400">({TARGET_TYPE_LABEL[link.targetType]})</span>
                    </span>
                    <Button onClick={() => onAcceptLink(link)}>
                      <Plus size={13} /> Add
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {gaps.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Gaps</h3>
              <ul className="space-y-1">
                {gaps.map((g) => (
                  <li key={g.id} className="flex items-start gap-2 rounded-lg border border-greenhouse-100 px-2.5 py-1.5">
                    <span className="mt-1"><SeverityDot severity={g.severity} /></span>
                    <div>
                      <div className="text-xs font-medium text-slate-700">{g.title}</div>
                      <div className="text-xs text-slate-500">{g.description}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {req.openQuestions.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Open questions</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
                {req.openQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2.5">
            <h3 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-greenhouse-700">Recommended next action</h3>
            <p className="text-sm text-greenhouse-800">{nextAction}</p>
          </section>
        </div>
      </aside>
    </div>
  );
}
