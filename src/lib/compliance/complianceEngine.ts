import { genId } from "@/data/ids";
import {
  ADVISOR_ROLES,
  ADVISOR_ROLE_LABEL,
  OPEN_RISK_STATUSES,
  type AdvisorRole,
  type ComplianceArea,
  type ComplianceChecklistItem,
  type ComplianceRisk,
  type ComplianceSeverity,
  type HardwareComplianceSignals,
} from "./complianceTypes";

/**
 * Compliance pre-check engine — pure functions only (safe for tests, no DOM).
 * Raises awareness-level warnings; never asserts conformity or certification.
 */

// ---------- lookups ----------

export function areaById(areas: ComplianceArea[], id: string): ComplianceArea | undefined {
  return areas.find((a) => a.id === id);
}

export function checklistForArea(checklist: ComplianceChecklistItem[], areaId: string): ComplianceChecklistItem[] {
  return checklist.filter((c) => c.areaId === areaId);
}

export function risksForArea(risks: ComplianceRisk[], areaId: string): ComplianceRisk[] {
  return risks.filter((r) => r.relatedAreaIds.includes(areaId));
}

export function openRisks(risks: ComplianceRisk[]): ComplianceRisk[] {
  return risks.filter((r) => OPEN_RISK_STATUSES.includes(r.status));
}

// ---------- hardware signal derivation ----------

export interface SignalInputBlock {
  id: string;
  name: string;
  category: string;
  status: string;
}

export interface SignalInput {
  blocks: SignalInputBlock[];
  ipTarget: string;
  materialAssumption: string;
  powerAdapterSupplied: boolean;
  pilotOrCommercialIntent: boolean;
}

/** Best-effort derivation of compliance-relevant hardware signals from project data. */
export function deriveComplianceSignals(input: SignalInput): HardwareComplianceSignals {
  const active = input.blocks.filter((b) => b.status !== "excluded");
  const text = (b: SignalInputBlock) => `${b.id} ${b.name}`.toLowerCase();
  const hasRadio = active.some((b) => b.category === "mcu" || /wi-?fi|wifi|\bble\b|bluetooth|esp32|radio|antenna/.test(text(b)));
  const hasBatteryCharger = active.some((b) => /charg/.test(text(b)) || (/batter/.test(text(b)) && (b.status === "required" || b.status === "optional")));
  const hasMainsOrRelay = active.some((b) => /relay|mains|\bac[_\s-]|230v|110v|triac|ssr/.test(text(b)));
  const mat = input.materialAssumption.trim().toLowerCase();
  const enclosureMaterialKnown = mat.length > 0 && !/unknown|tbd|to be selected|to be decided|to be determined/.test(mat);
  const ipRatingClaimed = input.ipTarget === "ip54_candidate" || input.ipTarget === "ip65_future";
  return {
    hasRadio,
    hasBatteryCharger,
    hasMainsOrRelay,
    powerAdapterSupplied: input.powerAdapterSupplied,
    ipRatingClaimed,
    enclosureMaterialKnown,
    pilotOrCommercialIntent: input.pilotOrCommercialIntent,
  };
}

// ---------- warnings ----------

export type ComplianceWarningSeverity = "info" | "warning" | "critical";

export interface ComplianceWarning {
  id: string;
  severity: ComplianceWarningSeverity;
  message: string;
  recommendation: string;
  areaId?: string;
}

export interface ComplianceDeps {
  areas: ComplianceArea[];
  checklist: ComplianceChecklistItem[];
  risks: ComplianceRisk[];
  signals: HardwareComplianceSignals;
}

function itemDone(checklist: ComplianceChecklistItem[], id: string): boolean {
  const it = checklist.find((c) => c.id === id);
  return !!it && (it.status === "done" || it.status === "not_applicable");
}

