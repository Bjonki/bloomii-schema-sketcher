import { genId, nowIso } from "@/data/ids";
import { computeCriticality, computeRpn } from "./fmeaScoring";
import {
  RESOLVED_MITIGATION_STATUSES,
  type Criticality,
  type FmeaDueStage,
  type FmeaItem,
  type FmeaSubsystem,
  type MitigationStatus,
} from "./fmeaTypes";

/**
 * FMEA engine — sorting, gap detection, summaries and recommended next actions.
 * Pure + deterministic.
 */

// ---------- factories ----------

export function nextFmeaCode(existing: FmeaItem[], prefix = "FMEA-GEN"): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  const nums = existing.map((i) => re.exec(i.fmeaCode)?.[1]).filter((x): x is string => !!x).map((x) => parseInt(x, 10));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(next).padStart(3, "0")}`;
}

export function newFmeaItem(existing: FmeaItem[], patch: Partial<FmeaItem> = {}): FmeaItem {
  const now = nowIso();
  const severity = patch.severity ?? 5;
  const occurrence = patch.occurrence ?? 5;
  const detection = patch.detection ?? 5;
  return {
    id: genId("fmea"),
    fmeaCode: patch.fmeaCode ?? nextFmeaCode(existing),
    subsystem: patch.subsystem ?? "power",
    function: patch.function ?? "",
    failureMode: patch.failureMode ?? "New failure mode",
    effect: patch.effect ?? "",
    severity,
    potentialCauses: patch.potentialCauses ?? [],
    occurrence,
    currentControls: patch.currentControls ?? "",
    detection,
    rpn: computeRpn(severity, occurrence, detection),
    criticality: computeCriticality(severity, occurrence, detection),
    recommendedMitigations: patch.recommendedMitigations ?? [],
    mitigationStatus: patch.mitigationStatus ?? "not_started",
    linkedRequirementIds: patch.linkedRequirementIds ?? [],
    linkedBlockIds: patch.linkedBlockIds ?? [],
    linkedComponentIds: patch.linkedComponentIds ?? [],
    linkedNetIds: patch.linkedNetIds ?? [],
    linkedPcbConstraintIds: patch.linkedPcbConstraintIds ?? [],
    linkedTestCaseIds: patch.linkedTestCaseIds ?? [],
    linkedExpertFeedbackIds: patch.linkedExpertFeedbackIds ?? [],
    linkedRevisionIds: patch.linkedRevisionIds ?? [],
    owner: patch.owner ?? "",
    dueStage: patch.dueStage ?? "before_pcb_layout",
    verificationEvidence: patch.verificationEvidence ?? "",
    notes: patch.notes ?? "",
    createdAt: now,
    updatedAt: now,
  };
}

// ---------- sorting / filtering ----------

const CRIT_ORDER: Record<Criticality, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function sortByRpn(items: FmeaItem[]): FmeaItem[] {
  return [...items].sort((a, b) => b.rpn - a.rpn || b.severity - a.severity || CRIT_ORDER[a.criticality] - CRIT_ORDER[b.criticality]);
}

export function isOpenRisk(item: FmeaItem): boolean {
  return !RESOLVED_MITIGATION_STATUSES.includes(item.mitigationStatus);
}

export function unmitigatedHighCritical(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => (i.criticality === "critical" || i.criticality === "high") && (i.mitigationStatus === "not_started" || i.mitigationStatus === "planned"));
}

export function unresolvedCritical(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => i.criticality === "critical" && isOpenRisk(i) && i.mitigationStatus !== "implemented");
}

/** Critical FMEA items that should hold a pilot batch. */
export function fmeaBlocksPilot(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => i.criticality === "critical" && !RESOLVED_MITIGATION_STATUSES.includes(i.mitigationStatus) && i.mitigationStatus !== "implemented");
}

export function itemsWithoutTests(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => i.linkedTestCaseIds.length === 0);
}

export function itemsWithoutPcbConstraints(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => i.linkedPcbConstraintIds.length === 0);
}

export function itemsWithoutRequirements(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => i.linkedRequirementIds.length === 0);
}

/** Implemented/verified mitigations that are not linked to a revision/change. */
export function mitigationsNotLinkedToRevision(items: FmeaItem[]): FmeaItem[] {
  return items.filter((i) => (i.mitigationStatus === "implemented" || i.mitigationStatus === "verified") && i.linkedRevisionIds.length === 0);
}

// ---------- summary ----------

export interface FmeaSummary {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  unmitigated: number;
  noTestCoverage: number;
  dueBeforePcb: number;
  dueBeforePilot: number;
  maxRpn: number;
  meanRpn: number;
  blocksPilot: number;
}

const BEFORE_PCB_STAGES: FmeaDueStage[] = ["before_schematic_review", "before_pcb_layout", "before_pcb_manufacture"];
const BEFORE_PILOT_STAGES: FmeaDueStage[] = ["before_bringup", "before_greenhouse_test", "before_pilot"];

export function summarizeFmea(items: FmeaItem[]): FmeaSummary {
  const rpns = items.map((i) => i.rpn);
  return {
    total: items.length,
    critical: items.filter((i) => i.criticality === "critical").length,
    high: items.filter((i) => i.criticality === "high").length,
    medium: items.filter((i) => i.criticality === "medium").length,
    low: items.filter((i) => i.criticality === "low").length,
    unmitigated: unmitigatedHighCritical(items).length,
    noTestCoverage: itemsWithoutTests(items).length,
    dueBeforePcb: items.filter((i) => BEFORE_PCB_STAGES.includes(i.dueStage)).length,
    dueBeforePilot: items.filter((i) => BEFORE_PILOT_STAGES.includes(i.dueStage)).length,
    maxRpn: rpns.length ? Math.max(...rpns) : 0,
    meanRpn: rpns.length ? Math.round(rpns.reduce((a, b) => a + b, 0) / rpns.length) : 0,
    blocksPilot: fmeaBlocksPilot(items).length,
  };
}

// ---------- readiness (cockpit) ----------

export interface FmeaReadiness {
  score: number; // 0..100
  criticalOpen: number;
  unmitigated: number;
  noTest: number;
  blocksPilot: boolean;
  label: string;
}

export function computeFmeaReadiness(items: FmeaItem[]): FmeaReadiness {
  if (items.length === 0) return { score: 0, criticalOpen: 0, unmitigated: 0, noTest: 0, blocksPilot: false, label: "No FMEA items yet." };
  const criticalOpen = unresolvedCritical(items).length;
  const unmitigated = unmitigatedHighCritical(items).length;
  const noTest = itemsWithoutTests(items).length;
  const score = Math.max(0, Math.min(100, Math.round(100 - criticalOpen * 20 - unmitigated * 8 - noTest * 3)));
  const label =
    criticalOpen > 0
      ? `${criticalOpen} unresolved critical failure mode(s) — address before PCB/pilot.`
      : unmitigated > 0
        ? `${unmitigated} high/critical item(s) still need mitigation.`
        : "No unresolved critical failure modes (review estimate, not certification).";
  return { score, criticalOpen, unmitigated, noTest, blocksPilot: fmeaBlocksPilot(items).length > 0, label };
}

// ---------- recommended actions ----------

export interface FmeaNextAction {
  id: string;
  text: string;
  priority: "high" | "medium" | "low";
}

export function recommendedActions(items: FmeaItem[]): FmeaNextAction[] {
  const out: FmeaNextAction[] = [];
  const push = (text: string, priority: FmeaNextAction["priority"]) => {
    if (!out.some((a) => a.text === text)) out.push({ id: `fna_${out.length}`, text, priority });
  };
  for (const i of unresolvedCritical(items).slice(0, 5)) push(`Mitigate critical ${i.fmeaCode}: ${i.failureMode}.`, "high");
  const noTest = itemsWithoutTests(items).filter((i) => i.criticality === "critical" || i.criticality === "high");
  if (noTest.length) push(`Add tests for ${noTest.length} high/critical item(s) with no test coverage.`, "high");
  const noPcb = itemsWithoutPcbConstraints(items).filter((i) => ["power", "usb_c", "regulator", "wifi_rf", "analog_frontend", "temp_humidity_sensor", "soil_connector"].includes(i.subsystem));
  if (noPcb.length) push(`Add PCB constraints for ${noPcb.length} layout-sensitive item(s).`, "medium");
  const notLinked = mitigationsNotLinkedToRevision(items);
  if (notLinked.length) push(`Link ${notLinked.length} implemented mitigation(s) to a revision change.`, "medium");
  const noReq = itemsWithoutRequirements(items);
  if (noReq.length) push(`Link ${noReq.length} FMEA item(s) to a requirement for traceability.`, "low");
  return out;
}

// ---------- grouping ----------

export function groupBySubsystem(items: FmeaItem[]): { subsystem: FmeaSubsystem; items: FmeaItem[] }[] {
  const map = new Map<FmeaSubsystem, FmeaItem[]>();
  for (const i of sortByRpn(items)) {
    const arr = map.get(i.subsystem) ?? [];
    arr.push(i);
    map.set(i.subsystem, arr);
  }
  return [...map.entries()].map(([subsystem, its]) => ({ subsystem, items: its }));
}

export function reScoreStatus(item: FmeaItem, status: MitigationStatus): FmeaItem {
  return { ...item, mitigationStatus: status, updatedAt: nowIso() };
}
