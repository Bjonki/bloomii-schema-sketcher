/**
 * Platform integration layer — readiness + local inventory.
 *
 * Pure, deterministic functions. Given the local engineering state and an
 * optional live cloud status, they compute a coherent picture of the whole
 * platform: which capabilities are ready, whether we are local-first or
 * cloud-powered, what local artifacts exist, and a few local-first AI-style
 * suggestions so the inbox is useful even offline.
 *
 * NOTHING here performs I/O. The UI passes in whatever it has (which may be
 * nothing, when offline) and always gets a valid result back.
 */

import type { CloudStatus } from "@/lib/cloud";
import type { CockpitInput } from "@/lib/cockpit";
import {
  PLATFORM_CATEGORY_LABELS,
  isCloudReachable,
  resourceStateToReadiness,
  type AiSuggestion,
  type PlatformCapabilityMode,
  type PlatformCategory,
  type PlatformCategoryGroup,
  type PlatformCategoryId,
  type PlatformHeadlineStatus,
  type PlatformMode,
  type PlatformReadiness,
  type PlatformReadinessState,
  type UnifiedArtifact,
} from "./platformTypes";

// ---------------------------------------------------------------------------
// Local signals derived from the engineering cockpit input
// ---------------------------------------------------------------------------

export interface LocalPlatformSignals {
  hasProject: boolean;
  activeModules: number;
  datasheetRefs: number;
  feedbackDocs: number;
  testLogs: number;
  firmwareReady: boolean;
  manufacturingPackReady: boolean;
  fmeaCount: number;
  traceabilityGaps: number;
  testGaps: number;
  topFmea: { code: string; failureMode: string } | null;
  openExpertFeedback: number;
}

export function deriveLocalSignals(input: CockpitInput): LocalPlatformSignals {
  const activeModules =
    (input.fmeaItems.length ? 1 : 0) +
    (input.testPlan.testCases.length ? 1 : 0) +
    (input.pcbConstraints.length ? 1 : 0) +
    (input.mechanicalConstraints.length ? 1 : 0) +
    (input.calibrationProcedures.length ? 1 : 0) +
    (input.traceabilityRequirements.length ? 1 : 0) +
    (input.electricalAssumptions.length ? 1 : 0) +
    (input.bringupRuns.length ? 1 : 0);

  const isReferenced = (m: CockpitInput["componentMappings"][number]) =>
    m.selectedEntryId != null || (m.manualOverride ?? "").trim().length > 0;
  const datasheetRefs = input.componentMappings.filter(isReferenced).length;
  const testGaps = input.testPlan.testCases.filter((t) => t.status === "not_started" || t.status === "blocked").length;
  const traceabilityGaps = input.traceabilityRequirements.filter(
    (r) => input.traceabilityLinks.filter((l) => l.requirementId === r.id).length === 0,
  ).length;
  const topFmeaItem = [...input.fmeaItems].sort((a, b) => b.rpn - a.rpn)[0];
  const OPEN_FEEDBACK = new Set(["new", "triaged", "accepted", "deferred", "needs_clarification"]);

  return {
    hasProject: !!input.project.id,
    activeModules,
    datasheetRefs,
    feedbackDocs: input.expertReviewSessions.length,
    testLogs: input.bringupRuns.length,
    firmwareReady: input.firmwareConfig.pins != null,
    manufacturingPackReady: input.pilotPack.riskGates.length > 0,
    fmeaCount: input.fmeaItems.length,
    traceabilityGaps,
    testGaps,
    topFmea: topFmeaItem ? { code: topFmeaItem.fmeaCode, failureMode: topFmeaItem.failureMode } : null,
    openExpertFeedback: input.expertFeedbackItems.filter((i) => OPEN_FEEDBACK.has(i.status)).length,
  };
}

// ---------------------------------------------------------------------------
// Category definitions (capability -> cloud component mapping)
// ---------------------------------------------------------------------------

interface CategoryDef {
  id: PlatformCategoryId;
  group: PlatformCategoryGroup;
  mode: PlatformCapabilityMode;
  /** Key in CloudStatus.components, when this maps to a cloud resource. */
  componentKey?: string;
  localDetail: string;
  remediation: string;
}