export function computeComplianceWarnings(deps: ComplianceDeps): ComplianceWarning[] {
  const { areas, checklist, risks, signals } = deps;
  const out: ComplianceWarning[] = [];
  const status = (id: string) => areaById(areas, id)?.status;

  if (signals.hasRadio) {
    const red = status("cmp_red");
    if (!red || red === "not_started" || red === "not_applicable") {
      out.push({ id: "wn_radio_red", severity: "warning", areaId: "cmp_red", message: "A Wi-Fi/BLE radio is present but the RED / radio-equipment area has not been considered.", recommendation: "Open the RED area, capture the module part number and its modular-approval conditions, and involve an RF advisor." });
    }
  }

  const anyStarted = areas.some((a) => a.status !== "not_started" && a.status !== "not_applicable");
  if (signals.pilotOrCommercialIntent && !anyStarted) {
    out.push({ id: "wn_no_precheck", severity: "warning", message: "Pilot/commercial hardware prep is underway but the compliance pre-check has not been started.", recommendation: "Walk the compliance areas and mark at least awareness on the ones relevant now vs later." });
  }

  if (signals.hasBatteryCharger) {
    const batt = areaById(areas, "cmp_battery");
    const inactive = !batt || batt.relevance === "not_relevant_current_scope" || batt.status === "not_applicable";
    if (inactive) {
      out.push({ id: "wn_battery", severity: "critical", areaId: "cmp_battery", message: "A battery/charger is present but battery compliance is still marked out of scope.", recommendation: "Escalate the battery area to relevant now and open safety, shipping/transport and certification tasks before proceeding." });
    }
  }

  if (signals.hasMainsOrRelay) {
    out.push({ id: "wn_mains", severity: "critical", message: "A mains/relay/switching block was detected — this is outside Bloomii's USB low-voltage scope and dramatically expands electrical-safety and compliance obligations.", recommendation: "Confirm this is intended. If so, treat it as a major compliance-affecting change and get qualified electrical-safety advice before any build." });
  }

  if (signals.ipRatingClaimed) {
    const ip = status("cmp_enclosure_ip");
    if (ip !== "evidence_collecting" && ip !== "reviewed") {
      out.push({ id: "wn_ip_claim", severity: "warning", areaId: "cmp_enclosure_ip", message: "An IP rating is being targeted/claimed without test evidence collected.", recommendation: "Do not claim an IP rating without a test report — limit language to 'practical splash-resistant' until tested." });
    }
  }

  if (signals.powerAdapterSupplied && !itemDone(checklist, "cmpc_lv_adapter_docs")) {
    out.push({ id: "wn_adapter", severity: "warning", areaId: "cmp_lv_power", message: "A power adapter is supplied with the product but adapter compliance has not been addressed.", recommendation: "Collect the adapter's safety/compliance documentation, or switch to supplying a USB cable only." });
  }

  if (!signals.enclosureMaterialKnown) {
    out.push({ id: "wn_material", severity: "warning", areaId: "cmp_env_materials", message: "The enclosure material is unknown/undecided for a greenhouse UV/heat pilot.", recommendation: "Select a UV/heat-tolerant enclosure material and record the rationale before the pilot." });
  }

  if (!itemDone(checklist, "cmpc_user_warnings")) {
    out.push({ id: "wn_user_warnings", severity: "info", areaId: "cmp_user_manual", message: "No user limitation/warning notes have been finalised.", recommendation: "Draft conservative pilot warnings (USB only, no submersion, greenhouse Wi-Fi required, local-area soil probe, not automation, not a safety device)." });
  }

  if (!itemDone(checklist, "cmpc_label_pilot") && !itemDone(checklist, "cmpc_label_commercial")) {
    out.push({ id: "wn_labels", severity: "info", areaId: "cmp_labeling", message: "No device label plan exists yet.", recommendation: "Define at least the pilot label content (device ID, revision, basic power rating)." });
  }

  const openCriticalRisk = openRisks(risks).filter((r) => r.severity === "critical");
  if (openCriticalRisk.length > 0) {
    out.push({ id: "wn_open_critical_risk", severity: "critical", message: `${openCriticalRisk.length} critical compliance risk(s) are still open.`, recommendation: "Mitigate or route the critical compliance risks to the right advisor before pilot/commercial steps." });
  }

  return out;
}

// ---------- summary ----------

export interface ComplianceSummary {
  totalAreas: number;
  relevantNow: number;
  relevantLater: number;
  notRelevant: number;
  needsAdvisor: number;
  reviewed: number;
  notStarted: number;
  checklistTotal: number;
  checklistDone: number;
  mustOpen: number;
  shouldOpen: number;
  risksTotal: number;
  risksOpen: number;
  risksHighOrCriticalOpen: number;
}

export function summarizeCompliance(areas: ComplianceArea[], checklist: ComplianceChecklistItem[], risks: ComplianceRisk[]): ComplianceSummary {
  const done = (c: ComplianceChecklistItem) => c.status === "done" || c.status === "not_applicable";
  const openRiskList = openRisks(risks);
  return {
    totalAreas: areas.length,
    relevantNow: areas.filter((a) => a.relevance === "relevant_now").length,
    relevantLater: areas.filter((a) => a.relevance === "relevant_later").length,
    notRelevant: areas.filter((a) => a.relevance === "not_relevant_current_scope").length,
    needsAdvisor: areas.filter((a) => a.relevance === "needs_advisor" || a.status === "advisor_needed").length,
    reviewed: areas.filter((a) => a.status === "reviewed").length,
    notStarted: areas.filter((a) => a.status === "not_started").length,
    checklistTotal: checklist.length,
    checklistDone: checklist.filter(done).length,
    mustOpen: checklist.filter((c) => c.priority === "must_before_commercial" && !done(c)).length,
    shouldOpen: checklist.filter((c) => c.priority === "should_before_pilot" && !done(c)).length,
    risksTotal: risks.length,
    risksOpen: openRiskList.length,
    risksHighOrCriticalOpen: openRiskList.filter((r) => r.severity === "high" || r.severity === "critical").length,
  };
}

