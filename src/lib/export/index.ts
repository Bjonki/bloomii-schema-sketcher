import type { Project } from "@/types/schema";
import type { CanvasView } from "@/lib/layout";
import type { CopilotActionCard } from "@/lib/copilot";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { DEFAULT_COMPONENT_LIBRARY, buildComponentMappings, exportComponentMappingCsv } from "@/lib/components";
import type { PcbConstraint } from "@/lib/pcb";
import type { FirmwareConfig } from "@/lib/firmware";
import { buildDefaultFirmwareConfig, generateBringupChecklist, generateFirmwareBundle, firmwareReadme } from "@/lib/firmware";
import type { TelemetryContract } from "@/lib/telemetry";
import {
  buildDefaultTelemetryContract,
  exportBackendIngestionPseudocode,
  exportExamplePayloadJson,
  exportSchemaTs,
  exportTelemetryContractMarkdown,
  generateOpenApi,
  generateSqlMigration,
} from "@/lib/telemetry";
import type { TestPlan } from "@/lib/testing";
import {
  buildDefaultTestPlan,
  exportBenchBringupChecklist,
  exportGreenhouseFieldTestLogCsv,
  exportPilotReadinessChecklist,
  exportTestCasesCsv,
  exportTestPlanMarkdown,
  exportTestRunSheet,
} from "@/lib/testing";
import type { PilotPack, PilotDeps } from "@/lib/pilot";
import { buildDefaultPilotPack, exportCompletePilotPackBundle, exportPilotManufacturingPackMarkdown } from "@/lib/pilot";
import { exportMarkdown } from "./exportMarkdown";
import { buildSvg, exportSvg } from "./exportSvg";
import { exportMermaid } from "./exportMermaid";
import { exportBomCsv, exportNetlistCsv, exportPinMapCsv, exportTestPointCsv } from "./exportCsv";
import { exportProjectJson } from "./exportJson";
import { exportSkidlDraft } from "./exportSkidlDraft";
import { exportExpertPrompt, exportPcbPrompt } from "./exportPrompts";
import { makeFilename, type ExportType } from "./exportTypes";

export * from "./exportTypes";
export { exportMarkdown } from "./exportMarkdown";
export { buildSvg, exportSvg, serializeSvgElement, registerCanvasSvg } from "./exportSvg";
export { exportMermaid } from "./exportMermaid";
export { exportBomCsv, exportNetlistCsv, exportPinMapCsv, exportTestPointCsv, pinMapFlags } from "./exportCsv";
export { exportProjectJson, importProjectJson, type ImportResult } from "./exportJson";
export { exportSkidlDraft } from "./exportSkidlDraft";
export { exportExpertPrompt, exportPcbPrompt } from "./exportPrompts";

export interface ExportContext {
  project: Project;
  view: CanvasView;
  copilotFindings: CopilotActionCard[];
  componentLibrary?: ComponentLibraryEntry[];
  componentMappings?: ComponentMapping[];
  pcbConstraints?: PcbConstraint[];
  firmwareConfig?: FirmwareConfig;
  telemetryContract?: TelemetryContract;
  testPlan?: TestPlan;
  pilotPack?: PilotPack;
}

export interface ExportDef {
  id: string;
  type: ExportType;
  label: string;
  description: string;
  mimeType: string;
  copyable: boolean;
  /** Deterministic content used for the preview. */
  preview: (ctx: ExportContext) => string;
  /** Content used for download (may capture live canvas for SVG). */
  build: (ctx: ExportContext) => string;
  filename: (ctx: ExportContext) => string;
}

/** Build the pilot deps bundle from an export context (with sensible fallbacks). */
function pilotDeps(c: ExportContext): PilotDeps {
  return {
    project: c.project,
    componentLibrary: c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY,
    componentMappings: c.componentMappings ?? buildComponentMappings(c.project, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY),
    pcbConstraints: c.pcbConstraints ?? [],
    firmwareConfig: c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project),
    telemetryContract: c.telemetryContract ?? buildDefaultTelemetryContract(c.project),
    testPlan: c.testPlan ?? buildDefaultTestPlan(c.project),
  };
}

