import type { Project, ValidationResult, ValidationSeverity } from "@/types/schema";
import { summarizeValidation, validateProject } from "@/lib/validation";
import type {
  EdaComponentMapping,
  EdaExportReadiness,
} from "./edaTypes";
import { CRITICAL_EDA_BLOCKS, confidenceAtLeast } from "./edaTypes";
import { mappingForBlock } from "./componentMapping";

/**
 * EDA-specific validation. These checks are about EXPORT READINESS (are the
 * mappings good enough to hand off?), layered on top of the electrical
 * validation engine. They never block export — they warn.
 */
export function runEdaValidation(
  project: Project,
  mappings: EdaComponentMapping[],
): ValidationResult[] {
  const results: ValidationResult[] = [];
  const push = (
    id: string,
    severity: ValidationSeverity,
    title: string,
    message: string,
    recommendation: string,
    relatedBlockIds: string[] = [],
  ) => {
    results.push({ id, severity, title, message, recommendation, relatedBlockIds, relatedNetIds: [] });
  };

  const present = (blockId: string) => project.blocks.some((b) => b.id === blockId && b.status !== "excluded");

  // 1. Critical components unmapped / low confidence
  for (const blockId of CRITICAL_EDA_BLOCKS) {
    if (!present(blockId)) continue;
    const m = mappingForBlock(mappings, blockId);
    if (!m || m.mappingConfidence === "unmapped") {
      push("eda_critical_unmapped", "error", "Critical component unmapped", `${m?.role ?? blockId} has no confirmed KiCad/SKiDL mapping.`, "Assign a symbol, footprint and candidate part before KiCad handoff.", [blockId]);
    } else if (m.mappingConfidence === "low") {
      push("eda_critical_low", "warning", "Critical component low-confidence", `${m.role} mapping confidence is low.`, "Raise confidence to medium+ before generating KiCad artifacts.", [blockId]);
    }
  }

  // 2. Exact footprints missing (TODO) on exact-part-required components
  for (const m of mappings) {
    if (m.exactPartRequired && /todo/i.test(m.kicadFootprint)) {
      push("eda_footprint_todo", "warning", "Footprint not selected", `${m.role} footprint is a TODO placeholder.`, "Select the exact footprint against the chosen supplier part.", [m.blockId]);
    }
  }

  // 3. ESP32 mapping not verified
  const esp = mappingForBlock(mappings, "esp32");
  if (present("esp32") && esp && esp.mappingConfidence !== "verified") {
    push("eda_esp32_unverified", "warning", "ESP32 module not verified", `ESP32 mapping confidence is "${esp.mappingConfidence}".`, "Confirm the exact module, pinout, antenna keepout and strapping pins.", ["esp32"]);
  }

  // 4. USB-C connector footprint missing
  const usb = mappingForBlock(mappings, "usb_power");
  if (present("usb_power") && usb && /todo/i.test(usb.kicadFootprint)) {
    push("eda_usbc_footprint", "warning", "USB-C footprint missing", "The USB-C connector footprint is still a placeholder.", "Select the exact USB-C receptacle footprint.", ["usb_power"]);
  }

  // 5. Regulator exact part missing
  const reg = mappingForBlock(mappings, "regulator");
  if (present("regulator") && reg && reg.mappingConfidence === "unmapped") {
    push("eda_regulator_part", "warning", "Regulator part not selected", "No exact 3.3V regulator has been chosen.", "Select the regulator after a current-budget and thermal review.", ["regulator"]);
  }

  // 6. Soil connector footprint missing
  const soilConn = mappingForBlock(mappings, "soil_connector");
  if (present("soil_connector") && soilConn && /todo/i.test(soilConn.kicadFootprint)) {
    push("eda_soil_connector_footprint", "warning", "Soil connector footprint missing", "The soil probe connector footprint is a placeholder.", "Choose a connector rated for pilot durability and wet handling.", ["soil_connector"]);
  }

  // 7. Sensor packages missing
  for (const blockId of ["temp_humidity", "light_sensor"]) {
    const m = mappingForBlock(mappings, blockId);
    if (present(blockId) && m && /todo/i.test(m.kicadFootprint)) {
      push("eda_sensor_package", "warning", "Sensor package not selected", `${m.role} package/footprint is a placeholder.`, "Select the exact sensor variant and package.", [blockId]);
    }
  }

  // 8. Pin map incomplete
  if (project.pinMap.length < 6) {
    push("eda_pinmap_incomplete", "warning", "Pin map incomplete", `Only ${project.pinMap.length} pin(s) mapped.`, "Complete the firmware pin map before KiCad handoff.");
  }

  // 9. Test points missing
  if (project.testPoints.length === 0) {
    push("eda_testpoints_missing", "warning", "No test points", "No test points are defined.", "Add test points for 5V, 3V3, GND, soil ADC, SDA, SCL, TX, RX.");
  }

  // 10. Experimental KiCad export not recommended when mapping confidence is low
  const completeness = mappingCompleteness(mappings);
  if (completeness < 50) {
    push("eda_experimental_not_recommended", "info", "Experimental KiCad export not recommended", `Mapping completeness is ${completeness}%.`, "Raise mapping confidence before relying on the experimental KiCad schematic.");
  }

  return results;
}