const CATEGORY_DEFS: CategoryDef[] = [
  { id: "local_engineering_core", group: "engineering", mode: "local", localDetail: "Runs fully offline in your browser", remediation: "" },
  { id: "azure_connection", group: "connection", mode: "cloud", localDetail: "Cloud is turned off", remediation: "Run the Azure Setup Wizard and enter your backend URL." },
  { id: "storage", group: "data", mode: "cloud", componentKey: "storage", localDetail: "Artifacts stay on this device", remediation: "Provision Blob Storage and connect the backend." },
  { id: "database", group: "data", mode: "cloud", componentKey: "database", localDetail: "Project data stays in local storage", remediation: "Provision PostgreSQL for shared project data." },
  { id: "ai_search", group: "ai", mode: "cloud", componentKey: "search", localDetail: "Retrieval unavailable offline", remediation: "Provision Azure AI Search for grounded retrieval." },
  { id: "embeddings", group: "ai", mode: "cloud", componentKey: "openai", localDetail: "Embeddings need Azure OpenAI", remediation: "Deploy an embeddings model in Azure OpenAI / Foundry." },
  { id: "azure_openai", group: "ai", mode: "cloud", componentKey: "openai", localDetail: "AI answers use deterministic fallbacks", remediation: "Deploy a chat model in Azure OpenAI / Foundry." },
  { id: "document_intelligence", group: "ai", mode: "cloud", componentKey: "document_intelligence", localDetail: "PDF parsing needs the cloud", remediation: "Provision Azure AI Document Intelligence." },
  { id: "agent_orchestrator", group: "ai", mode: "hybrid", componentKey: "queue", localDetail: "Local deterministic reasoning only", remediation: "Connect the backend job queue to run hardware agents." },
  { id: "datasheet_pipeline", group: "ai", mode: "hybrid", componentKey: "document_intelligence", localDetail: "Manual datasheet notes work offline", remediation: "Connect Document Intelligence to auto-extract datasheet specs." },
  { id: "feedback_pipeline", group: "ai", mode: "hybrid", componentKey: "openai", localDetail: "Manual expert-feedback import works offline", remediation: "Connect Azure OpenAI to auto-classify feedback documents." },
  { id: "test_intelligence", group: "ai", mode: "hybrid", componentKey: "openai", localDetail: "Deterministic test analysis works offline", remediation: "Connect Azure OpenAI for grounded test-report narratives." },
  { id: "mcp_gateway", group: "gateway", mode: "cloud", componentKey: "mcp", localDetail: "External tools unavailable offline", remediation: "Run the MCP Setup Wizard to enable the gateway." },
  { id: "observability", group: "governance", mode: "cloud", componentKey: "appinsights", localDetail: "Telemetry not collected offline", remediation: "Connect Application Insights for traces + metrics." },
  { id: "security", group: "governance", mode: "cloud", componentKey: "keyvault", localDetail: "No cloud secrets used offline", remediation: "Use Key Vault + Managed Identity; require Entra sign-in." },
  { id: "cost_controls", group: "governance", mode: "cloud", localDetail: "No cloud spend while offline", remediation: "Set a daily cost guardrail on the backend." },
];

const STATE_WEIGHT: Record<PlatformReadinessState, number> = {
  ready: 1,
  degraded: 0.5,
  local_only: 0.5,
  unknown: 0.25,
  not_configured: 0,
  error: 0,
};

function componentState(status: CloudStatus, key: string) {
  return status.components.find((c) => c.key === key);
}

// ---------------------------------------------------------------------------
// computePlatformReadiness
// ---------------------------------------------------------------------------

export interface ReadinessArgs {
  cloudEnabled: boolean;
  backendUrl: string;
  status: CloudStatus | null;
  signals: LocalPlatformSignals;
  now: string;
}