export const EXPORT_DEFS: ExportDef[] = [
  {
    id: "markdown",
    type: "markdown",
    label: "Markdown Hardware Review Pack",
    description: "24-section review pack for engineers, designers and advisors.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportMarkdown(c.project, c.copilotFindings, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY, c.componentMappings, c.pcbConstraints, c.firmwareConfig, c.telemetryContract, c.testPlan, c.pilotPack),
    build: (c) => exportMarkdown(c.project, c.copilotFindings, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY, c.componentMappings, c.pcbConstraints, c.firmwareConfig, c.telemetryContract, c.testPlan, c.pilotPack),
    filename: (c) => makeFilename(c.project, "bloomii_hardware_review_pack", "md"),
  },
  {
    id: "svg",
    type: "svg",
    label: "SVG Diagram",
    description: "Schematic-style architecture diagram (current view).",
    mimeType: "image/svg+xml",
    copyable: false,
    preview: (c) => buildSvg(c.project, c.view),
    build: (c) => exportSvg(c.project, c.view),
    filename: (c) => makeFilename(c.project, "bloomii_hardware_architecture", "svg"),
  },
  {
    id: "mermaid",
    type: "mermaid",
    label: "Mermaid Diagram",
    description: "Flowchart for documentation / issue trackers.",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => exportMermaid(c.project),
    build: (c) => exportMermaid(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_architecture", "mmd"),
  },
  {
    id: "csv_bom",
    type: "csv_bom",
    label: "CSV — BOM",
    description: "Draft bill of materials (candidate parts).",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportBomCsv(c.project),
    build: (c) => exportBomCsv(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_bom", "csv"),
  },
  {
    id: "csv_netlist",
    type: "csv_netlist",
    label: "CSV — Netlist",
    description: "Connection table (nets, sources, targets).",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportNetlistCsv(c.project),
    build: (c) => exportNetlistCsv(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_netlist", "csv"),
  },
  {
    id: "csv_pinmap",
    type: "csv_pinmap",
    label: "CSV — Pin Map",
    description: "Firmware pin map with validation flags.",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportPinMapCsv(c.project),
    build: (c) => exportPinMapCsv(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_pinmap", "csv"),
  },
  {
    id: "csv_testpoints",
    type: "csv_testpoints",
    label: "CSV — Test Points",
    description: "Test-point list for bring-up.",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportTestPointCsv(c.project),
    build: (c) => exportTestPointCsv(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_test_points", "csv"),
  },
  {
    id: "json",
    type: "json",
    label: "JSON Project",
    description: "Full, re-importable project (schema-versioned).",
    mimeType: "application/json",
    copyable: true,
    preview: (c) => exportProjectJson(c.project),
    build: (c) => exportProjectJson(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_project", "json"),
  },
  {
    id: "skidl",
    type: "skidl",
    label: "SKiDL-style Python Draft",
    description: "Draft for engineering discussion (not a runnable SKiDL file).",
    mimeType: "text/x-python",
    copyable: true,
    preview: (c) => exportSkidlDraft(c.project),
    build: (c) => exportSkidlDraft(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_skidl_draft", "py"),
  },
  {
    id: "expert_prompt",
    type: "expert_prompt",
    label: "Expert-Review Prompt",
    description: "Polished review request for an electronics engineer.",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => exportExpertPrompt(c.project),
    build: (c) => exportExpertPrompt(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_expert_review_prompt", "txt"),
  },
  {
    id: "pcb_prompt",
    type: "pcb_prompt",
    label: "PCB-Designer Prompt",
    description: "Structured brief for a schematic / PCB designer.",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => exportPcbPrompt(c.project),
    build: (c) => exportPcbPrompt(c.project),
    filename: (c) => makeFilename(c.project, "bloomii_pcb_designer_prompt", "txt"),
  },
  {
    id: "component_mapping_csv",
    type: "component_mapping_csv",
    label: "CSV \u2014 Component Mapping",
    description: "Block \u2192 candidate part, KiCad/SKiDL, maturity, risk + status.",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) =>
      exportComponentMappingCsv(c.project, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY, c.componentMappings ?? buildComponentMappings(c.project, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY)),
    build: (c) =>
      exportComponentMappingCsv(c.project, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY, c.componentMappings ?? buildComponentMappings(c.project, c.componentLibrary ?? DEFAULT_COMPONENT_LIBRARY)),
    filename: (c) => makeFilename(c.project, "bloomii_component_mapping", "csv"),
  },
  {
    id: "firmware_bundle",
    type: "firmware_bundle",
    label: "Firmware Skeleton Bundle",
    description: "PlatformIO/Arduino starter project (all files in one bundle).",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => generateFirmwareBundle(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    build: (c) => generateFirmwareBundle(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    filename: (c) => makeFilename(c.project, "bloomii_firmware_skeleton", "txt"),
  },
  {
    id: "firmware_readme",
    type: "firmware_readme",
    label: "Firmware README",
    description: "Firmware setup + build + telemetry README.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => firmwareReadme(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    build: (c) => firmwareReadme(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    filename: (c) => makeFilename(c.project, "bloomii_firmware_readme", "md"),
  },
  {
    id: "firmware_bringup",
    type: "firmware_bringup",
    label: "Firmware Bring-up Checklist",
    description: "17-step bring-up checklist for prototype units.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => generateBringupChecklist(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    build: (c) => generateBringupChecklist(c.project, c.firmwareConfig ?? buildDefaultFirmwareConfig(c.project)),
    filename: (c) => makeFilename(c.project, "bloomii_firmware_bringup", "md"),
  },
  {
    id: "telemetry_contract",
    type: "telemetry_contract",
    label: "Telemetry Contract",
    description: "Full telemetry contract (fields, API, freshness, alerts, storage).",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportTelemetryContractMarkdown(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => exportTelemetryContractMarkdown(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "telemetry_contract", "md"),
  },
  {
    id: "telemetry_schema",
    type: "telemetry_schema",
    label: "Telemetry Schema (TS + Zod)",
    description: "TypeScript types + Zod payload schema.",
    mimeType: "text/typescript",
    copyable: true,
    preview: (c) => exportSchemaTs(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => exportSchemaTs(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "telemetry_payload_v1_schema", "ts"),
  },
  {
    id: "telemetry_openapi",
    type: "telemetry_openapi",
    label: "Telemetry OpenAPI",
    description: "OpenAPI 3.0 draft for the ingest endpoint.",
    mimeType: "text/yaml",
    copyable: true,
    preview: (c) => generateOpenApi(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => generateOpenApi(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "telemetry_openapi", "yaml"),
  },
  {
    id: "telemetry_sql",
    type: "telemetry_sql",
    label: "Telemetry PostgreSQL",
    description: "PostgreSQL migration draft (devices, telemetry, status, alerts).",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => generateSqlMigration(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => generateSqlMigration(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "telemetry_postgres", "sql"),
  },
  {
    id: "telemetry_example",
    type: "telemetry_example",
    label: "Telemetry Example Payload",
    description: "Nominal example payload JSON.",
    mimeType: "application/json",
    copyable: true,
    preview: (c) => exportExamplePayloadJson(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => exportExamplePayloadJson(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "example_payload", "json"),
  },
  {
    id: "telemetry_ingestion",
    type: "telemetry_ingestion",
    label: "Backend Ingestion Pseudocode",
    description: "Backend telemetry ingestion pseudocode (auth to validate to store to alert to 202).",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportBackendIngestionPseudocode(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    build: (c) => exportBackendIngestionPseudocode(c.telemetryContract ?? buildDefaultTelemetryContract(c.project)),
    filename: (c) => makeFilename(c.project, "backend_ingestion_pseudocode", "md"),
  },
  {
    id: "test_plan",
    type: "test_plan",
    label: "Prototype Test Plan",
    description: "Full 5-phase prototype validation test plan.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportTestPlanMarkdown(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportTestPlanMarkdown(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "prototype_test_plan", "md"),
  },
  {
    id: "test_cases_csv",
    type: "test_cases_csv",
    label: "Test Cases CSV",
    description: "All test cases as a spreadsheet.",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportTestCasesCsv(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportTestCasesCsv(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "test_cases", "csv"),
  },
  {
    id: "test_run_sheet",
    type: "test_run_sheet",
    label: "Test Run Sheet",
    description: "Fill-in run sheet for every test case.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportTestRunSheet(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportTestRunSheet(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "test_run_sheet", "md"),
  },
  {
    id: "test_pilot_readiness",
    type: "test_pilot_readiness",
    label: "Pilot Readiness Checklist",
    description: "Go/no-go checklist before a pilot.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportPilotReadinessChecklist(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportPilotReadinessChecklist(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "pilot_readiness_checklist", "md"),
  },
  {
    id: "test_field_log",
    type: "test_field_log",
    label: "Greenhouse Field-Test Log",
    description: "CSV log template for greenhouse observations.",
    mimeType: "text/csv",
    copyable: true,
    preview: (c) => exportGreenhouseFieldTestLogCsv(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportGreenhouseFieldTestLogCsv(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "greenhouse_field_test_log", "csv"),
  },
  {
    id: "test_bench_checklist",
    type: "test_bench_checklist",
    label: "Bench Bring-up Checklist",
    description: "PCB bench bring-up checklist.",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportBenchBringupChecklist(c.testPlan ?? buildDefaultTestPlan(c.project)),
    build: (c) => exportBenchBringupChecklist(c.testPlan ?? buildDefaultTestPlan(c.project)),
    filename: (c) => makeFilename(c.project, "bench_bringup_checklist", "md"),
  },
  {
    id: "pilot_pack",
    type: "pilot_pack",
    label: "Pilot Manufacturing Pack",
    description: "Master pilot pack (readiness, gates, BOM, checklists).",
    mimeType: "text/markdown",
    copyable: true,
    preview: (c) => exportPilotManufacturingPackMarkdown(c.pilotPack ?? buildDefaultPilotPack(c.project), pilotDeps(c)),
    build: (c) => exportPilotManufacturingPackMarkdown(c.pilotPack ?? buildDefaultPilotPack(c.project), pilotDeps(c)),
    filename: (c) => makeFilename(c.project, "pilot_manufacturing_pack", "md"),
  },
  {
    id: "pilot_complete",
    type: "pilot_complete",
    label: "Complete Pilot Pack",
    description: "All pilot documents bundled into one file.",
    mimeType: "text/plain",
    copyable: true,
    preview: (c) => exportCompletePilotPackBundle(c.pilotPack ?? buildDefaultPilotPack(c.project), pilotDeps(c)),
    build: (c) => exportCompletePilotPackBundle(c.pilotPack ?? buildDefaultPilotPack(c.project), pilotDeps(c)),
    filename: (c) => makeFilename(c.project, "complete_pilot_pack", "txt"),
  },
];
