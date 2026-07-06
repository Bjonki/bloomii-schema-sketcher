import { useState } from "react";
import { GitPullRequestArrow, AlertTriangle, ListChecks } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card } from "@/components/ui";
import type { HardwareChange } from "@/lib/revisions";
import {
  RECOMMENDATION_LABEL,
  RECOMMENDATION_TONE,
  SCENARIO_TYPE_LABEL,
  SEVERITY_TONE,
  TARGET_STAGE_LABEL,
  type ImpactResult,
  type ImpactScenario,
} from "@/lib/impact";
import { AffectedArtifactTable } from "./AffectedArtifactTable";
import { StaleArtifactPanel } from "./StaleArtifactPanel";

export function ImpactResultView({ scenario, result }: { scenario: ImpactScenario; result: ImpactResult }) {
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const setSection = useProjectStore((s) => s.setSection);
  const [confirming, setConfirming] = useState(false);
  const [created, setCreated] = useState(false);

  const createChange = () => {
    const c = result.recommendedRevisionChange;
    const patch: Partial<HardwareChange> = {
      title: c.title,
      description: c.description,
      changeType: c.changeType as HardwareChange["changeType"],
      reason: c.reason as HardwareChange["reason"],
      affectedIds: c.affectedIds,
      requirementsAffected: c.requirementsAffected,
      testsAffected: c.testsAffected,
      verificationMethod: c.verificationMethod,
    };
    addChangeRequest(currentRevisionId, patch);
    setCreated(true);
    setConfirming(false);
  };

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-4 ${result.recommendation === "do_not_proceed" ? "border-red-200 bg-red-50" : result.recommendation === "needs_expert_review" ? "border-orange-200 bg-orange-50" : result.recommendation === "proceed_with_updates" ? "border-amber-200 bg-amber-50" : "border-greenhouse-200 bg-greenhouse-50"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-slate-500">{SCENARIO_TYPE_LABEL[scenario.scenarioType]} · {TARGET_STAGE_LABEL[scenario.targetStage]}</div>
            <h3 className="text-base font-bold text-slate-800">{scenario.title}</h3>
            <p className="mt-0.5 max-w-2xl text-xs text-slate-600">{scenario.proposedChangeSummary || scenario.description}</p>
          </div>
          <div className="text-right">
            <Badge tone={RECOMMENDATION_TONE[result.recommendation]}>{RECOMMENDATION_LABEL[result.recommendation]}</Badge>
            <div className="mt-1"><Badge tone={SEVERITY_TONE[result.severity]}>severity: {result.severity}</Badge></div>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-600">{result.rationale}</p>
      </div>

      {result.ruleViolations.length > 0 && (
        <Card className="p-3">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><AlertTriangle size={15} className="text-orange-600" /> Rule violations involved ({result.ruleViolations.length})</h4>
          <ul className="space-y-1">
            {result.ruleViolations.map((v) => (
              <li key={v.ruleCode} className="flex items-center gap-1.5 text-xs"><Badge tone={v.severity === "critical" ? "red" : v.severity === "error" ? "orange" : "amber"}>{v.severity}</Badge><span className="font-mono text-[10px] text-slate-400">{v.ruleCode}</span><span className="text-slate-700">{v.message}</span></li>
            ))}
          </ul>
        </Card>
      )}

      <div>
        <h4 className="mb-1.5 text-sm font-semibold text-slate-700">Affected artifacts ({result.affectedArtifacts.length})</h4>
        <AffectedArtifactTable artifacts={result.affectedArtifacts} onOpenGraph={() => setSection("graph")} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-3">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><ListChecks size={15} className="text-greenhouse-600" /> Required updates</h4>
          <ul className="space-y-1">
            {result.requiredActions.map((ra) => (
              <li key={ra.id} className="flex items-start gap-1.5 text-xs"><Badge tone={SEVERITY_TONE[ra.severity]}>{ra.severity}</Badge><span><span className="font-medium text-slate-700">{ra.title}</span> — <span className="text-slate-500">{ra.detail}</span></span></li>
            ))}
          </ul>
        </Card>
        <Card className="p-3">
          <h4 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><GitPullRequestArrow size={15} className="text-greenhouse-600" /> Suggested revision change</h4>
          <div className="text-xs text-slate-600">
            <div className="font-medium text-slate-800">{result.recommendedRevisionChange.title}</div>
            <div className="text-[11px] text-slate-500">Type: {result.recommendedRevisionChange.changeType} · Reason: {result.recommendedRevisionChange.reason}</div>
            <div className="mt-1 text-[11px] text-slate-500">Verification: {result.recommendedRevisionChange.verificationMethod}</div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            {created ? (
              <span className="text-xs text-greenhouse-700">Change request created — open the Revision Manager to complete it.</span>
            ) : confirming ? (
              <>
                <Button variant="primary" onClick={createChange}>Confirm create</Button>
                <Button onClick={() => setConfirming(false)}>Cancel</Button>
              </>
            ) : (
              <Button onClick={() => setConfirming(true)} disabled={result.recommendation === "do_not_proceed"}><GitPullRequestArrow size={13} /> Create revision change</Button>
            )}
          </div>
          {result.recommendation === "do_not_proceed" && !created && <p className="mt-1 text-[10px] text-red-500">Blocked: recommendation is "do not proceed" — reconcile scope/rules first.</p>}
        </Card>
      </div>

      {result.staleArtifacts.length > 0 && (
        <div>
          <h4 className="mb-1.5 text-sm font-semibold text-slate-700">Exports to regenerate</h4>
          <StaleArtifactPanel stale={result.staleArtifacts} />
        </div>
      )}
    </div>
  );
}