export function computePlatformReadiness(args: ReadinessArgs): PlatformReadiness {
  const { cloudEnabled, backendUrl, status, signals, now } = args;
  const configured = cloudEnabled && backendUrl.trim().length > 0;
  const reachable = configured && isCloudReachable(status);

  const categories: PlatformCategory[] = CATEGORY_DEFS.map((def) => {
    const label = PLATFORM_CATEGORY_LABELS[def.id];
    let state: PlatformReadinessState;
    let detail: string;

    if (def.id === "local_engineering_core") {
      state = signals.hasProject ? "ready" : "unknown";
      detail = `${signals.activeModules} engineering module${signals.activeModules === 1 ? "" : "s"} active · offline-ready`;
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail };
    }

    if (!reachable || !status) {
      // Cloud off or unreachable.
      if (def.mode === "hybrid") {
        state = "local_only";
        detail = def.localDetail;
      } else {
        state = "not_configured";
        detail = configured && status == null ? "Backend unreachable" : def.localDetail;
      }
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail, remediation: def.remediation };
    }

    // Cloud reachable.
    if (def.id === "azure_connection") {
      state = status.backend === "ok" ? "ready" : status.backend === "degraded" ? "degraded" : "error";
      detail = `${status.environment} · ${status.authMode}${status.signedInUser ? ` · ${status.signedInUser}` : ""}`;
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail };
    }

    if (def.id === "cost_controls") {
      const cg = status.costGuardrail;
      state = cg.enabled ? "ready" : "not_configured";
      detail = cg.enabled
        ? `Guardrail on${cg.dailyUsdLimit != null ? ` · $${cg.dailyUsdLimit}/day` : ""}${cg.warningOnly ? " · warn-only" : " · enforced"}`
        : "No daily cost guardrail set";
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail, remediation: cg.enabled ? undefined : def.remediation };
    }

    const comp = def.componentKey ? componentState(status, def.componentKey) : undefined;
    if (!comp) {
      state = "unknown";
      detail = "Status unavailable";
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail };
    }

    state = resourceStateToReadiness(comp.state, def.mode);

    // Security is downgraded when there is no real authentication in front.
    if (def.id === "security" && state === "ready" && status.authMode === "anonymous") {
      state = "degraded";
      detail = "Key Vault OK but backend allows anonymous access";
      return { id: def.id, label, group: def.group, mode: def.mode, state, detail, remediation: def.remediation };
    }

    detail = comp.detail || comp.label;
    const remediation = state === "not_configured" || state === "local_only" ? def.remediation : undefined;
    return { id: def.id, label, group: def.group, mode: def.mode, state, detail, remediation };
  });

  const totalWeight = categories.reduce((sum, c) => sum + STATE_WEIGHT[c.state], 0);
  const score = Math.round((totalWeight / categories.length) * 100);

  const mode: PlatformMode = !reachable
    ? "local_first"
    : status && status.backend === "ok"
      ? "cloud_powered"
      : "cloud_degraded";

  const byId = new Map(categories.map((c) => [c.id, c]));
  const pick = (id: PlatformCategoryId, key: string, label: string): PlatformHeadlineStatus => {
    const c = byId.get(id)!;
    return { key, label, state: c.state, detail: c.detail };
  };
  const headline: PlatformHeadlineStatus[] = [
    pick("azure_connection", "azure", "Azure"),
    { key: "backend", label: "Backend health", state: byId.get("azure_connection")!.state, detail: reachable ? `${status?.environment ?? ""} online` : "Local-first (offline)" },
    pick("storage", "storage", "Storage"),
    pick("ai_search", "search", "Search index"),
    pick("azure_openai", "ai", "AI model"),
    pick("document_intelligence", "docintel", "Document Intelligence"),
    pick("agent_orchestrator", "agents", "Agents"),
    pick("mcp_gateway", "mcp", "MCP gateway"),
    pick("cost_controls", "cost", "Cost guardrail"),
  ];

  return {
    generatedAt: now,
    mode,
    cloudEnabled: configured,
    backendReachable: reachable,
    environment: status?.environment ?? "local",
    authMode: status?.authMode ?? "anonymous",
    signedInUser: status?.signedInUser ?? null,
    score,
    categories,
    headline,
    costGuardrail: status?.costGuardrail ?? null,
  };
}

// ---------------------------------------------------------------------------
// Local artifact inventory (what exists / could be uploaded, local-first)
// ---------------------------------------------------------------------------

