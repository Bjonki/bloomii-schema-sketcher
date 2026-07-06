import type { Project } from "@/types/schema";
import { exportBomCsv, exportPinMapCsv, exportProjectJson } from "@/lib/export";
import type { EdaComponentMapping, EdaScaffoldFile } from "./edaTypes";
import { EDA_DISCLAIMER, revStem } from "./edaTypes";
import { exportEdaNetlistCsv } from "./exportNetlist";
import { exportKicadExperimentalSchematic } from "./exportKicadExperimental";
import { computeEdaReadiness } from "./edaValidation";
import { buildPcbConstraints, exportPcbConstraintsBrief, exportPcbConstraintsMarkdown } from "@/lib/pcb";
import { buildDefaultTestPlan, exportTestPlanBrief } from "@/lib/testing";

/** The ten open items that must be resolved before a real KiCad schematic. */
const OPEN_ITEMS = [
  "Exact ESP32 module selection",
  "Exact USB-C connector footprint",
  "Exact regulator selection",
  "Exact temp/RH part/package",
  "Exact light sensor part/package",
  "Soil probe connector choice",
  "Debug header footprint",
  "Test point footprint",
  "Enclosure dimensions",
  "Antenna keepout",
];

/** README_KICAD_HANDOFF.md — the human-readable handoff checklist. */
export function exportKicadHandoffReadme(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const readiness = computeEdaReadiness(project, mappings);
  const L: string[] = [];
  L.push(`# KiCad Handoff Scaffold — ${project.projectName} (${project.revision})`);
  L.push("");
  L.push(`> **${EDA_DISCLAIMER}**`);
  L.push("");
  L.push("## What this is");
  L.push("");
  L.push("This is a **KiCad handoff scaffold, not a final KiCad design.** It packages the");
  L.push("architecture, candidate mappings, netlist and constraints so a qualified electronics");
  L.push("engineer can create and verify the real KiCad schematic. Nothing here is electrically");
  L.push("validated or manufacturing-ready.");
  L.push("");
  L.push("## What this is NOT");
  L.push("");
  L.push("- NOT a verified schematic or PCB.");
  L.push("- NOT electrically validated (no ERC has passed).");
  L.push("- NOT manufacturing-ready. Do not order boards from these files.");
  L.push("");
  L.push("## Export readiness (advisory, non-blocking)");
  L.push("");
  L.push(`- Mapping completeness: **${readiness.mappingCompleteness}%**`);
  L.push(`- SKiDL draft ready: ${readiness.skidlReady ? "yes" : "no"}`);
  L.push(`- KiCad scaffold ready: ${readiness.kicadScaffoldReady ? "yes" : "no"}`);
  L.push(`- Experimental KiCad schematic recommended: ${readiness.experimentalKicadReady ? "yes" : "no"}`);
  L.push(`- No critical electrical issues: ${readiness.hasNoCriticalValidationIssues ? "yes" : "no"}`);
  L.push("");
  L.push("## Open items before a real KiCad schematic");
  L.push("");
  OPEN_ITEMS.forEach((item, i) => L.push(`${i + 1}. ${item}`));
  L.push("");
  L.push("## Files in this scaffold");
  L.push("");
  L.push(`- \`README_KICAD_HANDOFF.md\` — this checklist`);
  L.push(`- \`${revStem(project)}.design.json\` — full re-importable project`);
  L.push(`- \`${revStem(project)}_netlist.csv\` — logical netlist`);
  L.push(`- \`${revStem(project)}_bom.csv\` — draft BOM (candidate parts)`);
  L.push(`- \`${revStem(project)}_pin_map.csv\` — firmware pin map`);
  L.push(`- \`${revStem(project)}_layout_constraints.md\` — layout/RF/thermal constraints`);
  L.push(`- \`${revStem(project)}_expert_review_questions.md\` — questions for the engineer`);
  L.push(`- \`${revStem(project)}.kicad_pro\` — placeholder project file (empty scaffold)`);
  L.push(`- \`${revStem(project)}.kicad_sch.experimental.txt\` — experimental schematic scaffold (may not open in KiCad)`);
  L.push("");
  L.push("## Required next step");
  L.push("");
  L.push("**A human electronics engineer must create and/or verify the final KiCad schematic,");
  L.push("run ERC, and complete a design review before any PCB is manufactured.**");
  L.push("");
  L.push("## PCB layout constraints (summary)");
  L.push("");
  L.push(exportPcbConstraintsBrief(project, buildPcbConstraints(project)));
  L.push("");
  L.push("See the full `*_layout_constraints.md` file in this scaffold for details.");
  L.push("");
  L.push("## Prototype test plan (summary)");
  L.push("");
  L.push(exportTestPlanBrief(buildDefaultTestPlan(project)));
  L.push("");
  return L.join("\n");
}

/** Layout / RF / thermal constraints as Markdown. */
/** Layout / RF / thermal constraints as Markdown (full PCB constraints document). */
export function exportLayoutConstraintsMd(project: Project): string {
  return exportPcbConstraintsMarkdown(project, buildPcbConstraints(project));
}

