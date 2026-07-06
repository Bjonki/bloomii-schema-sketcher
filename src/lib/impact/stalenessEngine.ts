import type { CockpitInput } from "@/lib/cockpit";
import { currentRevision } from "@/lib/revisions";
import type { StaleArtifact, StaleRecommendedAction, ImpactSeverity } from "./impactTypes";

/**
 * Detect export/generated artifacts that are likely stale after design changes.
 * Deterministic: driven by change signals in the project state, not timestamps.
 */

interface GeneratedArtifact {
  id: string;
  title: string;
  type: string;
  triggers: StaleSignal[];
  severity: ImpactSeverity;
}

type StaleSignal =
  | "any_change"
  | "block_or_net"
  | "pin"
  | "component"
  | "firmware"
  | "telemetry"
  | "pcb_or_constraint"
  | "requirement_or_test"
  | "fmea"
  | "no_release_notes";

const GENERATED: GeneratedArtifact[] = [
  { id: "hardware_review_pack.md", title: "Hardware review pack", type: "export", triggers: ["any_change"], severity: "medium" },
  { id: "schematic_sketch.svg", title: "Schematic sketch (SVG)", type: "export", triggers: ["block_or_net", "pin"], severity: "medium" },
  { id: "requirements_traceability_matrix.md", title: "Requirements traceability matrix", type: "export", triggers: ["requirement_or_test"], severity: "medium" },
  { id: "component_mapping_report.md", title: "Component mapping report", type: "export", triggers: ["component"], severity: "medium" },
  { id: "skidl_draft.py", title: "SKiDL draft", type: "export", triggers: ["component", "pin", "block_or_net"], severity: "high" },
  { id: "kicad_handoff_readme.md", title: "KiCad handoff readme", type: "export", triggers: ["component", "pin"], severity: "medium" },
  { id: "pcb_layout_constraints.md", title: "PCB layout constraints", type: "export", triggers: ["pcb_or_constraint"], severity: "high" },
  { id: "firmware_skeleton", title: "Firmware skeleton", type: "export", triggers: ["firmware", "pin"], severity: "high" },
  { id: "telemetry_contract.md", title: "Telemetry contract", type: "export", triggers: ["telemetry"], severity: "high" },
  { id: "prototype_test_plan.md", title: "Prototype test plan", type: "export", triggers: ["requirement_or_test"], severity: "medium" },
  { id: "hardware_fmea.md", title: "Hardware FMEA", type: "export", triggers: ["fmea"], severity: "medium" },
  { id: "current_revision_release_notes.md", title: "Current revision release notes", type: "export", triggers: ["no_release_notes"], severity: "medium" },
  { id: "pilot_manufacturing_pack.md", title: "Pilot manufacturing pack", type: "export", triggers: ["any_change"], severity: "high" },
];

const REGEN: StaleRecommendedAction = "regenerate";

function computeSignals(input: CockpitInput): Set<StaleSignal> {
  const s = new Set<StaleSignal>();
  const changes = input.hardwareChanges;
  const rev = currentRevision(input.revisions, input.currentRevisionId);

  // Only unverified / in-flight changes make artifacts stale.
  const active = changes.filter((c) => c.verificationStatus === "not_verified" || c.verificationStatus === "failed" || c.status === "proposed" || c.status === "accepted" || c.status === "implemented");
  if (active.length === 0 && changes.length === 0) {
    // No changes at all — nothing generated is stale, but check missing release notes only if changes exist.
    return s;
  }
  if (active.length > 0) s.add("any_change");

  const has = (kw: RegExp) => active.some((c) => kw.test(String(c.changeType)) || c.affectedArtifactTypes.some((t) => kw.test(String(t))));
  if (has(/block|net|added|removed/)) s.add("block_or_net");
  if (has(/pin/)) s.add("pin");
  if (has(/component|footprint|bom/)) s.add("component");
  if (has(/firmware/)) s.add("firmware");
  if (has(/telemetry/)) s.add("telemetry");
  if (has(/pcb|constraint/)) s.add("pcb_or_constraint");
  if (has(/requirement|test/)) s.add("requirement_or_test");
  if (has(/risk|fmea|mitigation/)) s.add("fmea");

  // FMEA mitigations implemented but not linked to a revision → FMEA export stale.
  if (input.fmeaItems.some((f) => (f.mitigationStatus === "implemented" || f.mitigationStatus === "verified") && f.linkedRevisionIds.length === 0)) s.add("fmea");

  // Accepted expert feedback that hasn't been captured in release notes.
  if (input.expertFeedbackItems.some((f) => f.status === "accepted" || f.status === "implemented")) s.add("any_change");

  if (active.length > 0 && rev && rev.releaseNotes.trim() === "") s.add("no_release_notes");

  return s;
}

export function detectStaleArtifacts(input: CockpitInput): StaleArtifact[] {
  const signals = computeSignals(input);
  if (signals.size === 0) return [];
  const rev = currentRevision(input.revisions, input.currentRevisionId);
  const currentRevisionId = rev?.revisionCode ?? input.project.revision;

  const out: StaleArtifact[] = [];
  for (const g of GENERATED) {
    const trigger = g.triggers.find((t) => signals.has(t));
    if (!trigger) continue;
    out.push({
      id: `stale_${g.id}`,
      artifactType: g.type,
      artifactId: g.id,
      title: g.title,
      generatedFromRevisionId: "",
      currentRevisionId,
      staleReason: staleReasonFor(trigger),
      recommendedAction: REGEN,
      severity: g.severity,
    });
  }
  return out;
}

function staleReasonFor(signal: StaleSignal): string {
  switch (signal) {
    case "pin": return "A pin/pin-map change has not been re-reflected here.";
    case "component": return "A component/footprint change has not been re-reflected here.";
    case "firmware": return "A firmware change has not been re-reflected here.";
    case "telemetry": return "A telemetry-contract change has not been re-reflected here.";
    case "pcb_or_constraint": return "A PCB/constraint change has not been re-reflected here.";
    case "requirement_or_test": return "A requirement/test change has not been re-reflected here.";
    case "block_or_net": return "An architecture/net change has not been re-reflected here.";
    case "fmea": return "An FMEA mitigation change is not reflected here.";
    case "no_release_notes": return "Unverified changes exist but the release notes are empty.";
    default: return "An unverified design change may have made this artifact stale.";
  }
}