/** 0..100 share of mappings at medium confidence or above. */
export function mappingCompleteness(mappings: EdaComponentMapping[]): number {
  if (mappings.length === 0) return 0;
  const good = mappings.filter((m) => confidenceAtLeast(m.mappingConfidence, "medium")).length;
  return Math.round((good / mappings.length) * 100);
}

/**
 * Compute the EDA export readiness gates. Never blocks export — the panel uses
 * this to warn strongly.
 */
export function computeEdaReadiness(
  project: Project,
  mappings: EdaComponentMapping[],
): EdaExportReadiness {
  const electrical = summarizeValidation(validateProject(project));
  const present = (blockId: string) => project.blocks.some((b) => b.id === blockId && b.status !== "excluded");

  const hasRequiredBlocks = CRITICAL_EDA_BLOCKS.every((b) => present(b));
  const criticalMapped = CRITICAL_EDA_BLOCKS.filter((b) => present(b)).every((b) => {
    const m = mappingForBlock(mappings, b);
    return !!m && confidenceAtLeast(m.mappingConfidence, "medium");
  });
  const hasPinMap = project.pinMap.length >= 6;
  const hasPowerRails = project.powerRails.length > 0;
  const hasTestPoints = project.testPoints.length > 0;
  const hasNoCriticalValidationIssues = electrical.critical === 0;
  const hasNoExcludedFeatures = validateProject(project).every((r) => !r.id.startsWith("forbidden_"));
  const completeness = mappingCompleteness(mappings);

  const skidlReady = hasRequiredBlocks && hasPowerRails && hasPinMap;
  const kicadScaffoldReady =
    hasRequiredBlocks && hasPinMap && hasTestPoints && hasNoCriticalValidationIssues && hasNoExcludedFeatures;
  const experimentalKicadReady =
    criticalMapped && completeness >= 60 && hasNoCriticalValidationIssues && hasPinMap;

  const warnings: string[] = [];
  if (!hasRequiredBlocks) warnings.push("Some critical blocks are missing from the design.");
  if (!criticalMapped) warnings.push("Not all critical components are mapped to medium+ confidence.");
  if (!hasPinMap) warnings.push("Firmware pin map is incomplete.");
  if (!hasTestPoints) warnings.push("No test points defined for bring-up.");
  if (!hasNoCriticalValidationIssues) warnings.push("Design has unresolved critical electrical validation issues.");
  if (!hasNoExcludedFeatures) warnings.push("Design contains features explicitly excluded from the MVP.");
  if (!experimentalKicadReady) warnings.push("Experimental KiCad schematic is not recommended yet — mappings are too uncertain.");
  warnings.push("No output here is electrically validated or manufacturing-ready. Human review required.");

  return {
    hasRequiredBlocks,
    hasMappedCriticalComponents: criticalMapped,
    hasPinMap,
    hasPowerRails,
    hasTestPoints,
    hasNoCriticalValidationIssues,
    hasNoExcludedFeatures,
    skidlReady,
    kicadScaffoldReady,
    experimentalKicadReady,
    mappingCompleteness: completeness,
    warnings,
  };
}
