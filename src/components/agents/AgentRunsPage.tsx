import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Download, History, CircleCheck, Loader2 } from "lucide-react";
import { PanelHeader, Card, SectionCard, Badge, Button } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import { genId } from "@/data/ids";
import {
  AgentClient,
  AGENT_LABELS,
  type AgentRun,
  type AgentType,
  type GroundingScope,
  type ProposedAction,
} from "@/lib/agents";
import { CloudClient } from "@/lib/cloud";
import type { PcbConstraint } from "@/lib/pcb";
import { AgentRunPanel } from "./AgentRunPanel";
import { AgentResultView } from "./AgentResultView";

/**
 * Azure AI Hardware Agent Orchestrator — run grounded cloud agents, review their
 * proposed actions, and (on approval) convert them into local project records.
 * Local-first: disabled until the cloud backbone is enabled.
 */
export function AgentRunsPage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const testPlan = useProjectStore((s) => s.testPlan);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const expertFeedbackItems = useProjectStore((s) => s.expertFeedbackItems);
  const pilotPack = useProjectStore((s) => s.pilotPack);
  const revisions = useProjectStore((s) => s.revisions);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);

  // Store mutators used to apply APPROVED actions.
  const addRisk = useProjectStore((s) => s.addRisk);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addPcbConstraintItem = useProjectStore((s) => s.addPcbConstraintItem);
  const importExpertFeedback = useProjectStore((s) => s.importExpertFeedback);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const patchProject = useProjectStore((s) => s.patchProject);

  const client = useMemo(() => new AgentClient({ config: cloudConfig }), [cloudConfig]);
  const cloudClient = useMemo(() => new CloudClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [run, setRun] = useState<AgentRun | null>(null);
  const [history, setHistory] = useState<AgentRun[]>([]);
  const [cloudProjectId, setCloudProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  // The backend keys projects, per-project search indexes, run history and audit
  // to a CLOUD project id (cp_…) created from the local project on first sync —
  // NOT the local project id. Ensure the project is synced (idempotent) and use
  // the returned cloud id for every agent call, otherwise the API returns 404.
  const ensureCloudProject = useCallback(async (): Promise<string | null> => {
    if (cloudProjectId) return cloudProjectId;
    const res = await cloudClient.syncProject({
      localProjectId: project.id,
      name: project.projectName,
      revision: project.revision,
      ownerId: cloudConfig.ownerId,
      schemaVersion: project.schemaVersion,
      localUpdatedAt: project.updatedAt,
      metadata: { lifecycleStage: project.lifecycleStage },
    });
    if (!res.ok) {
      setError(`Cloud sync failed: ${res.error.message}`);
      return null;
    }
    setCloudProjectId(res.value.id);
    return res.value.id;
  }, [cloudProjectId, cloudClient, project, cloudConfig.ownerId]);

  // Drop the cached cloud id when the active local project changes.
  useEffect(() => {
    setCloudProjectId(null);
  }, [project.id]);

  const refreshHistory = useCallback(async () => {
    if (!enabled) return;
    const cid = await ensureCloudProject();
    if (!cid) return;
    const res = await client.listRuns(cid);
    if (res.ok) setHistory(res.value);
  }, [client, enabled, ensureCloudProject]);

  useEffect(() => {
    if (enabled) void refreshHistory();
  }, [enabled, refreshHistory]);

  // Assemble the read-only project context snapshot for grounding.
  const buildContext = useCallback(
    (pastedFeedback?: string): Record<string, unknown> => {
      const currentRevision = revisions.find((r) => r.id === currentRevisionId);
      const topFmea = [...fmeaItems].sort((a, b) => b.rpn - a.rpn).slice(0, 8).map((f) => ({
        code: f.fmeaCode,
        failureMode: f.failureMode,
        criticality: f.criticality,
        subsystem: f.subsystem,
        hasTest: f.linkedTestCaseIds.length > 0,
      }));
      const criticalPcb = pcbConstraints.filter((c) => c.severity === "critical" && c.status !== "accepted").length;
      const presentCategories = new Set(pcbConstraints.map((c) => c.category));
      const recommended = ["rf_antenna", "sensor_placement", "analog", "connector", "debug", "test_points"] as const;
      const missingPcb = recommended.filter((r) => !presentCategories.has(r));
      const unmappedCritical = componentMappings
        .filter((m) => !m.selectedEntryId && !(m.manualOverride && m.manualOverride.trim()))
        .map((m) => m.blockId);
      const unresolvedCritical = expertFeedbackItems.filter(
        (f) =>
          (f.severity === "critical" || f.severity === "major") &&
          f.status !== "verified" &&
          f.status !== "implemented" &&
          f.status !== "rejected" &&
          f.status !== "deferred",
      ).length;
      const blockingGates = pilotPack.riskGates.filter((g) => g.status === "stop").map((g) => ({ title: g.title }));
      const traceabilityGaps = traceabilityRequirements
        .filter((r) => r.status === "unsatisfied")
        .slice(0, 8)
        .map((r) => ({ requirementCode: r.requirementCode, gapType: "unsatisfied" }));

      return {
        currentRevision: currentRevision ? { code: currentRevision.revisionCode, status: currentRevision.status } : null,
        fmeaTopRisks: topFmea,
        pcbConstraints: { criticalCount: criticalPcb, missing: missingPcb },
        testPlan: {
          mustNotPassed: testPlan.testCases.filter((t) => t.priority === "must" && t.status !== "passed").length,
          totalCases: testPlan.testCases.length,
        },
        componentMapping: { unmappedCritical },
        expertFeedback: { unresolvedCritical, rawFeedbackText: pastedFeedback ?? "" },
        pilotPack: { blockingGates, readinessLabel: pilotPack.readinessStatus },
        traceabilityGaps,
        knowledgeGraph: {},
      };
    },
    [revisions, currentRevisionId, fmeaItems, pcbConstraints, componentMappings, expertFeedbackItems, pilotPack, traceabilityRequirements, testPlan],
  );

  const runAgent = useCallback(
    async (agentType: AgentType, scope: GroundingScope, input: string, pastedFeedback?: string) => {
      if (cloudConfig.costWarningEnabled) {
        const proceed = window.confirm("Run a cloud agent? This may use paid Azure OpenAI / Foundry tokens.");
        if (!proceed) return;
      }
      setLoading(true);
      setError(null);
      setRun(null);
      const cloudId = await ensureCloudProject();
      if (!cloudId) {
        setLoading(false);
        return;
      }
      const res = await client.run({
        projectId: cloudId,
        revisionId: project.revision,
        agentType,
        input,
        groundingScope: scope,
        projectContext: buildContext(pastedFeedback),
        requireLiveAi: cloudConfig.requireLiveAi,
        options: {},
      });
      if (res.ok) {
        setRun(res.value);
        void refreshHistory();
      } else {
        setError(res.error.message);
      }
      setLoading(false);
    },
    [client, ensureCloudProject, project.revision, buildContext, cloudConfig.costWarningEnabled, cloudConfig.requireLiveAi, refreshHistory],
  );

  // ---- Convert an APPROVED proposal into a local project object -------------
  const applyAction = useCallback(
    (a: ProposedAction) => {
      const p = a.payload;
      const str = (k: string, fallback = "") => (typeof p[k] === "string" ? (p[k] as string) : fallback);
      const provenance = a.sourceCitations.length
        ? `Grounded in: ${a.sourceCitations.map((c) => c.filename).join("; ")}.`
        : "Proposed by cloud agent.";

      switch (a.actionType) {
        case "create_risk":
          addRisk({ title: a.title, severity: "medium", affectedBlockIds: [], description: `${a.description || a.title}\n${provenance}`, status: "open" });
          break;
        case "create_fmea_item":
          addFmeaItem({ failureMode: str("failureMode", a.title), effect: a.description, notes: provenance });
          break;
        case "create_test_case": {
          const phaseId = testPlan.testPhases[0]?.id ?? "phase_module";
          addTestCaseWith(phaseId, { title: str("title", a.title), purpose: str("purpose", a.description), notes: provenance });
          break;
        }
        case "create_pcb_constraint": {
          const constraint: PcbConstraint = {
            id: genId("pcb"),
            title: str("title", a.title),
            category: "manufacturability",
            priority: "should",
            severity: "warning",
            appliesToBlockIds: [],
            appliesToComponentIds: [],
            appliesToNets: [],
            description: str("description", a.description || a.title),
            rationale: a.rationale || provenance,
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: provenance,
          };
          addPcbConstraintItem(constraint);
          break;
        }
        case "update_component_note":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Agent note] ${str("note", a.title)} ${provenance}`.trim() });
          break;
        case "create_expert_feedback_item":
          importExpertFeedback({ rawText: str("rawText", a.title), title: "Agent-proposed feedback", reviewerName: "Cloud Agent" });
          break;
        case "create_revision_change":
          addChangeRequest(currentRevisionId, { title: str("summary", a.title), description: a.rationale || provenance });
          break;
        case "update_requirement_link":
        case "add_design_rule_suppression_suggestion":
        case "generate_export":
          patchProject({ notes: `${project.notes ?? ""}\n\n[Agent suggestion] ${a.title} — ${a.rationale} ${provenance}`.trim() });
          break;
        case "no_action":
          break;
      }
    },
    [addRisk, addFmeaItem, addTestCaseWith, addPcbConstraintItem, patchProject, importExpertFeedback, addChangeRequest, currentRevisionId, project.notes, testPlan.testPhases],
  );

  const approve = useCallback(
    async (a: ProposedAction) => {
      setBusyActionId(a.id);
      applyAction(a); // apply locally first (local-first)
      if (run) {
        const res = await client.approveAction(run.id, a.id); // record + audit on backend
        if (res.ok) setRun(res.value);
      }
      setBusyActionId(null);
      flash(`Approved: ${a.title}`);
    },
    [applyAction, client, run],
  );

  const reject = useCallback(
    async (a: ProposedAction) => {
      setBusyActionId(a.id);
      if (run) {
        const res = await client.rejectAction(run.id, a.id);
        if (res.ok) setRun(res.value);
      }
      setBusyActionId(null);
    },
    [client, run],
  );

  const exportRun = useCallback(async () => {
    if (!run) return;
    const res = await client.exportRun(run.id);
    if (res.ok) downloadTextFile(res.value.filename, res.value.content, "text/markdown");
  }, [client, run]);

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware AI Agents"
        description="Specialized Azure AI agents grounded in project data and the Knowledge Lake. They augment deterministic validation and propose changes for your approval — never mutating the project directly."
        actions={<Badge tone={enabled ? "green" : "slate"}><Bot size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Agents need the Azure cloud backbone. Enable cloud and set a backend URL in the <strong>Cloud</strong> settings page.
        </Card>
      )}

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800">
          <CircleCheck size={15} /> {toast}
        </div>
      )}

      <AgentRunPanel enabled={enabled} loading={loading} onRun={runAgent} />

      {error && <Card className="border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</Card>}

      {run && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="slate">{AGENT_LABELS[run.agentType]}</Badge>
          <Button variant="ghost" onClick={exportRun}><Download size={14} /> Export run (.md)</Button>
        </div>
      )}

      <AgentResultView run={run} busyActionId={busyActionId} onApprove={approve} onReject={reject} />

      {history.length > 0 && (
        <SectionCard title="Recent agent runs" description="Select a run to review its proposed actions again.">
          <ul className="space-y-1.5">
            {history.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setRun(r)}
                  className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-left text-xs transition-colors hover:bg-greenhouse-50"
                >
                  <History size={13} className="text-slate-400" />
                  <span className="font-medium text-slate-700">{AGENT_LABELS[r.agentType]}</span>
                  <Badge tone={r.status === "needs_review" ? "amber" : "green"}>{r.status.replace("_", " ")}</Badge>
                  <span className="text-slate-400">{r.proposedActions.length} proposals</span>
                  <span className="ml-auto text-slate-400">{new Date(r.createdAt).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 size={15} className="animate-spin" /> Running grounded agent…
        </div>
      )}
    </div>
  );
}