export function buildLocalArtifactInventory(input: CockpitInput, now: string): UnifiedArtifact[] {
  const items: UnifiedArtifact[] = [];
  const push = (a: Omit<UnifiedArtifact, "origin" | "updatedAt">) => items.push({ ...a, origin: "local", updatedAt: now });

  push({ id: "local_execution_pack", kind: "generated_export", name: "Hardware execution pack", status: "local_only", detail: "Generated on demand from local state", sizeBytes: null });
  push({ id: "local_review_pack", kind: "generated_export", name: "Expert review pack", status: "local_only", detail: "Architecture review bundle", sizeBytes: null });

  if (input.firmwareConfig.pins != null) {
    push({ id: "local_firmware", kind: "firmware_file", name: "Firmware skeleton", status: "local_only", detail: `${input.telemetryContract.telemetryFields.length} telemetry fields`, sizeBytes: null });
  }
  if (input.pilotPack.riskGates.length > 0) {
    push({ id: "local_pilot_pack", kind: "manufacturing_pack", name: "Pilot pack", status: "local_only", detail: `${input.pilotPack.riskGates.length} readiness gates`, sizeBytes: null });
  }

  const datasheetRefs = input.componentMappings.filter(
    (m) => m.selectedEntryId != null || (m.manualOverride ?? "").trim().length > 0,
  );
  if (datasheetRefs.length > 0) {
    push({ id: "local_datasheets", kind: "datasheet", name: `Referenced component datasheets (${datasheetRefs.length})`, status: "local_only", detail: "Referenced parts pending datasheet upload", sizeBytes: null });
  }
  if (input.expertReviewSessions.length > 0) {
    push({ id: "local_feedback_docs", kind: "expert_feedback_doc", name: `Expert review sessions (${input.expertReviewSessions.length})`, status: "local_only", detail: `${input.expertFeedbackItems.length} feedback items`, sizeBytes: null });
  }
  if (input.bringupRuns.length > 0) {
    push({ id: "local_test_logs", kind: "test_log", name: `Bring-up run logs (${input.bringupRuns.length})`, status: "local_only", detail: "Prototype bring-up evidence", sizeBytes: null });
  }

  return items;
}

// ---------------------------------------------------------------------------
// Local-first AI-style suggestions (so the inbox is useful offline)
// ---------------------------------------------------------------------------

export function buildLocalAiSuggestions(signals: LocalPlatformSignals, now: string): AiSuggestion[] {
  const out: AiSuggestion[] = [];
  const add = (s: Omit<AiSuggestion, "status" | "createdAt" | "source" | "confidence" | "originLabel"> & Partial<Pick<AiSuggestion, "confidence">>) =>
    out.push({ ...s, source: "local_analyzer", confidence: s.confidence ?? null, status: "new", originLabel: "Local deterministic analyzer", createdAt: now });

  if (signals.testGaps > 0) {
    add({
      id: "sug_test_gap",
      title: `${signals.testGaps} test case${signals.testGaps === 1 ? "" : "s"} not yet run or blocked`,
      body: `Consider adding or scheduling verification for the ${signals.testGaps} open test case(s) before the next review. This is a deterministic gap, not an AI guess.`,
      suggestedTarget: "test_case",
    });
  }
  if (signals.traceabilityGaps > 0) {
    add({
      id: "sug_trace_gap",
      title: `${signals.traceabilityGaps} requirement${signals.traceabilityGaps === 1 ? "" : "s"} without linked coverage`,
      body: `Requirements without any linked design/test artifact should be reviewed. Convert to an expert-feedback item to track resolution.`,
      suggestedTarget: "expert_feedback",
    });
  }
  if (signals.topFmea) {
    add({
      id: "sug_fmea_top",
      title: `Highest-RPN failure mode: ${signals.topFmea.failureMode}`,
      body: `FMEA ${signals.topFmea.code} carries the highest risk priority. Consider a dedicated verification test case for its mitigation.`,
      suggestedTarget: "test_case",
      confidence: 0.9,
    });
  }
  if (signals.datasheetRefs > 0) {
    add({
      id: "sug_datasheet_note",
      title: `${signals.datasheetRefs} referenced part${signals.datasheetRefs === 1 ? "" : "s"} could use a datasheet note`,
      body: `Add a component note capturing key electrical limits for referenced parts so reviewers can sanity-check the design.`,
      suggestedTarget: "component_note",
    });
  }

  return out;
}
