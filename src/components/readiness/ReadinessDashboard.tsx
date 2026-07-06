import { useMemo, useState } from "react";
import { Package, Sparkles, ShieldAlert, Compass } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  buildExecutionManifest,
  computeCockpitReadiness,
  generateExecutionPackBundle,
  type CockpitDeps,
} from "@/lib/readiness/readinessEngine";
import { STATUS_LABEL, type ReadinessStatus } from "@/lib/readiness/readinessTypes";
import { REVISION_STATUS_LABEL, currentRevision } from "@/lib/revisions";
import { summarizeFeedback } from "@/lib/expertReview";
import { computeFmeaReadiness } from "@/lib/fmea";
import { computeElectricalReadiness, DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE } from "@/lib/electrical";
import { computeMechanicalReadiness } from "@/lib/mechanical";
import { computeSensorQualityReadiness } from "@/lib/sensorQuality";
import { computeBringupReadiness } from "@/lib/bringup";
import { computeComplianceReadiness, deriveComplianceSignals } from "@/lib/compliance";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, Card, PanelHeader } from "@/components/ui";
import { ReadinessCard } from "./ReadinessCard";
import { NextActionList } from "./NextActionList";
import { BlockingIssueList } from "./BlockingIssueList";

const HERO_BG: Record<ReadinessStatus, string> = {
  not_started: "from-slate-600 to-slate-700",
  weak: "from-orange-600 to-orange-700",
  developing: "from-amber-500 to-amber-600",
  review_ready: "from-greenhouse-600 to-greenhouse-700",
  blocked: "from-red-600 to-red-700",
};

