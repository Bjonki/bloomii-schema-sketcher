import type { Project } from "@/types/schema";
import { toCsv } from "@/lib/export/exportTypes";
import type {
  ComponentIssue,
  ComponentLibraryEntry,
  ComponentMapping,
  ComponentMappingSummary,
} from "./componentTypes";
import { COMPONENT_DISCLAIMER, MATURITY_LABEL, SELECTION_STATUS_LABEL, isConcreteFootprint } from "./componentTypes";
import {
  CRITICAL_COMPONENT_BLOCKS,
  entryById,
  mappingForBlock,
} from "./componentMappingEngine";

function blockName(project: Project, id: string): string {
  return project.blocks.find((b) => b.id === id)?.name ?? id;
}

function selectedEntry(
  library: ComponentLibraryEntry[],
  mapping: ComponentMapping,
): ComponentLibraryEntry | undefined {
  return entryById(library, mapping.selectedEntryId);
}

function hasConcreteFootprint(entry?: ComponentLibraryEntry, manualOverride?: string): boolean {
  if (manualOverride && manualOverride.trim().length > 0) return true;
  if (!entry) return false;
  return entry.kicadFootprintCandidates.some((f) => isConcreteFootprint(f));
}

function blockPresent(project: Project, blockId: string): boolean {
  return project.blocks.some((b) => b.id === blockId && b.status !== "excluded");
}

function blockOptional(project: Project, blockId: string): boolean {
  const b = project.blocks.find((x) => x.id === blockId);
  return !b || b.status === "optional" || b.status === "deferred";
}

/**
 * Evaluate the component selection rules. Never blocks anything — produces
 * advisory issues used by the readiness cards + copilot.
 */
export function evaluateComponentReadiness(
  project: Project,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): ComponentIssue[] {
  const issues: ComponentIssue[] = [];
  const push = (
    id: string,
    severity: ComponentIssue["severity"],
    blockId: string,
    role: string,
    message: string,
    recommendation: string,
    stage: ComponentIssue["stage"],
  ) => {
    issues.push({ id, severity, blockId, role, message, recommendation, stage });
  };

  for (const m of mappings) {
    if (!blockPresent(project, m.blockId)) continue;
    const entry = selectedEntry(library, m);
    const hasSelection = !!entry || !!(m.manualOverride && m.manualOverride.trim());

    // exactPartRequiredBeforePcb with no selection → warning
    const requiresExact = m.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb);
    if (requiresExact && !hasSelection) {
      push("exact_part_missing", "warning", m.blockId, m.componentRole, `${m.componentRole} needs an exact part but none is selected.`, "Select a candidate and confirm the exact part before PCB.", "pcb");
    }

    // prototype-only selected → warning (risky for pilot pack)
    if (entry && entry.maturity === "prototype_only") {
      push("prototype_only_selected", "warning", m.blockId, m.componentRole, `${entry.displayName} is prototype-only but selected.`, "Replace with a pilot/commercial candidate before a pilot pack.", "pilot");
    }

    // environmental concern & no validation test linked → warning
    if (entry && entry.environmentalConcerns.length > 0 && entry.validationTests.length === 0) {
      push("env_no_validation", "warning", m.blockId, m.componentRole, `${entry.displayName} has environmental concerns but no validation test.`, "Add a validation test for the greenhouse environmental risk.", "general");
    }
  }

  // Block-specific readiness rules
  const usb = mappingForBlock(mappings, "usb_power");
  if (usb && blockPresent(project, "usb_power")) {
    const entry = selectedEntry(library, usb);
    if (!hasConcreteFootprint(entry, usb.manualOverride)) {
      push("usbc_no_footprint", "error", "usb_power", usb.componentRole, "USB-C connector has no exact footprint.", "Select the exact USB-C footprint — required for KiCad readiness.", "kicad");
    }
  }

  const esp = mappingForBlock(mappings, "esp32");
  if (esp && blockPresent(project, "esp32") && !esp.selectedEntryId && !esp.manualOverride?.trim()) {
    push("esp32_unselected", "error", "esp32", esp.componentRole, "ESP32 module is unselected.", "Select the ESP32 module — required for PCB readiness.", "pcb");
  }

  const reg = mappingForBlock(mappings, "regulator");
  if (reg && blockPresent(project, "regulator") && !reg.selectedEntryId && !reg.manualOverride?.trim()) {
    push("regulator_unselected", "error", "regulator", reg.componentRole, "3.3V regulator is unselected.", "Select the regulator — required for schematic readiness.", "schematic");
  }

  const temp = mappingForBlock(mappings, "temp_humidity");
  if (temp && blockPresent(project, "temp_humidity")) {
    const entry = selectedEntry(library, temp);
    if (!entry) {
      push("temp_rh_unselected", "warning", "temp_humidity", temp.componentRole, "Temp/RH sensor is unselected.", "Choose a temp/RH candidate and confirm the package.", "schematic");
    } else if (!hasConcreteFootprint(entry, temp.manualOverride)) {
      push("temp_rh_package_missing", "warning", "temp_humidity", temp.componentRole, `${entry.displayName} package/footprint not selected.`, "Select the exact package/footprint before schematic sign-off.", "schematic");
    }
  }

  const soilConn = mappingForBlock(mappings, "soil_connector");
  if (soilConn && blockPresent(project, "soil_connector")) {
    const entry = selectedEntry(library, soilConn);
    if (!hasConcreteFootprint(entry, soilConn.manualOverride)) {
      push("soil_connector_no_footprint", "error", "soil_connector", soilConn.componentRole, "Soil connector footprint is missing.", "Choose the soil connector footprint — required for PCB layout.", "pcb");
    }
  }

  // Light sensor optional + unmapped → warning, not error
  const light = mappingForBlock(mappings, "light_sensor");
  if (light && blockPresent(project, "light_sensor") && !light.selectedEntryId && !light.manualOverride?.trim() && blockOptional(project, "light_sensor")) {
    push("light_optional_unmapped", "warning", "light_sensor", light.componentRole, "Optional light sensor is unmapped.", "Either select a light sensor or defer it from Rev 0.1.", "schematic");
  }

  return issues;
}

