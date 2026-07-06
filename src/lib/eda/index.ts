import type { Project } from "@/types/schema";
import { edaFilename, type EdaComponentMapping, type EdaExportType } from "./edaTypes";
import { exportSkidlDraft } from "./exportSkidl";
import { exportEdaNetlistCsv, exportComponentMappingReport } from "./exportNetlist";
import { exportKicadExperimentalSchematic } from "./exportKicadExperimental";
import {
  exportKicadHandoffPrompt,
  exportKicadHandoffReadme,
  exportKicadScaffoldBundle,
} from "./exportKicadScaffold";

export * from "./edaTypes";
export { buildDefaultEdaMappings, reconcileEdaMappings, mappingForBlock, DEFAULT_MAPPING_SPECS } from "./componentMapping";
export { exportSkidlDraft } from "./exportSkidl";
export { buildEdaNets, exportEdaNetlistCsv, exportComponentMappingReport } from "./exportNetlist";
export { exportKicadExperimentalSchematic } from "./exportKicadExperimental";
export {
  exportKicadScaffoldFiles,
  exportKicadScaffoldBundle,
  exportKicadHandoffReadme,
  exportKicadHandoffPrompt,
  exportLayoutConstraintsMd,
  exportExpertReviewQuestionsMd,
} from "./exportKicadScaffold";
export {
  runEdaValidation,
  computeEdaReadiness,
  mappingCompleteness,
} from "./edaValidation";

/** Context passed to every EDA export definition. */
export interface EdaExportContext {
  project: Project;
  mappings: EdaComponentMapping[];
}

/** Registry entry describing one downloadable/copyable EDA artifact. */
export interface EdaExportDef {
  id: EdaExportType | "kicad_handoff_prompt";
  label: string;
  description: string;
  mimeType: string;
  copyable: boolean;
  build: (ctx: EdaExportContext) => string;
  filename: (ctx: EdaExportContext) => string;
}

/** All EDA export artifacts, in card order. */
export const EDA_EXPORT_DEFS: EdaExportDef[] = [
  {
    id: "skidl_draft",
    label: "Download SKiDL Draft",
    description: "SKiDL-style Python draft (placeholders + TODOs, no ERC run).",
    mimeType: "text/x-python",
    copyable: true,
    build: (c) => exportSkidlDraft(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_skidl_draft", "py"),
  },
  {
    id: "kicad_scaffold",
    label: "Download KiCad Handoff Scaffold",
    description: "Bundled README + design JSON + netlist + BOM + pin map + constraints + questions.",
    mimeType: "text/plain",
    copyable: true,
    build: (c) => exportKicadScaffoldBundle(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_kicad_handoff_scaffold", "txt"),
  },
  {
    id: "kicad_handoff_readme",
    label: "Download KiCad Handoff README",
    description: "The human-readable handoff checklist (README_KICAD_HANDOFF.md).",
    mimeType: "text/markdown",
    copyable: true,
    build: (c) => exportKicadHandoffReadme(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_readme_kicad_handoff", "md"),
  },
  {
    id: "netlist_csv",
    label: "Download Netlist CSV",
    description: "Logical netlist (nets, references, pins, warnings).",
    mimeType: "text/csv",
    copyable: true,
    build: (c) => exportEdaNetlistCsv(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_netlist", "csv"),
  },
  {
    id: "component_mapping_report",
    label: "Download Component Mapping Report",
    description: "Markdown table of every component → KiCad/SKiDL mapping.",
    mimeType: "text/markdown",
    copyable: true,
    build: (c) => exportComponentMappingReport(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_component_mapping_report", "md"),
  },
  {
    id: "kicad_handoff_prompt",
    label: "Copy KiCad Handoff Prompt",
    description: "A polished review request for an electronics engineer.",
    mimeType: "text/plain",
    copyable: true,
    build: (c) => exportKicadHandoffPrompt(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_kicad_handoff_prompt", "txt"),
  },
  {
    id: "kicad_experimental_schematic",
    label: "Experimental KiCad Schematic Text",
    description: "S-expression-like scaffold (.kicad_sch.experimental.txt — may not open in KiCad).",
    mimeType: "text/plain",
    copyable: true,
    build: (c) => exportKicadExperimentalSchematic(c.project, c.mappings),
    filename: (c) => edaFilename(c.project, "bloomii_kicad_sch_experimental", "txt"),
  },
];
