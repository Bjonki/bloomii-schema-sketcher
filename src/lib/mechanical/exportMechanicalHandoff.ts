import type { Project } from "@/types/schema";
import { toCsv } from "@/lib/export/exportTypes";
import {
  CONCEPT_STAGE_LABEL,
  IP_TARGET_LABEL,
  MECHANICAL_CATEGORY_LABEL,
  MECHANICAL_DISCLAIMER,
  MECHANICAL_STATUS_LABEL,
  MOUNTING_STYLE_LABEL,
  SIDE_LABEL,
  type EnclosureConcept,
  type EnclosureZone,
  type MechanicalConstraint,
} from "./mechanicalTypes";
import { computeEnclosureZones, sortConstraints, validateMechanical } from "./mechanicalConstraintEngine";

/**
 * Mechanical / enclosure exports.
 *
 * 1. mechanical_requirements.md
 * 2. pcb_enclosure_interface.md
 * 3. industrial_designer_handoff.md
 * 4. enclosure_test_checklist.md
 * 5. mechanical_constraints.csv
 * 6. enclosure_zone_diagram.svg
 */

function conceptLines(concept: EnclosureConcept): string[] {
  return [
    `- **Name:** ${concept.name}`,
    `- **Stage:** ${CONCEPT_STAGE_LABEL[concept.conceptStage]} · **Mounting:** ${MOUNTING_STYLE_LABEL[concept.mountingStyle]} · **IP intent:** ${IP_TARGET_LABEL[concept.ipTarget]}`,
    `- **Material:** ${concept.materialAssumption}`,
    `- **Board:** ${concept.dimensions.widthMm} × ${concept.dimensions.heightMm} × ${concept.dimensions.depthMm} mm — ${concept.boardMounting}`,
    `- **Sides:** USB ${SIDE_LABEL[concept.usbSide]} · soil cable ${SIDE_LABEL[concept.soilCableExitSide]} · antenna ${SIDE_LABEL[concept.antennaSide]} · sensor ${SIDE_LABEL[concept.sensorExposureSide]} · debug ${SIDE_LABEL[concept.debugAccessSide]}`,
  ];
}

// ---------- 1. mechanical_requirements.md ----------