/** Summary counts for the Component Mapping page cards. */
export function summarizeComponentMapping(
  project: Project,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): ComponentMappingSummary {
  const present = mappings.filter((m) => blockPresent(project, m.blockId));
  const critical = present.filter((m) => (CRITICAL_COMPONENT_BLOCKS as readonly string[]).includes(m.blockId));
  const criticalSelected = critical.filter((m) => m.selectedEntryId || m.manualOverride?.trim()).length;

  const exactPartsMissing = present.filter((m) => {
    const requiresExact = m.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb);
    return requiresExact && !m.selectedEntryId && !m.manualOverride?.trim();
  }).length;

  const footprintsMissing = present.filter((m) => {
    const entry = selectedEntry(library, m);
    if (!entry && !m.manualOverride?.trim()) return false; // unselected counted elsewhere
    return !hasConcreteFootprint(entry, m.manualOverride);
  }).length;

  const highRiskMappings = present.filter((m) => {
    const entry = selectedEntry(library, m);
    return entry ? entry.riskLevel === "high" || entry.riskLevel === "critical" : false;
  }).length;

  const prototypeOnlySelected = present.filter((m) => selectedEntry(library, m)?.maturity === "prototype_only").length;

  return {
    criticalComponentsSelected: criticalSelected,
    criticalComponentsTotal: critical.length,
    exactPartsMissing,
    footprintsMissing,
    highRiskMappings,
    prototypeOnlySelected,
    totalMappings: present.length,
    selectedMappings: present.filter((m) => m.selectedEntryId || m.manualOverride?.trim()).length,
  };
}

/** Generate expert-review questions for each high-risk mapping. */
export function generateComponentReviewQuestions(
  project: Project,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): { blockId: string; role: string; questions: string[] }[] {
  const out: { blockId: string; role: string; questions: string[] }[] = [];
  for (const m of mappings) {
    if (!blockPresent(project, m.blockId)) continue;
    const entry = selectedEntry(library, m);
    const risk = entry?.riskLevel ?? "medium";
    const candidateRisk = m.candidateEntryIds.some((id) => {
      const e = entryById(library, id);
      return e?.riskLevel === "high" || e?.riskLevel === "critical";
    });
    const isHighRisk = risk === "high" || risk === "critical" || candidateRisk;
    if (!isHighRisk) continue;
    const label = entry?.displayName ?? m.componentRole;
    out.push({
      blockId: m.blockId,
      role: m.componentRole,
      questions: [
        `What exact part should be selected for ${label}?`,
        `Is this package appropriate for ${label}?`,
        `Is the KiCad footprint correct for ${label}?`,
        `What is the environmental risk for ${label} in a humid greenhouse?`,
        `What needs to be tested before committing ${label} to a PCB?`,
        `Is ${label} suitable for a 10–20 unit pilot?`,
      ],
    });
  }
  return out;
}

