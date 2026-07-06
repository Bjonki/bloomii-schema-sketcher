import type { Project } from "@/types/schema";
import { toCsv } from "@/lib/export/exportTypes";
import type { PcbBoardConfig, PcbConstraint, PcbConstraintCategory } from "./pcbTypes";
import { CATEGORY_LABEL, ENCLOSURE_LABEL, PCB_DISCLAIMER, PRIORITY_LABEL, SIDE_LABEL, STATUS_LABEL } from "./pcbTypes";
import { buildPcbConstraints, validatePcbConstraints } from "./pcbConstraintEngine";
import { DEFAULT_PCB_BOARD } from "./defaultPcbConstraints";

function appliesTo(project: Project, c: PcbConstraint): string {
  const blocks = c.appliesToBlockIds.map((id) => project.blocks.find((b) => b.id === id)?.name ?? id);
  const parts = [...blocks, ...c.appliesToNets];
  return parts.length ? parts.join(", ") : "Whole board";
}

function section(L: string[], project: Project, constraints: PcbConstraint[], cats: PcbConstraintCategory[]): void {
  const items = constraints.filter((c) => cats.includes(c.category));
  if (items.length === 0) {
    L.push("_None._", "");
    return;
  }
  for (const c of items) {
    L.push(`### ${c.title} \`${c.priority}\` \`${c.severity}\` — ${STATUS_LABEL[c.status]}`);
    L.push(`- **Applies to:** ${appliesTo(project, c)}`);
    L.push(`- **Why:** ${c.rationale}`);
    for (const g of c.implementationGuidance) L.push(`- ${g}`);
    if (c.verificationMethod.length) L.push(`- **Verify:** ${c.verificationMethod.join("; ")}`);
    if (c.notes.trim()) L.push(`- **Notes:** ${c.notes}`);
    L.push("");
  }
}

/** Full PCB Layout Constraints markdown document (14 sections). */
export function exportPcbConstraintsMarkdown(
  project: Project,
  constraints: PcbConstraint[] = buildPcbConstraints(project),
  board: PcbBoardConfig = DEFAULT_PCB_BOARD,
): string {
  const L: string[] = [];
  L.push(`# Bloomii PCB Layout Constraints ${project.revision}`, "");

  // 1. Disclaimer
  L.push("## 1. Disclaimer", "", `> ${PCB_DISCLAIMER}`, "");

  // 2. Product context
  L.push("## 2. Product context", "");
  L.push(`- **Product:** ${project.productName} (${project.revision})`);
  L.push(`- **Environment:** ${project.operatingEnvironment}`);
  L.push(`- **Stage:** ${project.lifecycleStage}`);
  L.push(`- **Board concept:** ${board.widthMm}×${board.heightMm} mm, enclosure: ${ENCLOSURE_LABEL[board.enclosureConcept]}`);
  L.push("");

  // 3. Board zoning
  L.push("## 3. Board zoning", "");
  L.push(`- USB / Power → ${SIDE_LABEL[board.usbPortSide]} edge`);
  L.push(`- MCU / Antenna → ${SIDE_LABEL[board.antennaEdgeSide]} edge (keepout)`);
  L.push(`- Sensor Exposure → ${SIDE_LABEL[board.sensorExposureSide]} side`);
  L.push(`- Soil Probe / Analog → ${SIDE_LABEL[board.soilCableExitSide]} (cable exit)`);
  L.push(`- Debug / Test → ${SIDE_LABEL[board.debugAccessSide]} side`);
  L.push(`- Mechanical / Mounting → centre / corners`);
  L.push("");

  // 4. Critical constraints
  L.push("## 4. Critical constraints", "");
  const critical = constraints.filter((c) => c.severity === "critical");
  if (critical.length === 0) L.push("_None flagged critical._", "");
  else section(L, project, critical, [
    "board_outline", "power", "rf_antenna", "sensor_placement", "analog", "digital", "connector", "debug", "test_points", "mechanical", "environmental", "enclosure", "manufacturability", "compliance_future",
  ]);

  // 5–12 by category family
  L.push("## 5. Power constraints", "");
  section(L, project, constraints, ["power"]);
  L.push("## 6. RF / antenna constraints", "");
  section(L, project, constraints, ["rf_antenna"]);
  L.push("## 7. Sensor placement constraints", "");
  section(L, project, constraints, ["sensor_placement"]);
  L.push("## 8. Soil probe / analog constraints", "");
  section(L, project, constraints, ["analog"]);
  L.push("## 9. Connector / mechanical constraints", "");
  section(L, project, constraints, ["connector", "mechanical"]);
  L.push("## 10. Debug / test constraints", "");
  section(L, project, constraints, ["debug", "test_points", "digital"]);
  L.push("## 11. Environmental constraints", "");
  section(L, project, constraints, ["environmental", "enclosure"]);
  L.push("## 12. Manufacturability notes", "");
  section(L, project, constraints, ["manufacturability", "board_outline", "compliance_future"]);

  // 13. Open questions for the PCB designer
  L.push("## 13. Open questions for PCB designer", "");
  const open = constraints.filter((c) => c.status === "open" || c.status === "needs_expert_review");
  if (open.length === 0) L.push("_All constraints accepted._");
  else for (const c of open) L.push(`- **${c.title}** (${STATUS_LABEL[c.status]}) — ${c.verificationMethod[0] ?? "confirm approach"}?`);
  L.push("");

  // 14. Layout review checklist
  L.push("## 14. Layout review checklist", "");
  const issues = validatePcbConstraints(constraints, board);
  for (const c of constraints.filter((x) => x.priority === "must")) {
    L.push(`- [ ] ${c.title} — ${c.verificationMethod[0] ?? "reviewed"}`);
  }
  if (issues.length) {
    L.push("", "**Completeness warnings:**");
    for (const i of issues) L.push(`- ${i.message} ${i.recommendation}`);
  }
  L.push("");
  L.push("---", "", `_${PCB_DISCLAIMER}_`, "");
  return L.join("\n");
}

/** CSV export of the constraints. */
export function exportPcbConstraintsCsv(project: Project, constraints: PcbConstraint[] = buildPcbConstraints(project)): string {
  const header = `# ${PCB_DISCLAIMER}`;
  const csv = toCsv(
    ["ID", "Category", "Priority", "Title", "Applies To", "Guidance", "Verification", "Status"],
    constraints.map((c) => [
      c.id,
      CATEGORY_LABEL[c.category],
      PRIORITY_LABEL[c.priority],
      c.title,
      appliesTo(project, c),
      c.implementationGuidance.join(" | "),
      c.verificationMethod.join(" | "),
      STATUS_LABEL[c.status],
    ]),
  );
  return `${header}\r\n${csv}`;
}

/** Compact section for embedding in the review pack / KiCad README / PCB prompt. */
export function exportPcbConstraintsBrief(
  project: Project,
  constraints: PcbConstraint[] = buildPcbConstraints(project),
): string {
  const L: string[] = [];
  const must = constraints.filter((c) => c.priority === "must");
  L.push("**Top PCB layout constraints (must):**");
  for (const c of must) L.push(`- ${c.title} — ${c.implementationGuidance[0] ?? c.description}`);
  const review = constraints.filter((c) => c.status === "needs_expert_review");
  if (review.length) {
    L.push("", "**Needs expert review:**");
    for (const c of review) L.push(`- ${c.title}`);
  }
  return L.join("\n");
}
