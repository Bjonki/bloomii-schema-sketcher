import type { Project } from "@/types/schema";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { entryById, evaluateComponentReadiness, summarizeComponentMapping } from "@/lib/components";
import type { FirmwareConfig } from "@/lib/firmware";
import { validateFirmware } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import { validateTelemetryContract } from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import type { PcbConstraint } from "@/lib/pcb";
import type {
  BomPackItem,
  PilotPack,
  PilotReadinessResult,
  RiskGate,
  RiskGateStatus,
} from "./pilotTypes";

/** Everything the pilot engine reads from the other subsystems. */
export interface PilotDeps {
  project: Project;
  componentLibrary: ComponentLibraryEntry[];
  componentMappings: ComponentMapping[];
  pcbConstraints: PcbConstraint[];
  firmwareConfig: FirmwareConfig;
  telemetryContract: TelemetryContract;
  testPlan: TestPlan;
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

// ---------- BOM pack ----------

/** Build the pilot BOM pack from the component mappings + project BOM. */
export function buildBomPack(deps: PilotDeps): BomPackItem[] {
  const { project, componentLibrary, componentMappings } = deps;
  return componentMappings.map((m) => {
    const entry = entryById(componentLibrary, m.selectedEntryId);
    const bom = project.bom.find((b) => b.blockId === m.blockId);
    const ref = bom?.reference ?? m.blockId;
    const mpn = entry?.candidatePartNumber ?? (m.manualOverride?.trim() ? `${m.manualOverride} (manual)` : "TODO_EXACT_PART");
    return {
      reference: ref,
      quantity: bom?.quantity ?? 1,
      manufacturerPartNumber: mpn,
      supplierPartNumber: entry?.supplierNotes ? "see supplier notes" : "TODO",
      description: entry?.displayName ?? m.componentRole,
      packageType: entry?.packageOptions[0] ?? "TODO",
      selectedAlternative: entry?.partFamily ?? "",
      doNotSubstitute: entry?.exactPartRequiredBeforePcb ?? false,
      risk: entry?.riskLevel ?? "medium",
      notes: m.notes,
    };
  });
}

/** BOM readiness warnings for a pilot build. */
export function bomReadinessWarnings(deps: PilotDeps): string[] {
  const issues = evaluateComponentReadiness(deps.project, deps.componentLibrary, deps.componentMappings);
  const warnings = issues.filter((i) => i.severity === "error" || i.severity === "warning").map((i) => i.message);
  // Prototype-only parts selected for a pilot.
  for (const m of deps.componentMappings) {
    const entry = entryById(deps.componentLibrary, m.selectedEntryId);
    if (entry?.maturity === "prototype_only") warnings.push(`${entry.displayName} is prototype-only but selected for the pilot.`);
  }
  return [...new Set(warnings)];
}

// ---------- risk gates ----------

function statusFromCases(deps: PilotDeps, ids: string[], category: RiskGate["category"]): RiskGateStatus {
  const cs = deps.testPlan.testCases.filter((c) => ids.includes(c.id));
  if (cs.some((c) => c.status === "failed")) return "stop";
  if (cs.length > 0 && cs.every((c) => c.status === "passed")) return "go";
  return category === "stop" ? "stop" : "caution";
}

function bomReady(deps: PilotDeps): boolean {
  const s = summarizeComponentMapping(deps.project, deps.componentLibrary, deps.componentMappings);
  return s.exactPartsMissing === 0 && s.criticalComponentsSelected === s.criticalComponentsTotal;
}

function pcbMustCasesGate(deps: PilotDeps): RiskGateStatus {
  const pcbPhase = deps.testPlan.testPhases.find((p) => p.stage === "pcb_bringup");
  const must = deps.testPlan.testCases.filter((c) => c.phase === pcbPhase?.id && c.priority === "must");
  return statusFromCases(deps, must.map((c) => c.id), "stop");
}

/** Auto-evaluate risk gate statuses from the other subsystems. */
export function evaluateRiskGates(deps: PilotDeps, gates: RiskGate[]): RiskGate[] {
  const telemetryOk = validateTelemetryContract(deps.project, deps.telemetryContract).every((i) => i.severity !== "critical");
  return gates.map((g) => {
    if (!g.auto) return g;
    let status: RiskGateStatus = g.status;
    switch (g.id) {
      case "gate_no_exact_bom": status = bomReady(deps) ? "go" : "stop"; break;
      case "gate_no_first_bringup": status = pcbMustCasesGate(deps); break;
      case "gate_3v3_unstable": status = statusFromCases(deps, ["tc_p_3v3"], "stop"); break;
      case "gate_esp32_prog": status = statusFromCases(deps, ["tc_p_flash", "tc_p_boot"], "stop"); break;
      case "gate_sensors_not_reading": status = statusFromCases(deps, ["tc_p_temp", "tc_p_light", "tc_p_i2c"], "stop"); break;
      case "gate_soil_drywet": status = statusFromCases(deps, ["tc_p_soil_probe"], "stop"); break;
      case "gate_wifi_failure": status = statusFromCases(deps, ["tc_p_wifi"], "stop"); break;
      case "gate_telemetry_invalid": {
        const t = statusFromCases(deps, ["tc_p_telemetry"], "stop");
        status = !telemetryOk ? "stop" : t; break;
      }
      case "gate_enclosure_bias": status = statusFromCases(deps, ["tc_e_temp_bias"], "stop"); break;
      case "gate_no_debug": status = statusFromCases(deps, ["tc_e_debug_access"], "stop"); break;
      default: status = g.status;
    }
    return { ...g, status };
  });
}

/** Gates currently blocking (stop-category with a stop status). */
export function blockingGates(gates: RiskGate[]): RiskGate[] {
  return gates.filter((g) => g.category === "stop" && g.status === "stop");
}

// ---------- readiness score ----------

function passRatio(deps: PilotDeps, filter: (phaseStage: string) => boolean): { score: number; note: string } {
  const stageByPhase = new Map(deps.testPlan.testPhases.map((p) => [p.id, p.stage]));
  const cases = deps.testPlan.testCases.filter((c) => filter(stageByPhase.get(c.phase) ?? ""));
  if (cases.length === 0) return { score: 40, note: "no cases" };
  const passed = cases.filter((c) => c.status === "passed").length;
  return { score: clamp((passed / cases.length) * 100), note: `${passed}/${cases.length} passed` };
}

/**
 * Compute the pilot readiness score across 9 categories. Labelled as pilot
 * readiness, NOT commercial readiness.
 */
export function computePilotReadiness(deps: PilotDeps, pilotPack: PilotPack): PilotReadinessResult {
  const comp = summarizeComponentMapping(deps.project, deps.componentLibrary, deps.componentMappings);
  const fwCritical = validateFirmware(deps.project, deps.firmwareConfig).filter((i) => i.severity === "critical").length;
  const fwWarn = validateFirmware(deps.project, deps.firmwareConfig).filter((i) => i.severity === "warning").length;
  const tcCritical = validateTelemetryContract(deps.project, deps.telemetryContract).filter((i) => i.severity === "critical").length;
  const gates = evaluateRiskGates(deps, pilotPack.riskGates);
  const stopGates = gates.filter((g) => g.category === "stop");
  const clearedStop = stopGates.filter((g) => g.status === "go").length;

  const mfProvided = pilotPack.manufacturingFiles.filter((m) => m.provided).length;
  const riProvided = pilotPack.requiredInputs.filter((r) => r.provided).length;

  const pcbMust = deps.pcbConstraints.filter((c) => c.priority === "must");
  const pcbAccepted = pcbMust.filter((c) => c.status === "accepted").length;

  const qa = passRatio(deps, (s) => s === "pcb_bringup");
  const enclosure = passRatio(deps, (s) => s === "enclosure_test");
  const pilotSupport = passRatio(deps, (s) => s === "pilot_precheck");

  const categories = [
    { name: "Design artifacts", score: clamp((mfProvided / pilotPack.manufacturingFiles.length) * 60 + (riProvided / pilotPack.requiredInputs.length) * 40), note: `${mfProvided}/${pilotPack.manufacturingFiles.length} files · ${riProvided}/${pilotPack.requiredInputs.length} inputs` },
    { name: "Component selection", score: clamp((comp.criticalComponentsTotal ? (comp.criticalComponentsSelected / comp.criticalComponentsTotal) * 100 : 0) - comp.exactPartsMissing * 8), note: `${comp.criticalComponentsSelected}/${comp.criticalComponentsTotal} critical · ${comp.exactPartsMissing} exact missing` },
    { name: "PCB review", score: clamp(pcbMust.length ? (pcbAccepted / pcbMust.length) * 100 : 40), note: `${pcbAccepted}/${pcbMust.length} must-constraints accepted` },
    { name: "Firmware readiness", score: clamp(fwCritical > 0 ? 20 : 100 - fwWarn * 6), note: fwCritical ? `${fwCritical} critical` : `${fwWarn} warnings` },
    { name: "Telemetry readiness", score: clamp(tcCritical > 0 ? 25 : 90), note: tcCritical ? `${tcCritical} critical` : "contract complete" },
    { name: "QA readiness", score: qa.score, note: `PCB QA: ${qa.note}` },
    { name: "Enclosure readiness", score: enclosure.score, note: `enclosure tests: ${enclosure.note}` },
    { name: "Pilot support readiness", score: clamp(pilotSupport.score * 0.6 + (pilotPack.pilotSupportPlan.length ? 40 : 0)), note: `support topics + ${pilotSupport.note}` },
    { name: "Risk gates", score: clamp(stopGates.length ? (clearedStop / stopGates.length) * 100 : 0), note: `${clearedStop}/${stopGates.length} stop gates cleared` },
  ];

  const total = clamp(categories.reduce((a, c) => a + c.score, 0) / categories.length);
  const noBlocking = blockingGates(gates).length === 0;
  return {
    categories,
    total,
    label: "Pilot readiness, not commercial readiness.",
    canBenchRun: noBlocking || blockingGates(gates).every((g) => g.id === "gate_no_first_bringup" || g.id === "gate_no_registry"),
    canPilot: noBlocking,
  };
}