export function ReadinessDashboard() {
  const project = useProjectStore((s) => s.project);
  const edaMappings = useProjectStore((s) => s.edaMappings);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const pcbBoard = useProjectStore((s) => s.pcbBoard);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pilotPack = useProjectStore((s) => s.pilotPack);
  const requestCopilotIntent = useProjectStore((s) => s.requestCopilotIntent);
  const revisions = useProjectStore((s) => s.revisions);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const currentRev = currentRevision(revisions, currentRevisionId);
  const expertFeedbackItems = useProjectStore((s) => s.expertFeedbackItems);
  const expertActions = useProjectStore((s) => s.expertActions);
  const feedbackSummary = summarizeFeedback(expertFeedbackItems, expertActions);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const fmeaReadiness = computeFmeaReadiness(fmeaItems);
  const electricalAssumptions = useProjectStore((s) => s.electricalAssumptions);
  const powerConsumers = useProjectStore((s) => s.powerConsumers);
  const regulatorInput = useProjectStore((s) => s.regulatorInput);
  const batteryInput = useProjectStore((s) => s.batteryInput);
  const i2cInput = useProjectStore((s) => s.i2cInput);
  const adcInput = useProjectStore((s) => s.adcInput);
  const ledInput = useProjectStore((s) => s.ledInput);
  const electricalReadiness = computeElectricalReadiness({ assumptions: electricalAssumptions, consumers: powerConsumers, railName: DEFAULT_RAIL_NAME, voltage: DEFAULT_RAIL_VOLTAGE, regulatorInput, batteryInput, i2cInput, adcInput, ledInput });
  const enclosureConcept = useProjectStore((s) => s.enclosureConcept);
  const mechanicalConstraints = useProjectStore((s) => s.mechanicalConstraints);
  const mechanicalReadiness = computeMechanicalReadiness(enclosureConcept, mechanicalConstraints, project);
  const calibrationProcedures = useProjectStore((s) => s.calibrationProcedures);
  const dataQualityRules = useProjectStore((s) => s.dataQualityRules);
  const plausibilityRanges = useProjectStore((s) => s.plausibilityRanges);
  const sensorTrustStates = useProjectStore((s) => s.sensorTrustStates);
  const sensorQualityReadiness = computeSensorQualityReadiness({ project, telemetryContract, procedures: calibrationProcedures, rules: dataQualityRules, plausibilityRanges, trustStates: sensorTrustStates });
  const prototypeDevices = useProjectStore((s) => s.prototypeDevices);
  const bringupRuns = useProjectStore((s) => s.bringupRuns);
  const bringupIssues = useProjectStore((s) => s.bringupIssues);
  const bringupReadiness = computeBringupReadiness(prototypeDevices, bringupRuns, bringupIssues);
  const complianceAreas = useProjectStore((s) => s.complianceAreas);
  const complianceChecklist = useProjectStore((s) => s.complianceChecklist);
  const complianceRisks = useProjectStore((s) => s.complianceRisks);
  const complianceReadiness = computeComplianceReadiness({
    areas: complianceAreas,
    checklist: complianceChecklist,
    risks: complianceRisks,
    signals: deriveComplianceSignals({
      blocks: project.blocks.map((b) => ({ id: b.id, name: b.name, category: b.category, status: b.status })),
      ipTarget: enclosureConcept.ipTarget,
      materialAssumption: enclosureConcept.materialAssumption,
      powerAdapterSupplied: false,
      pilotOrCommercialIntent: true,
    }),
  });

  const [status, setStatus] = useState("");

  const deps: CockpitDeps = useMemo(
    () => ({ project, edaMappings, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig, telemetryContract, testPlan, pilotPack }),
    [project, edaMappings, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig, telemetryContract, testPlan, pilotPack],
  );
  const readiness = useMemo(() => computeCockpitReadiness(deps), [deps]);
  const cats = readiness.categories.filter((c) => c.category !== "overall_review_readiness");

  const exportFullPack = () => {
    const bundle = generateExecutionPackBundle(deps);
    const manifest = buildExecutionManifest(deps);
    downloadTextFile(makeFilename(project, "bloomii_execution_pack", "txt"), bundle, "text/plain");
    downloadTextFile(makeFilename(project, "execution_pack_manifest", "json"), JSON.stringify(manifest, null, 2), "application/json");
    setStatus(`Exported the full execution pack (${manifest.includedArtifacts.length} artifacts) + manifest.`);
  };

  return (
    <div>
      <PanelHeader
        title="Execution Cockpit"
        description="From hardware concept to expert-review-ready package, then prototype, then pilot prep. One guided workflow."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => requestCopilotIntent("sprint_tasks")}><Sparkles size={14} /> Ask Copilot what to do next</Button>
            <Button onClick={exportFullPack} variant="primary"><Package size={14} /> Export full execution pack</Button>
          </div>
        }
      />

      {/* Hero status card */}
      <div className={`mb-4 rounded-2xl bg-gradient-to-br ${HERO_BG[readiness.overall.status]} p-5 text-white shadow-card`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-white/70">Current hardware revision</div>
            <h2 className="mt-0.5 text-xl font-bold">
              Bloomii {project.revision} {readiness.overall.headline}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-white/90">{readiness.overall.label}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{readiness.overall.score}%</div>
            <div className="text-[11px] text-white/70">review-cluster readiness</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white/15 px-2.5 py-1">Expert review: <strong>{STATUS_LABEL[readiness.overall.status]}</strong></span>
          <span className="rounded-full bg-white/15 px-2.5 py-1">Prototype: <strong>{STATUS_LABEL[readiness.overall.prototypeStatus]}</strong></span>
          <span className="rounded-full bg-white/15 px-2.5 py-1">Pilot prep: <strong>{STATUS_LABEL[readiness.overall.pilotStatus]}</strong></span>
          <span className="rounded-full bg-white/15 px-2.5 py-1">Not ready for PCB manufacture</span>
          {currentRev && (
            <span className="rounded-full bg-white/15 px-2.5 py-1">Revision {currentRev.revisionCode}: <strong>{REVISION_STATUS_LABEL[currentRev.status]}</strong></span>
          )}
          {feedbackSummary.unresolvedMajorOrCritical > 0 && (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Unresolved expert feedback: <strong>{feedbackSummary.unresolvedCritical} critical / {feedbackSummary.unresolvedMajorOrCritical} major+</strong></span>
          )}
          {fmeaReadiness.criticalOpen > 0 && (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">FMEA: <strong>{fmeaReadiness.criticalOpen} critical failure mode(s) open</strong></span>
          )}
          {electricalReadiness.critical > 0 && (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Electrical: <strong>{electricalReadiness.critical} critical issue(s)</strong></span>
          )}
          {mechanicalReadiness.critical > 0 && (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Enclosure: <strong>{mechanicalReadiness.critical} critical gap(s)</strong></span>
          )}
          {sensorQualityReadiness.criticalOrError > 0 && (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Sensor quality: <strong>{sensorQualityReadiness.criticalOrError} gap(s)</strong></span>
          )}
          {bringupReadiness.criticalIssues > 0 ? (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Bring-up: <strong>{bringupReadiness.criticalIssues} critical issue(s)</strong></span>
          ) : bringupReadiness.activeDevices > 0 && (
            <span className="rounded-full bg-white/15 px-2.5 py-1">Bring-up: <strong>{bringupReadiness.greenhouseReady}/{bringupReadiness.activeDevices} greenhouse-ready</strong></span>
          )}
          {complianceReadiness.criticalWarnings > 0 ? (
            <span className="rounded-full bg-red-500/40 px-2.5 py-1">Compliance: <strong>{complianceReadiness.criticalWarnings} warning(s)</strong></span>
          ) : (
            <span className="rounded-full bg-white/15 px-2.5 py-1">Compliance pre-check: <strong>{complianceReadiness.addressedAreas}/{complianceReadiness.relevantAreas} areas addressed</strong></span>
          )}
        </div>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      {/* Readiness cards */}
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {cats.map((c) => <ReadinessCard key={c.category} category={c} />)}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <NextActionList actions={readiness.nextActions} />
        <BlockingIssueList blocking={readiness.blockingIssues} consistency={readiness.consistency} />

        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><ShieldAlert size={15} className="text-orange-600" /> Top risks</h3>
          {readiness.topRisks.length === 0 ? (
            <p className="text-xs text-slate-400">No risks recorded.</p>
          ) : (
            <ul className="space-y-1">
              {readiness.topRisks.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>{r.title}</span>
                  <Badge tone={r.severity === "critical" || r.severity === "high" ? "red" : r.severity === "medium" ? "amber" : "slate"}>{r.severity}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Compass size={15} className="text-greenhouse-600" /> Blocking decisions</h3>
          {readiness.blockingDecisions.length === 0 ? (
            <p className="text-xs text-slate-400">No open/awaiting decisions.</p>
          ) : (
            <ul className="space-y-1">
              {readiness.blockingDecisions.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>{d.title}</span>
                  <Badge tone={d.status === "open" ? "orange" : "amber"}>{d.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