// ---------- exports (CSV + Markdown) ----------

/** CSV export with the specified columns. */
export function exportComponentMappingCsv(
  project: Project,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): string {
  const header = `# ${COMPONENT_DISCLAIMER}`;
  const csv = toCsv(
    [
      "Block",
      "Role",
      "Selected Candidate",
      "Manufacturer",
      "Part Family",
      "KiCad Symbol",
      "KiCad Footprint",
      "SKiDL Library",
      "SKiDL Part",
      "Maturity",
      "Risk",
      "Exact Part Required",
      "Status",
      "Warnings",
      "Notes",
    ],
    mappings.map((m) => {
      const entry = selectedEntry(library, m);
      const selected = entry?.displayName ?? (m.manualOverride?.trim() ? `${m.manualOverride} (manual)` : "");
      return [
        blockName(project, m.blockId),
        m.componentRole,
        selected,
        entry?.manufacturer ?? "",
        entry?.partFamily ?? "",
        entry?.kicadSymbolCandidates[0] ?? "",
        entry?.kicadFootprintCandidates[0] ?? "",
        entry?.skidlLibraryCandidates[0] ?? "",
        entry?.skidlPartCandidates[0] ?? "",
        entry ? MATURITY_LABEL[entry.maturity] : "",
        entry?.riskLevel ?? "",
        m.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb) ? "yes" : "no",
        entry ? SELECTION_STATUS_LABEL[entry.selectionStatus] : m.selectedEntryId || m.manualOverride?.trim() ? "Selected" : "Unmapped",
        m.warnings.join(" | "),
        m.notes,
      ];
    }),
  );
  return `${header}\r\n${csv}`;
}

/** Markdown "Component Library Mapping" section for the review pack. */
export function exportComponentMappingSection(
  project: Project,
  library: ComponentLibraryEntry[],
  mappings: ComponentMapping[],
): string {
  const L: string[] = [];
  const summary = summarizeComponentMapping(project, library, mappings);
  L.push("## 15b. Component Library Mapping", "");
  L.push(`> ${COMPONENT_DISCLAIMER}`, "");
  L.push(
    `**Critical selected:** ${summary.criticalComponentsSelected}/${summary.criticalComponentsTotal} · ` +
      `**Exact parts missing:** ${summary.exactPartsMissing} · ` +
      `**Footprints missing:** ${summary.footprintsMissing} · ` +
      `**High-risk:** ${summary.highRiskMappings} · ` +
      `**Prototype-only selected:** ${summary.prototypeOnlySelected}`,
    "",
  );
  L.push("| Block | Role | Selected candidate | KiCad symbol | KiCad footprint | Maturity | Risk | Exact part | Warnings |");
  L.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const m of mappings) {
    const entry = selectedEntry(library, m);
    const selected = entry?.displayName ?? (m.manualOverride?.trim() ? `${m.manualOverride} (manual)` : "_unmapped_");
    const exact = m.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb) ? "yes" : "no";
    L.push(
      `| ${blockName(project, m.blockId)} | ${m.componentRole} | ${selected} | \`${entry?.kicadSymbolCandidates[0] ?? "—"}\` | \`${entry?.kicadFootprintCandidates[0] ?? "—"}\` | ${entry ? MATURITY_LABEL[entry.maturity] : "—"} | ${entry?.riskLevel ?? "—"} | ${exact} | ${m.warnings.join("; ") || "—"} |`,
    );
  }
  L.push("");

  const questions = generateComponentReviewQuestions(project, library, mappings);
  if (questions.length) {
    L.push("### Component review questions (high-risk mappings)", "");
    for (const q of questions) {
      L.push(`**${q.role}** (${blockName(project, q.blockId)})`);
      q.questions.forEach((qq) => L.push(`- ${qq}`));
      L.push("");
    }
  }
  return L.join("\n");
}