/** Expert review questions as Markdown. */
export function exportExpertReviewQuestionsMd(project: Project): string {
  const L: string[] = [];
  L.push(`# Expert Review Questions — ${project.projectName} (${project.revision})`);
  L.push("");
  L.push(`> ${EDA_DISCLAIMER}`);
  L.push("");
  L.push("Questions for the reviewing electronics engineer before a real KiCad schematic:");
  L.push("");
  project.reviewQuestions.forEach((q, i) => {
    const cat = q.category ? ` _(${q.category})_` : "";
    L.push(`${i + 1}. ${q.question}${cat}`);
  });
  L.push("");
  L.push("## Mapping-specific questions");
  L.push("");
  for (const item of OPEN_ITEMS) L.push(`- ${item}: confirmed part, symbol and footprint?`);
  L.push("");
  return L.join("\n");
}

/** Placeholder KiCad project file (clearly marked as an empty scaffold). */
function exportKicadProPlaceholder(project: Project): string {
  return JSON.stringify(
    {
      _bloomii_notice: "PLACEHOLDER KiCad project scaffold — not a real KiCad project. Create the project in KiCad.",
      _disclaimer: EDA_DISCLAIMER,
      board: { design_settings: {}, layers: [] },
      meta: { filename: `${revStem(project)}.kicad_pro`, version: 1 },
      project: { name: project.projectName, revision: project.revision },
      sheets: [],
    },
    null,
    2,
  );
}

/** Build the ordered list of virtual files in the KiCad handoff scaffold. */
export function exportKicadScaffoldFiles(
  project: Project,
  mappings: EdaComponentMapping[],
): EdaScaffoldFile[] {
  const stem = revStem(project);
  return [
    { name: "README_KICAD_HANDOFF.md", content: exportKicadHandoffReadme(project, mappings), mimeType: "text/markdown" },
    { name: `${stem}.design.json`, content: exportProjectJson(project), mimeType: "application/json" },
    { name: `${stem}_netlist.csv`, content: exportEdaNetlistCsv(project, mappings), mimeType: "text/csv" },
    { name: `${stem}_bom.csv`, content: exportBomCsv(project), mimeType: "text/csv" },
    { name: `${stem}_pin_map.csv`, content: exportPinMapCsv(project), mimeType: "text/csv" },
    { name: `${stem}_layout_constraints.md`, content: exportLayoutConstraintsMd(project), mimeType: "text/markdown" },
    { name: `${stem}_expert_review_questions.md`, content: exportExpertReviewQuestionsMd(project), mimeType: "text/markdown" },
    { name: `${stem}.kicad_pro`, content: exportKicadProPlaceholder(project), mimeType: "application/json", experimental: true },
    {
      name: `${stem}.kicad_sch.experimental.txt`,
      content: exportKicadExperimentalSchematic(project, mappings),
      mimeType: "text/plain",
      experimental: true,
    },
  ];
}

/**
 * Single-file bundle of the whole scaffold (no zip dependency). Files are
 * concatenated with clear delimiters so a human can split them out.
 */
export function exportKicadScaffoldBundle(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const files = exportKicadScaffoldFiles(project, mappings);
  const L: string[] = [];
  L.push("############################################################################");
  L.push(`# Bloomii KiCad Handoff Scaffold — ${project.projectName} (${project.revision})`);
  L.push(`# ${EDA_DISCLAIMER}`);
  L.push("#");
  L.push("# This single file bundles every scaffold artifact. Split each ===== FILE =====");
  L.push("# block into its own file before opening in KiCad or a text editor.");
  L.push("############################################################################");
  L.push("");
  for (const f of files) {
    L.push(`===== FILE: ${f.name}${f.experimental ? " (EXPERIMENTAL / PLACEHOLDER)" : ""} =====`);
    L.push("");
    L.push(f.content);
    L.push("");
    L.push(`===== END FILE: ${f.name} =====`);
    L.push("");
  }
  return L.join("\n");
}

/** A polished handoff prompt an engineer can paste to a reviewer/assistant. */
export function exportKicadHandoffPrompt(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const readiness = computeEdaReadiness(project, mappings);
  const unmapped = mappings.filter((m) => m.mappingConfidence === "unmapped").map((m) => m.role);
  const L: string[] = [];
  L.push("You are a senior electronics engineer reviewing a greenhouse IoT device before we");
  L.push("create the real KiCad schematic. This is an architecture handoff, NOT a verified design.");
  L.push("");
  L.push(`Product: ${project.productName} (${project.revision}).`);
  L.push("Core: USB-C power, ESP32-class module, 3.3V regulator, I2C temp/RH + light sensors,");
  L.push("external capacitive soil probe with protected analog input, status LED, pair/reset");
  L.push("button, UART debug header, test points. No camera/pH/EC/CO2/automation/mains in MVP.");
  L.push("");
  L.push(`Mapping completeness: ${readiness.mappingCompleteness}%.`);
  if (unmapped.length) L.push(`Still unmapped: ${unmapped.join(", ")}.`);
  L.push("");
  L.push("Please:");
  L.push("1. Confirm or correct the ESP32 module choice, pinout, antenna keepout and strapping pins.");
  L.push("2. Select exact USB-C connector footprint (with CC pull-downs) and the 3.3V regulator.");
  L.push("3. Confirm temp/RH + light sensor parts/packages and I2C pull-ups.");
  L.push("4. Verify the soil analog protection/filter and that the ADC pin is ADC1-capable.");
  L.push("5. Choose the soil probe connector, debug header and test-point footprints.");
  L.push("6. Flag anything that would block a small pilot PCB run.");
  L.push("");
  L.push("Remember: nothing provided is electrically validated. A human must verify the final");
  L.push("KiCad schematic and run ERC before any PCB is manufactured.");
  L.push("");
  return L.join("\n");
}
