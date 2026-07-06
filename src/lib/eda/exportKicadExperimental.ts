import type { Project } from "@/types/schema";
import type { EdaComponentMapping } from "./edaTypes";
import { EDA_DISCLAIMER, EDA_EXPERIMENTAL_WARNING, isConcreteSymbol } from "./edaTypes";
import { buildEdaNets } from "./exportNetlist";

/**
 * Experimental KiCad schematic text.
 *
 * Deliberately emitted as `*.kicad_sch.experimental.txt` — NOT a real
 * `.kicad_sch` — because this exporter has no validating parser. The output is
 * an S-expression-like skeleton for implementation reference only and may not
 * open in KiCad.
 */
export function exportKicadExperimentalSchematic(
  project: Project,
  mappings: EdaComponentMapping[],
): string {
  const L: string[] = [];
  const rev = project.revision || "rev";

  // Plain-text warning banner (KiCad S-expr has no comment syntax, so the
  // warning lives above the skeleton and the file keeps a .txt extension).
  L.push("############################################################################");
  L.push("# EXPERIMENTAL KiCad schematic scaffold — DO NOT rename to .kicad_sch");
  L.push(`# ${EDA_EXPERIMENTAL_WARNING}`);
  L.push("#");
  L.push(`# ${EDA_DISCLAIMER}`);
  L.push("#");
  L.push(`# Project: ${project.projectName} (rev ${rev})`);
  L.push(`# Generated: ${new Date().toISOString()}`);
  L.push("#");
  L.push("# This skeleton lists candidate symbols and logical nets only. It has NOT been");
  L.push("# validated against the KiCad schematic file format and contains no geometry,");
  L.push("# no pin coordinates, and no electrical validation.");
  L.push("############################################################################");
  L.push("");
  L.push("(kicad_sch");
  L.push("  (version 20230121)");
  L.push('  (generator "bloomii_schematic_sketcher_experimental")');
  L.push("");
  L.push("  (title_block");
  L.push(`    (title "${project.projectName} — EXPERIMENTAL")`);
  L.push(`    (rev "${rev}")`);
  L.push(`    (comment 1 "EXPERIMENTAL scaffold — not a valid KiCad schematic")`);
  L.push(`    (comment 2 "Not manufacturing-ready. Requires qualified electronics review.")`);
  L.push("  )");
  L.push("");
  L.push("  ; --- candidate symbols (placeholder instances) ---");
  for (const m of mappings) {
    const status = isConcreteSymbol(m.kicadSymbol) ? "candidate" : "UNMAPPED";
    L.push("  (symbol");
    L.push(`    (lib_id "${m.kicadSymbol}")`);
    L.push(`    (property "Reference" "${m.componentId ?? "?"}")`);
    L.push(`    (property "Value" "${m.genericName}")`);
    L.push(`    (property "Footprint" "${m.kicadFootprint}")`);
    L.push(`    (property "Bloomii_Role" "${m.role}")`);
    L.push(`    (property "Bloomii_MappingConfidence" "${m.mappingConfidence}")`);
    L.push(`    (property "Bloomii_Status" "${status}")`);
    L.push("  )");
  }
  L.push("");
  L.push("  ; --- logical nets (labels only; no wire geometry) ---");
  for (const net of buildEdaNets(project, mappings)) {
    L.push("  (net");
    L.push(`    (name "${net.name}")`);
    L.push(`    (class "${net.signalClass}")`);
    L.push(`    (nodes "${net.connectedPins.join(" ")}")`);
    if (net.warnings.length) L.push(`    (bloomii_warning "${net.warnings.join(" | ")}")`);
    L.push("  )");
  }
  L.push(")");
  L.push("");
  L.push("# END EXPERIMENTAL SCAFFOLD — may not open in KiCad. Reference use only.");
  L.push("");
  return L.join("\n");
}