export function exportMechanicalRequirements(concept: EnclosureConcept, constraints: MechanicalConstraint[]): string {
  const L: string[] = [];
  L.push("# Bloomii Mechanical / Enclosure Requirements");
  L.push("");
  L.push(`> ${MECHANICAL_DISCLAIMER}`);
  L.push("");
  L.push("## Enclosure concept");
  L.push(...conceptLines(concept));
  L.push("");
  L.push("## Constraints");
  for (const c of sortConstraints(constraints)) {
    L.push(`### ${c.title} — ${c.priority.toUpperCase()} (${MECHANICAL_CATEGORY_LABEL[c.category]})`);
    L.push(`- **Status:** ${MECHANICAL_STATUS_LABEL[c.status]}`);
    L.push(`- **Description:** ${c.description}`);
    L.push(`- **Rationale:** ${c.rationale}`);
    if (c.designGuidance.length) {
      L.push("- **Design guidance:**");
      for (const g of c.designGuidance) L.push(`  - ${g}`);
    }
    if (c.verificationMethod.length) L.push(`- **Verification:** ${c.verificationMethod.join("; ")}`);
    if (c.relatedPcbConstraintIds.length) L.push(`- **PCB constraints:** ${c.relatedPcbConstraintIds.join(", ")}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 2. pcb_enclosure_interface.md ----------

export function exportPcbEnclosureInterface(concept: EnclosureConcept, constraints: MechanicalConstraint[]): string {
  const L: string[] = [];
  L.push("# Bloomii PCB ↔ Enclosure Interface");
  L.push("");
  L.push(`> ${MECHANICAL_DISCLAIMER}`);
  L.push("");
  L.push(...conceptLines(concept));
  L.push("");
  L.push("## Interface constraints (mechanical ↔ PCB)");
  L.push("");
  L.push("| Mechanical constraint | Category | Priority | PCB constraints | Blocks |");
  L.push("| --- | --- | --- | --- | --- |");
  for (const c of sortConstraints(constraints)) {
    if (c.relatedPcbConstraintIds.length === 0 && c.relatedBlockIds.length === 0) continue;
    L.push(`| ${c.title} | ${MECHANICAL_CATEGORY_LABEL[c.category]} | ${c.priority} | ${c.relatedPcbConstraintIds.join(", ") || "—"} | ${c.relatedBlockIds.join(", ") || "—"} |`);
  }
  L.push("");
  L.push("## Board-edge summary");
  L.push(`- USB opening on the **${SIDE_LABEL[concept.usbSide]}** side; soil cable exit on the **${SIDE_LABEL[concept.soilCableExitSide]}** side.`);
  L.push(`- Antenna edge on the **${SIDE_LABEL[concept.antennaSide]}** side — keep copper/metal/wet cables clear.`);
  L.push(`- Temp/RH sensor exposure toward the **${SIDE_LABEL[concept.sensorExposureSide]}** side; debug access on the **${SIDE_LABEL[concept.debugAccessSide]}** side.`);
  L.push("");
  return L.join("\n");
}

// ---------- 3. industrial_designer_handoff.md ----------

export function exportIndustrialDesignerHandoff(concept: EnclosureConcept, constraints: MechanicalConstraint[], project: Project): string {
  const L: string[] = [];
  const byCat = (cats: string[]) => sortConstraints(constraints.filter((c) => cats.includes(c.category)));
  const bullets = (cats: string[]) => {
    const items = byCat(cats);
    if (items.length === 0) return ["_None captured._"];
    return items.flatMap((c) => [`- **${c.title}** (${c.priority}): ${c.description}`, ...c.designGuidance.map((g) => `  - ${g}`)]);
  };

  L.push("# Bloomii MVP Enclosure / Mechanical Handoff");
  L.push("");
  L.push(`> ${MECHANICAL_DISCLAIMER}`);
  L.push("");
  L.push("## Product context");
  L.push(project.productContext || "USB-powered smart greenhouse monitor MVP main device.");
  L.push("");
  L.push("## Prototype / pilot stage");
  L.push(`- ${CONCEPT_STAGE_LABEL[concept.conceptStage]} · Mounting ${MOUNTING_STYLE_LABEL[concept.mountingStyle]} · IP intent ${IP_TARGET_LABEL[concept.ipTarget]}`);
  L.push(`- Material: ${concept.materialAssumption}`);
  L.push("");
  L.push("## Hardware blocks that constrain the enclosure");
  const constrainingBlocks = [...new Set(constraints.flatMap((c) => c.relatedBlockIds))];
  const blockName = (id: string) => project.blocks.find((b) => b.id === id)?.name ?? id;
  L.push(constrainingBlocks.length ? constrainingBlocks.map((b) => `- ${blockName(b)}`).join("\n") : "_None linked._");
  L.push("");
  L.push("## Sensor airflow requirements");
  L.push(...bullets(["temp_humidity_airflow", "light_window"]));
  L.push("");
  L.push("## Moisture / splash constraints");
  L.push(...bullets(["splash_protection", "condensation_path"]));
  L.push("");
  L.push("## USB and cable access");
  L.push(...bullets(["usb_access", "soil_cable_exit", "strain_relief"]));
  L.push("");
  L.push("## Antenna constraints");
  L.push(...bullets(["antenna_clearance"]));
  L.push("");
  L.push("## Button / LED / label / debug access");
  L.push(...bullets(["button_access", "led_visibility", "qr_label", "debug_access"]));
  L.push("");
  L.push("## Mounting assumptions");
  L.push(...bullets(["mounting", "serviceability", "seasonal_storage", "material_uv"]));
  L.push("");
  L.push("## Open mechanical questions");
  const warnings = validateMechanical(concept, constraints, project);
  L.push(warnings.length ? warnings.map((wn) => `- ${wn.message} → ${wn.recommendation}`).join("\n") : "_No open validation warnings._");
  if (concept.mountingStyle === "unknown") L.push("- Mounting style is not yet decided — this drives orientation, USB side and antenna placement.");
  L.push("");
  L.push("## Tests required before pilot");
  const tests = [...new Set(constraints.flatMap((c) => c.verificationMethod))];
  L.push(tests.map((t) => `- ${t}`).join("\n"));
  L.push("");
  return L.join("\n");
}

// ---------- 4. enclosure_test_checklist.md ----------

export function exportEnclosureTestChecklist(constraints: MechanicalConstraint[]): string {
  const L: string[] = [];
  L.push("# Enclosure Test Checklist");
  L.push("");
  L.push(`> ${MECHANICAL_DISCLAIMER}`);
  L.push("");
  for (const c of sortConstraints(constraints)) {
    if (c.verificationMethod.length === 0) continue;
    L.push(`## ${c.title}`);
    for (const v of c.verificationMethod) L.push(`- [ ] ${v}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 5. mechanical_constraints.csv ----------

export function exportMechanicalConstraintsCsv(constraints: MechanicalConstraint[]): string {
  const headers = ["Title", "Category", "Priority", "Severity", "Status", "Description", "Design guidance", "Verification", "PCB constraints", "Blocks", "FMEA", "Tests"];
  const rows = sortConstraints(constraints).map((c) => [
    c.title,
    MECHANICAL_CATEGORY_LABEL[c.category],
    c.priority,
    c.severity,
    MECHANICAL_STATUS_LABEL[c.status],
    c.description,
    c.designGuidance.join("; "),
    c.verificationMethod.join("; "),
    c.relatedPcbConstraintIds.join("; ") || "—",
    c.relatedBlockIds.join("; ") || "—",
    c.relatedFmeaItemIds.join("; ") || "—",
    c.relatedTestCaseIds.join("; ") || "—",
  ]);
  return toCsv(headers, rows);
}

// ---------- 6. enclosure_zone_diagram.svg ----------

const ZONE_FILL: Record<EnclosureZone["tone"], string> = {
  board: "#f8fafc",
  usb: "#bae6fd",
  soil: "#fed7aa",
  antenna: "#fecaca",
  sensor: "#bbf7d0",
  light: "#fef08a",
  debug: "#e9d5ff",
  label: "#e2e8f0",
  mount: "#94a3b8",
  caution: "#fca5a5",
};

export function buildEnclosureZoneSvg(concept: EnclosureConcept): string {
  const zones = computeEnclosureZones(concept);
  const parts: string[] = [];
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="640" height="640" font-family="sans-serif">');
  parts.push('<rect x="0" y="0" width="100" height="100" fill="#ffffff"/>');
  for (const z of zones) {
    const stroke = z.tone === "board" ? "#334155" : z.caution ? "#dc2626" : "#64748b";
    const dash = z.tone === "antenna" || z.caution ? ' stroke-dasharray="1.5,1"' : "";
    parts.push(`<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${ZONE_FILL[z.tone]}" stroke="${stroke}" stroke-width="0.4"${dash} rx="1"/>`);
    if (z.label) parts.push(`<text x="${z.x + z.w / 2}" y="${z.y + z.h / 2 + 1}" font-size="2.1" text-anchor="middle" fill="#334155">${z.label}</text>`);
  }
  parts.push(`<text x="50" y="6" font-size="3" text-anchor="middle" fill="#0f172a">${concept.name} — zone concept</text>`);
  parts.push('<text x="50" y="96" font-size="2" text-anchor="middle" fill="#94a3b8">Simplified concept — not a mechanical drawing or CAD.</text>');
  parts.push("</svg>");
  return parts.join("\n");
}