// ---------- cockpit readiness ----------

export interface ComplianceReadiness {
  score: number;
  criticalWarnings: number;
  relevantAreas: number;
  addressedAreas: number;
  notStartedRelevant: number;
  label: string;
}

export function computeComplianceReadiness(deps: ComplianceDeps): ComplianceReadiness {
  const { areas } = deps;
  const relevant = areas.filter((a) => a.relevance === "relevant_now" || a.relevance === "relevant_later" || a.relevance === "needs_advisor");
  const addressed = relevant.filter((a) => a.status !== "not_started" && a.status !== "not_applicable");
  const notStartedRelevant = relevant.filter((a) => a.status === "not_started").length;
  const warnings = computeComplianceWarnings(deps);
  const criticalWarnings = warnings.filter((w) => w.severity === "critical").length;
  const base = relevant.length === 0 ? 0 : Math.round((addressed.length / relevant.length) * 100);
  const score = Math.max(0, Math.min(100, base - criticalWarnings * 15));
  const label = criticalWarnings > 0
    ? `${criticalWarnings} compliance warning(s) need attention (pre-check only).`
    : notStartedRelevant > 0
      ? `${notStartedRelevant} relevant compliance area(s) not started (pre-check only).`
      : "Compliance pre-check awareness in progress (pre-check only — not certified).";
  return { score, criticalWarnings, relevantAreas: relevant.length, addressedAreas: addressed.length, notStartedRelevant, label };
}

// ---------- advisor questions ----------

export interface AdvisorQuestion {
  areaName: string;
  question: string;
}

export interface AdvisorQuestionGroup {
  role: AdvisorRole;
  roleLabel: string;
  questions: AdvisorQuestion[];
}

export function buildAdvisorQuestions(areas: ComplianceArea[], risks: ComplianceRisk[]): AdvisorQuestionGroup[] {
  return ADVISOR_ROLES.map((role) => {
    const questions: AdvisorQuestion[] = [];
    for (const a of areas) {
      if (!a.advisorRoles.includes(role)) continue;
      for (const q of a.advisorQuestions) questions.push({ areaName: a.name, question: q });
    }
    for (const r of risks) {
      if (!r.advisorQuestion) continue;
      const roles = new Set<AdvisorRole>();
      for (const areaId of r.relatedAreaIds) {
        const a = areaById(areas, areaId);
        a?.advisorRoles.forEach((rr) => roles.add(rr));
      }
      if (roles.has(role)) questions.push({ areaName: `Risk: ${r.title}`, question: r.advisorQuestion });
    }
    return { role, roleLabel: ADVISOR_ROLE_LABEL[role], questions };
  }).filter((g) => g.questions.length > 0);
}

// ---------- factories ----------

export function newComplianceArea(existing: ComplianceArea[], patch: Partial<ComplianceArea> = {}): ComplianceArea {
  void existing;
  return {
    id: genId("cmp"),
    name: patch.name ?? "New compliance area",
    region: patch.region ?? "unknown",
    relevance: patch.relevance ?? "needs_advisor",
    description: patch.description ?? "",
    whyItMatters: patch.whyItMatters ?? "",
    currentScopeNotes: patch.currentScopeNotes ?? "",
    requiredEvidence: patch.requiredEvidence ?? [],
    linkedHardwareFeatures: patch.linkedHardwareFeatures ?? [],
    linkedRisks: patch.linkedRisks ?? [],
    status: patch.status ?? "not_started",
    advisorRoles: patch.advisorRoles ?? [],
    advisorQuestions: patch.advisorQuestions ?? [],
    notes: patch.notes ?? "",
  };
}

export function newComplianceChecklistItem(areaId: string, patch: Partial<ComplianceChecklistItem> = {}): ComplianceChecklistItem {
  return {
    id: genId("cmpc"),
    areaId,
    title: patch.title ?? "New checklist item",
    description: patch.description ?? "",
    priority: patch.priority ?? "awareness",
    status: patch.status ?? "open",
    evidence: patch.evidence ?? "",
    relatedArtifacts: patch.relatedArtifacts ?? [],
    notes: patch.notes ?? "",
  };
}

export function newComplianceRisk(existing: ComplianceRisk[], patch: Partial<ComplianceRisk> = {}): ComplianceRisk {
  void existing;
  const severity: ComplianceSeverity = patch.severity ?? "medium";
  return {
    id: genId("cmpr"),
    title: patch.title ?? "New compliance risk",
    description: patch.description ?? "",
    severity,
    relatedAreaIds: patch.relatedAreaIds ?? [],
    relatedBlockIds: patch.relatedBlockIds ?? [],
    mitigation: patch.mitigation ?? "",
    advisorQuestion: patch.advisorQuestion ?? "",
    status: patch.status ?? "open",
  };
}
