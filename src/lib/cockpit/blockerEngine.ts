import { mappingForBlock } from "@/lib/components";
import { unresolvedCriticalFeedback } from "@/lib/expertReview";
import { computeBringupReadiness } from "@/lib/bringup";
import { deriveComplianceSignals } from "@/lib/compliance";
import {
  CATEGORY_SECTION,
  OVERALL_CATEGORY_IDS,
  type BlockerSeverity,
  type EngineeringBlocker,
  type EngineeringReadinessCategory,
} from "./cockpitTypes";
import type { CockpitInput } from "./engineeringReadinessEngine";

function severityOf(message: string): BlockerSeverity {
  if (/critical|forbidden|not verified|not covered|mains|relay|battery|unresolved/i.test(message)) return "critical";
  if (/missing|no regulator|no test|airflow|antenna|unmapped/i.test(message)) return "high";
  return "medium";
}

/**
 * Aggregate blocking issues across every module. Blockers are the concrete
 * reasons a stage (expert review / PCB prep / prototype / pilot) is not ready.
 */
export function computeEngineeringBlockers(
  categories: EngineeringReadinessCategory[],
  input: CockpitInput,
): EngineeringBlocker[] {
  const out: EngineeringBlocker[] = [];
  const seen = new Set<string>();
  const push = (b: Omit<EngineeringBlocker, "id">) => {
    const key = b.message.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ id: `blk_${out.length}`, ...b });
  };

  // 1. Category-level blockers (skip the overall roll-ups to avoid double counting).
  for (const c of categories) {
    if (OVERALL_CATEGORY_IDS.includes(c.id)) continue;
    for (const message of c.blockers) {
      push({
        title: c.title,
        message,
        section: c.linkedSection,
        category: c.id,
        severity: severityOf(message),
        recommendation: c.nextActions[0] ?? "Resolve in the linked section.",
      });
    }
  }

  // 2. Specific cross-module blockers.
  const esp32 = mappingForBlock(input.componentMappings, "esp32");
  const esp32Selected = !!esp32?.selectedEntryId || !!esp32?.manualOverride?.trim();
  if (!esp32Selected) {
    push({ title: "Component Mapping", message: "ESP32 module is unmapped or not selected.", section: CATEGORY_SECTION.component_mapping, category: "component_mapping", severity: "high", recommendation: "Select an exact ESP32-class module or assign it to an engineer." });
  }

  for (const item of unresolvedCriticalFeedback(input.expertFeedbackItems).slice(0, 5)) {
    push({ title: "Expert Feedback", message: `Unresolved critical expert feedback: ${item.title}.`, section: CATEGORY_SECTION.expert_feedback, category: "expert_feedback", severity: "critical", recommendation: "Resolve, defer with rationale, or accept the risk." });
  }

  // 3. Pilot pack exists but first board bring-up not passed.
  const br = computeBringupReadiness(input.prototypeDevices, input.bringupRuns, input.bringupIssues);
  const pilotStarted = input.pilotPack.requiredInputs?.some((r) => r.provided) ?? false;
  if (pilotStarted && br.greenhouseReady === 0 && br.pilotReady === 0) {
    push({ title: "Pilot Pack", message: "Pilot pack exists but no board has passed bring-up yet.", section: CATEGORY_SECTION.pilot_pack, category: "pilot_pack", severity: "high", recommendation: "Do not create a pilot batch until the first boards pass bring-up." });
  }

  // 4. Light sensor included but optical exposure unresolved.
  const lightBlock = input.project.blocks.find((b) => /light/i.test(`${b.id} ${b.name}`) && b.status !== "excluded");
  const opticalPlanned = input.mechanicalConstraints.some((c) => /optical|light|lux|photodiode/i.test(`${c.title} ${c.description}`));
  if (lightBlock && !opticalPlanned) {
    push({ title: "Mechanical / Enclosure", message: "Light sensor included but optical exposure/window is unresolved.", section: CATEGORY_SECTION.mechanical_enclosure, category: "mechanical_enclosure", severity: "high", recommendation: "Add an enclosure optical-exposure plan for the light sensor." });
  }

  // 5. Battery charger added despite USB-first MVP decision.
  const signals = deriveComplianceSignals({
    blocks: input.project.blocks.map((b) => ({ id: b.id, name: b.name, category: b.category, status: b.status })),
    ipTarget: input.enclosureConcept.ipTarget,
    materialAssumption: input.enclosureConcept.materialAssumption,
    powerAdapterSupplied: false,
    pilotOrCommercialIntent: true,
  });
  if (signals.hasBatteryCharger) {
    push({ title: "Compliance Pre-Check", message: "Battery charger added despite the USB-first MVP decision — battery compliance path missing.", section: CATEGORY_SECTION.compliance_precheck, category: "compliance_precheck", severity: "critical", recommendation: "Confirm the battery decision and open the battery safety/shipping/compliance tasks, or remove the charger." });
  }
  if (signals.hasMainsOrRelay) {
    push({ title: "Compliance Pre-Check", message: "Mains/relay switching added — outside the USB low-voltage scope.", section: CATEGORY_SECTION.compliance_precheck, category: "compliance_precheck", severity: "critical", recommendation: "Confirm intent and get qualified electrical-safety advice, or remove the mains/relay block." });
  }

  const rank: Record<BlockerSeverity, number> = { critical: 0, high: 1, medium: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
