import type { CopilotInput, CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";
import { DEFAULT_COMPONENT_LIBRARY, buildComponentMappings } from "@/lib/components";
import { buildPcbConstraints } from "@/lib/pcb";
import { buildDefaultFirmwareConfig } from "@/lib/firmware";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import { buildDefaultTestPlan } from "@/lib/testing";
import type { PilotDeps, PilotPack } from "@/lib/pilot";
import {
  blockingGates,
  bomReadinessWarnings,
  buildDefaultPilotPack,
  computePilotReadiness,
  evaluateRiskGates,
} from "@/lib/pilot";

const LINE = "---\n_Copilot is a deterministic reviewer. Pilot readiness, not commercial readiness — get qualified review before spending on a batch._";

function context(input: CopilotInput): { deps: PilotDeps; pack: PilotPack } {
  const project = input.project;
  const componentLibrary = input.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY;
  const deps: PilotDeps = {
    project,
    componentLibrary,
    componentMappings: input.componentMappings ?? buildComponentMappings(project, componentLibrary),
    pcbConstraints: input.pcbConstraints ?? buildPcbConstraints(project),
    firmwareConfig: input.firmwareConfig ?? buildDefaultFirmwareConfig(project),
    telemetryContract: input.telemetryContract ?? buildDefaultTelemetryContract(project),
    testPlan: input.testPlan ?? buildDefaultTestPlan(project),
  };
  return { deps, pack: input.pilotPack ?? buildDefaultPilotPack(project) };
}

/** "Are we ready for a 5-board run?" */
export function generatePpReady5Board(input: CopilotInput): CopilotResponse {
  const { deps, pack } = context(input);
  const r = computePilotReadiness(deps, pack);
  const gates = evaluateRiskGates(deps, pack.riskGates);
  const blocking = blockingGates(gates);
  const content = [
    "## Ready for a 5-board bench run?",
    "",
    r.canBenchRun ? "**Close** — the bench-critical gates are clear. Still get a schematic + PCB review first." : "**Not yet.** Clear these stop gates first:",
    r.canBenchRun ? "" : bullets(blocking.map((g) => g.title)),
    "",
    `Overall readiness: ${r.total}%.`,
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_ready_5board", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "Are we ready for 10–20 pilot units?" */
export function generatePpReadyPilot(input: CopilotInput): CopilotResponse {
  const { deps, pack } = context(input);
  const r = computePilotReadiness(deps, pack);
  const blocking = blockingGates(evaluateRiskGates(deps, pack.riskGates));
  const content = [
    "## Ready for 10–20 pilot units?",
    "",
    r.canPilot ? "**Potentially** — no stop gates active. Confirm greenhouse stability + enclosure before committing." : `**No.** ${blocking.length} stop gate(s) remain:`,
    r.canPilot ? "" : bullets(blocking.map((g) => g.title)),
    "",
    `Overall readiness: ${r.total}% (${r.label})`,
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_ready_pilot", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What stop gates remain?" */
export function generatePpStopGates(input: CopilotInput): CopilotResponse {
  const { deps, pack } = context(input);
  const blocking = blockingGates(evaluateRiskGates(deps, pack.riskGates));
  const content = [
    "## Remaining stop gates",
    "",
    blocking.length === 0 ? "No active stop gates — but confirm the caution gates and get expert review." : bullets(blocking.map((g) => g.title)),
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_stop_gates", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What parts of the pilot pack are incomplete?" */
export function generatePpIncomplete(input: CopilotInput): CopilotResponse {
  const { deps, pack } = context(input);
  const inputs = pack.requiredInputs.filter((r) => !r.provided).map((r) => r.label);
  const files = pack.manufacturingFiles.filter((m) => !m.provided).map((m) => m.label);
  const bom = bomReadinessWarnings(deps);
  const content = [
    "## Incomplete parts of the pilot pack",
    "",
    "**Missing required inputs:** " + (inputs.length ? inputs.join(", ") : "none"),
    "",
    "**Missing manufacturing files:** " + (files.length ? files.join(", ") : "none"),
    "",
    "**BOM issues:** " + (bom.length ? bom.join("; ") : "none"),
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_incomplete", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What should we fix before spending money?" */
export function generatePpFixBeforeMoney(input: CopilotInput): CopilotResponse {
  const { deps, pack } = context(input);
  const blocking = blockingGates(evaluateRiskGates(deps, pack.riskGates));
  const bom = bomReadinessWarnings(deps);
  const content = [
    "## Fix before spending money on a batch",
    "",
    numbered([
      ...blocking.map((g) => `Clear stop gate: ${g.title}.`),
      ...(bom.length ? [`Resolve BOM issues: ${bom.slice(0, 3).join("; ")}.`] : []),
      "Get a schematic + PCB layout expert review.",
      "Prove one board (bring-up) and a 7-day greenhouse run before ordering a pilot quantity.",
    ]),
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_fix_before_money", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What support problems should we expect?" */
export function generatePpSupportProblems(input: CopilotInput): CopilotResponse {
  const { pack } = context(input);
  const content = [
    "## Support problems to expect",
    "",
    bullets(pack.pilotSupportPlan.map((t) => `**${t.title}** — ${t.guidance}`)),
    "",
    "Stock spares (probes especially) and prepare the support script before shipping.",
    "",
    LINE,
  ].join("\n");
  return { intent: "pp_support_problems", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
