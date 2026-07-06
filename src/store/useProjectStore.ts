import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Block,
  BlockStatus,
  Component,
  Net,
  PinMapItem,
  Project,
  TestPoint,
} from "@/types/schema";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { genId, nowIso } from "@/data/ids";
import { generateReviewQuestions } from "@/lib/reviewQuestions";
import { applyDecision } from "@/lib/decisions";
import type { CanvasView } from "@/lib/layout";
import { autoLayout } from "@/lib/layout";
import type { CopilotAction, CopilotActionCard, CopilotIntent, CopilotMessage } from "@/lib/copilot";
import type { Decision } from "@/types/schema";
import type { EdaComponentMapping } from "@/lib/eda";
import { buildDefaultEdaMappings, reconcileEdaMappings } from "@/lib/eda";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import {
  buildComponentLibrary,
  buildComponentMappings,
  reconcileComponentMappings,
  refreshMapping,
} from "@/lib/components";
import type { PcbBoardConfig, PcbConstraint } from "@/lib/pcb";
import { DEFAULT_PCB_BOARD, buildPcbConstraints, reconcilePcbConstraints } from "@/lib/pcb";
import type { FirmwareConfig, FirmwarePins } from "@/lib/firmware";
import { buildDefaultFirmwareConfig, reconcileFirmwareConfig } from "@/lib/firmware";
import type { TelemetryContract, TelemetryField } from "@/lib/telemetry";
import { buildDefaultTelemetryContract } from "@/lib/telemetry";
import type { TestCase, TestPlan } from "@/lib/testing";
import { buildDefaultTestPlan, newTestCase, reconcileTestPlan } from "@/lib/testing";
import type { PilotPack, RiskGateStatus } from "@/lib/pilot";
import { buildDefaultPilotPack, reconcilePilotPack } from "@/lib/pilot";
import type { HardwareRequirement, TraceabilityLink } from "@/lib/traceability";
import { buildDefaultBloomiiRequirements } from "@/lib/traceability";
import type { CreateRevisionInput, HardwareChange, HardwareRevision, RevisionDeps, RevisionStatus } from "@/lib/revisions";
import {
  DEFAULT_CURRENT_REVISION_ID,
  buildDefaultBloomiiRevisions,
  buildSnapshot,
  createRevisionFromProject,
  newChangeRequest,
} from "@/lib/revisions";
import type { AffectedArtifactType, ChangeType } from "@/lib/revisions";
import type { Risk } from "@/types/schema";
import type { PcbConstraintCategory, PcbSeverity, PcbPriority } from "@/lib/pcb";
import type { TestCategory } from "@/lib/testing";
import type {
  ExpertAction,
  ExpertFeedbackItem,
  ExpertReviewContext,
  ExpertReviewSession,
  FeedbackCategory,
  FeedbackSeverity,
  ImportFeedbackInput,
} from "@/lib/expertReview";
import { importFeedback } from "@/lib/expertReview";
import type { FmeaItem, FmeaSubsystem, MitigationStatus } from "@/lib/fmea";
import { buildDefaultBloomiiFmea, newFmeaItem, rescoreItem } from "@/lib/fmea";
import type { AdcInput, BatteryInput, ElectricalAssumption, I2cInput, LedInput, PowerConsumer, RegulatorInput } from "@/lib/electrical";
import {
  buildDefaultAdcInput,
  buildDefaultAssumptions,
  buildDefaultBatteryInput,
  buildDefaultConsumers,
  buildDefaultI2cInput,
  buildDefaultLedInput,
  buildDefaultRegulatorInput,
} from "@/lib/electrical";
import type { EnclosureConcept, MechanicalCategory, MechanicalConstraint, MechanicalRisk } from "@/lib/mechanical";
import {
  buildDefaultEnclosureConcept,
  buildDefaultMechanicalConstraints,
  buildDefaultMechanicalRisks,
  newMechanicalConstraint,
} from "@/lib/mechanical";
import type {
  CalibrationLogTemplate,
  DataQualityRule,
  PlausibilityRange,
  SensorCalibrationProcedure,
  SensorQualityFlag,
  SensorTrustState,
} from "@/lib/sensorQuality";
import {
  SENSOR_TO_TEST_CATEGORY,
  STAGE_TO_PHASE,
  buildDefaultCalibrationProcedures,
  buildDefaultDataQualityRules,
  buildDefaultLogTemplates,
  buildDefaultPlausibilityRanges,
  buildDefaultQualityFlags,
  buildDefaultTrustStates,
  newCalibrationProcedure,
  newDataQualityRule,
} from "@/lib/sensorQuality";
import type {
  BringupChecklistItem,
  BringupIssue,
  BringupRun,
  ChecklistCategory,
  ChecklistItemResult,
  PrototypeDevice,
} from "@/lib/bringup";
import {
  buildDefaultBenchDevices,
  buildDefaultBringupChecklist,
  deriveRunResult,
  newDevice,
  newIssue,
  newRun,
  parseDeviceCsv,
} from "@/lib/bringup";
import type {
  ComplianceArea,
  ComplianceChecklistItem,
  ComplianceRisk,
} from "@/lib/compliance";
import {
  buildDefaultComplianceAreas,
  buildDefaultComplianceChecklist,
  buildDefaultComplianceRisks,
  newComplianceChecklistItem,
  newComplianceRisk,
} from "@/lib/compliance";
import type { RuleSuppression } from "@/lib/rules";
import type { CloudConfig } from "@/lib/cloud";
import { DEFAULT_CLOUD_CONFIG } from "@/lib/cloud";

export type Section =
  | "agentHome"
  | "cockpit"
  | "overview"
  | "brief"
  | "briefImport"
  | "architecture"
  | "blocks"
  | "connections"
  | "canvas"
  | "bom"
  | "pinMap"
  | "testPoints"
  | "validation"
  | "decisions"
  | "reviewPack"
  | "copilot"
  | "componentMapping"
  | "pcbConstraints"
  | "firmware"
  | "telemetryContract"
  | "testPlan"
  | "pilotPack"
  | "traceability"
  | "revisions"
  | "expertReview"
  | "fmea"
  | "electrical"
  | "mechanical"
  | "sensorQuality"
  | "bringup"
  | "compliance"
  | "graph"
  | "rules"
  | "impact"
  | "eda"
  | "cloud"
  | "knowledge"
  | "datasheets"
  | "feedbackDocs"
  | "aiReasoning"
  | "testIntelligence"
  | "agents"
  | "mcp"
  | "platform"
  | "export";

interface State {
  project: Project;
  section: Section;
  canvasView: CanvasView;
  selectedBlockId: string | null;
  selectedNetId: string | null;

  copilotMessages: CopilotMessage[];
  copilotFindings: CopilotActionCard[];
  pendingCopilotIntent: CopilotIntent | null;

  edaMappings: EdaComponentMapping[];

  componentLibrary: ComponentLibraryEntry[];
  componentMappings: ComponentMapping[];

  pcbConstraints: PcbConstraint[];
  pcbBoard: PcbBoardConfig;

  firmwareConfig: FirmwareConfig;

  telemetryContract: TelemetryContract;

  testPlan: TestPlan;

  pilotPack: PilotPack;

  traceabilityRequirements: HardwareRequirement[];
  traceabilityLinks: TraceabilityLink[];

  revisions: HardwareRevision[];
  hardwareChanges: HardwareChange[];
  currentRevisionId: string;

  expertReviewSessions: ExpertReviewSession[];
  expertFeedbackItems: ExpertFeedbackItem[];
  expertActions: ExpertAction[];
  activeExpertSessionId: string | null;

  fmeaItems: FmeaItem[];

  electricalAssumptions: ElectricalAssumption[];
  powerConsumers: PowerConsumer[];
  regulatorInput: RegulatorInput;
  batteryInput: BatteryInput;
  i2cInput: I2cInput;
  adcInput: AdcInput;
  ledInput: LedInput;

  enclosureConcept: EnclosureConcept;
  mechanicalConstraints: MechanicalConstraint[];
  mechanicalRisks: MechanicalRisk[];

  calibrationProcedures: SensorCalibrationProcedure[];
  dataQualityRules: DataQualityRule[];
  sensorQualityFlags: SensorQualityFlag[];
  calibrationLogTemplates: CalibrationLogTemplate[];
  plausibilityRanges: PlausibilityRange[];
  sensorTrustStates: SensorTrustState[];

  prototypeDevices: PrototypeDevice[];
  bringupRuns: BringupRun[];
  bringupChecklist: BringupChecklistItem[];
  bringupIssues: BringupIssue[];
  currentBringupDeviceId: string | null;
  currentBringupRunId: string | null;

  complianceAreas: ComplianceArea[];
  complianceChecklist: ComplianceChecklistItem[];
  complianceRisks: ComplianceRisk[];

  ruleSuppressions: RuleSuppression[];

  cloudConfig: CloudConfig;

  showGrid: boolean;
  showLabels: boolean;
  showOptional: boolean;

  setSection: (section: Section) => void;
  setCanvasView: (view: CanvasView) => void;
  selectBlock: (id: string | null) => void;
  selectNet: (id: string | null) => void;

  resetDefault: () => void;
  importProject: (project: Project) => void;
  patchProject: (patch: Partial<Project>) => void;

  addBlock: () => void;
  updateBlock: (id: string, patch: Partial<Block>) => void;
  moveBlock: (id: string, x: number, y: number) => void;
  removeBlock: (id: string) => void;
  setBlockStatus: (id: string, status: BlockStatus) => void;

  addNet: (net: Omit<Net, "id">) => void;
  updateNet: (id: string, patch: Partial<Net>) => void;
  removeNet: (id: string) => void;

  updateComponent: (id: string, patch: Partial<Component>) => void;
  addComponent: () => void;
  removeComponent: (id: string) => void;

  updatePin: (id: string, patch: Partial<PinMapItem>) => void;

  addTestPoint: () => void;
  updateTestPoint: (id: string, patch: Partial<TestPoint>) => void;
  removeTestPoint: (id: string) => void;

  regenerateReviewQuestions: () => void;

  addCopilotMessage: (message: CopilotMessage) => void;
  resetCopilot: () => void;
  setCopilotFindings: (findings: CopilotActionCard[]) => void;
  applyCopilotAction: (action: CopilotAction) => string;
  requestCopilotIntent: (intent: CopilotIntent) => void;
  consumeCopilotIntent: () => CopilotIntent | null;

  resetLayout: () => void;
  toggleGrid: () => void;
  toggleLabels: () => void;
  toggleOptional: () => void;

  updateDecision: (id: string, patch: Partial<Decision>) => void;
  applyDecisionRecommendation: (id: string) => string;

  updateEdaMapping: (id: string, patch: Partial<EdaComponentMapping>) => void;
  resetEdaMappings: () => void;

  updateComponentEntry: (id: string, patch: Partial<ComponentLibraryEntry>) => void;
  updateComponentMapping: (blockId: string, patch: Partial<ComponentMapping>) => void;
  selectComponentForBlock: (blockId: string, entryId: string | undefined) => void;
  resetComponentMapping: () => void;

  updatePcbConstraint: (id: string, patch: Partial<PcbConstraint>) => void;
  updatePcbBoard: (patch: Partial<PcbBoardConfig>) => void;
  resetPcbConstraints: () => void;

  updateFirmwareConfig: (patch: Partial<FirmwareConfig>) => void;
  updateFirmwarePins: (patch: Partial<FirmwarePins>) => void;
  resetFirmwareConfig: () => void;

  updateTelemetryContract: (patch: Partial<TelemetryContract>) => void;
  updateTelemetryField: (name: string, patch: Partial<TelemetryField>) => void;
  resetTelemetryContract: () => void;

  updateTestCase: (id: string, patch: Partial<TestCase>) => void;
  addTestCase: (phaseId: string) => void;
  removeTestCase: (id: string) => void;
  updateTestPlan: (patch: Partial<TestPlan>) => void;
  resetTestPlan: () => void;

  updatePilotPack: (patch: Partial<PilotPack>) => void;
  toggleRequiredInput: (id: string) => void;
  toggleManufacturingFile: (id: string) => void;
  setRiskGateStatus: (id: string, status: RiskGateStatus) => void;
  resetPilotPack: () => void;

  updateRequirement: (id: string, patch: Partial<HardwareRequirement>) => void;
  acceptSuggestedLink: (link: TraceabilityLink) => void;
  acceptSuggestedLinks: (links: TraceabilityLink[]) => void;
  removeTraceLink: (id: string) => void;
  resetTraceability: () => void;

  createRevision: (input: CreateRevisionInput) => void;
  snapshotCurrentRevision: () => void;
  setRevisionStatus: (id: string, status: RevisionStatus) => void;
  updateRevision: (id: string, patch: Partial<HardwareRevision>) => void;
  setCurrentRevision: (id: string) => void;
  addChangeRequest: (revisionId: string, patch?: Partial<HardwareChange>) => void;
  updateChange: (id: string, patch: Partial<HardwareChange>) => void;
  removeChange: (id: string) => void;
  restoreRevisionSnapshot: (id: string) => void;
  resetRevisions: () => void;

  importExpertFeedback: (input: ImportFeedbackInput) => string;
  updateFeedbackItem: (id: string, patch: Partial<ExpertFeedbackItem>) => void;
  updateExpertSession: (id: string, patch: Partial<ExpertReviewSession>) => void;
  updateExpertAction: (id: string, patch: Partial<ExpertAction>) => void;
  applyExpertAction: (id: string) => string;
  setActiveExpertSession: (id: string | null) => void;
  removeExpertSession: (id: string) => void;
  resetExpertReview: () => void;

  addRisk: (risk: Omit<Risk, "id">) => string;
  addPcbConstraintItem: (constraint: PcbConstraint) => void;
  addTestCaseWith: (phaseId: string, patch: Partial<TestCase>) => string;

  updateFmeaItem: (id: string, patch: Partial<FmeaItem>) => void;
  addFmeaItem: (patch?: Partial<FmeaItem>) => string;
  removeFmeaItem: (id: string) => void;
  setFmeaMitigationStatus: (id: string, status: MitigationStatus) => void;
  createFmeaTestCase: (fmeaId: string) => string;
  createFmeaPcbConstraint: (fmeaId: string) => string;
  createFmeaRevisionChange: (fmeaId: string) => string;
  resetFmea: () => void;

  updateElectricalAssumption: (id: string, patch: Partial<ElectricalAssumption>) => void;
  addElectricalAssumption: () => void;
  removeElectricalAssumption: (id: string) => void;
  updatePowerConsumer: (id: string, patch: Partial<PowerConsumer>) => void;
  addPowerConsumer: () => void;
  removePowerConsumer: (id: string) => void;
  updateRegulatorInput: (patch: Partial<RegulatorInput>) => void;
  updateBatteryInput: (patch: Partial<BatteryInput>) => void;
  updateI2cInput: (patch: Partial<I2cInput>) => void;
  updateAdcInput: (patch: Partial<AdcInput>) => void;
  updateLedInput: (patch: Partial<LedInput>) => void;
  resetElectrical: () => void;

  updateEnclosureConcept: (patch: Partial<EnclosureConcept>) => void;
  updateMechanicalConstraint: (id: string, patch: Partial<MechanicalConstraint>) => void;
  addMechanicalConstraint: () => void;
  removeMechanicalConstraint: (id: string) => void;
  updateMechanicalRisk: (id: string, patch: Partial<MechanicalRisk>) => void;
  createPcbFromMechanical: (constraintId: string) => string;
  createFmeaFromMechanicalRisk: (riskId: string) => string;
  createTestFromMechanical: (constraintId: string) => string;
  resetMechanical: () => void;

  updateCalibrationProcedure: (id: string, patch: Partial<SensorCalibrationProcedure>) => void;
  addCalibrationProcedure: () => void;
  removeCalibrationProcedure: (id: string) => void;
  updateDataQualityRule: (id: string, patch: Partial<DataQualityRule>) => void;
  addDataQualityRule: () => void;
  removeDataQualityRule: (id: string) => void;
  updatePlausibilityRange: (id: string, patch: Partial<PlausibilityRange>) => void;
  updateSensorTrust: (sensorType: SensorTrustState["sensorType"], patch: Partial<SensorTrustState>) => void;
  createTestFromCalibration: (procedureId: string) => string;
  createFmeaFromDataQualityRule: (ruleId: string) => string;
  resetSensorQuality: () => void;

  addDevice: () => void;
  updateDevice: (id: string, patch: Partial<PrototypeDevice>) => void;
  removeDevice: (id: string) => void;
  importDeviceCsv: (text: string) => string;
  setCurrentBringupDevice: (id: string | null) => void;
  createBringupRun: (deviceId: string) => string;
  updateBringupRun: (id: string, patch: Partial<BringupRun>) => void;
  setCurrentBringupRun: (id: string | null) => void;
  setChecklistResult: (runId: string, checklistItemId: string, patch: Partial<ChecklistItemResult>) => void;
  addSerialLogToRun: (runId: string, text: string) => void;
  addBringupIssue: (patch?: Partial<BringupIssue>) => void;
  updateBringupIssue: (id: string, patch: Partial<BringupIssue>) => void;
  createIssueFromChecklist: (runId: string, checklistItemId: string) => string;
  createFmeaFromBringupIssue: (issueId: string) => string;
  resetBringup: () => void;

  updateComplianceArea: (id: string, patch: Partial<ComplianceArea>) => void;
  addComplianceChecklistItem: (areaId: string) => void;
  updateComplianceChecklistItem: (id: string, patch: Partial<ComplianceChecklistItem>) => void;
  removeComplianceChecklistItem: (id: string) => void;
  addComplianceRisk: (patch?: Partial<ComplianceRisk>) => void;
  updateComplianceRisk: (id: string, patch: Partial<ComplianceRisk>) => void;
  removeComplianceRisk: (id: string) => void;
  createFmeaFromComplianceRisk: (riskId: string) => string;
  resetCompliance: () => void;

  addRuleSuppression: (supp: RuleSuppression) => void;
  removeRuleSuppression: (id: string) => void;
  resetRuleSuppressions: () => void;

  setCloudConfig: (patch: Partial<CloudConfig>) => void;
  resetCloudConfig: () => void;
}

function touch(project: Project): Project {
  return { ...project, updatedAt: nowIso() };
}
function upd<T extends { id: string }>(list: T[], id: string, patch: Partial<T>): T[] {
  return list.map((it) => (it.id === id ? { ...it, ...patch } : it));
}
function rem<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((it) => it.id !== id);
}

function revDepsOf(s: State): RevisionDeps {
  return {
    project: s.project,
    componentLibrary: s.componentLibrary,
    componentMappings: s.componentMappings,
    pcbConstraints: s.pcbConstraints,
    pcbBoard: s.pcbBoard,
    firmwareConfig: s.firmwareConfig,
    telemetryContract: s.telemetryContract,
    testPlan: s.testPlan,
    pilotPack: s.pilotPack,
    requirements: s.traceabilityRequirements,
    traceabilityLinks: s.traceabilityLinks,
  };
}

function expertCtxOf(s: State): ExpertReviewContext {
  return {
    project: s.project,
    requirements: s.traceabilityRequirements,
    pcbConstraints: s.pcbConstraints,
    testPlan: s.testPlan,
    currentRevisionId: s.currentRevisionId,
  };
}

const RISK_SEVERITY_BY_FEEDBACK: Record<FeedbackSeverity, Risk["severity"]> = {
  critical: "critical",
  major: "high",
  warning: "medium",
  suggestion: "low",
  info: "low",
};

const PCB_CATEGORY_BY_FEEDBACK: Partial<Record<FeedbackCategory, PcbConstraintCategory>> = {
  power: "power",
  esp32_mcu: "rf_antenna",
  rf_antenna: "rf_antenna",
  sensor_soil: "analog",
  sensor_temp_humidity: "sensor_placement",
  sensor_light: "sensor_placement",
  connector: "connector",
  enclosure: "enclosure",
  debug_test: "debug",
  manufacturability: "manufacturability",
  pcb_layout: "digital",
  compliance: "compliance_future",
};

const TEST_CATEGORY_BY_FEEDBACK: Partial<Record<FeedbackCategory, TestCategory>> = {
  power: "power",
  esp32_mcu: "firmware_bringup",
  rf_antenna: "connectivity_wifi",
  sensor_soil: "sensor_soil",
  sensor_temp_humidity: "sensor_temp_humidity",
  sensor_light: "sensor_light",
  connector: "enclosure_environment",
  enclosure: "enclosure_environment",
  firmware: "firmware_bringup",
  telemetry: "telemetry_backend",
  debug_test: "debug_testpoints",
};

const CHANGE_TYPE_BY_ACTION: Record<string, ChangeType> = {
  update_schematic: "modified",
  update_component: "component_changed",
  update_footprint: "footprint_changed",
  update_pin_map: "pin_changed",
  update_pcb_constraint: "constraint_changed",
  update_firmware: "firmware_changed",
  update_telemetry: "telemetry_changed",
  add_test: "test_changed",
  update_fmea: "risk_mitigation",
  update_requirement: "modified",
  defer_feature: "deferred",
  remove_feature: "removed",
  document_risk: "risk_mitigation",
};

function artifactsForCategory(cat: FeedbackCategory): AffectedArtifactType[] {
  switch (cat) {
    case "power":
    case "esp32_mcu":
      return ["block", "pcb_constraint", "pin_map"];
    case "rf_antenna":
    case "pcb_layout":
      return ["pcb_constraint"];
    case "sensor_soil":
    case "sensor_temp_humidity":
    case "sensor_light":
      return ["block", "pcb_constraint", "test_plan"];
    case "connector":
    case "enclosure":
      return ["pcb_constraint", "test_plan"];
    case "firmware":
      return ["firmware"];
    case "telemetry":
      return ["telemetry"];
    case "bom_component":
    case "manufacturability":
      return ["bom", "footprint"];
    case "compliance":
    case "scope":
    case "safety":
      return ["requirement", "risk"];
    default:
      return ["block"];
  }
}

const FEEDBACK_TO_FMEA_SUBSYSTEM: Record<FeedbackCategory, FmeaSubsystem> = {
  power: "power",
  esp32_mcu: "esp32_mcu",
  rf_antenna: "wifi_rf",
  sensor_temp_humidity: "temp_humidity_sensor",
  sensor_soil: "soil_probe",
  sensor_light: "light_sensor",
  connector: "soil_connector",
  enclosure: "enclosure",
  firmware: "firmware",
  telemetry: "telemetry",
  debug_test: "manufacturing",
  bom_component: "manufacturing",
  pcb_layout: "manufacturing",
  manufacturability: "manufacturing",
  compliance: "compliance_future",
  scope: "compliance_future",
  safety: "compliance_future",
  documentation: "firmware",
  unknown: "power",
};

const FMEA_PCB_CATEGORY: Partial<Record<FmeaSubsystem, PcbConstraintCategory>> = {
  power: "power",
  usb_c: "connector",
  regulator: "power",
  esp32_mcu: "rf_antenna",
  wifi_rf: "rf_antenna",
  temp_humidity_sensor: "sensor_placement",
  light_sensor: "sensor_placement",
  soil_probe: "analog",
  soil_connector: "connector",
  analog_frontend: "analog",
  enclosure: "enclosure",
  mechanical: "mechanical",
  manufacturing: "manufacturability",
  environmental: "environmental",
};

const FMEA_TEST_CATEGORY: Partial<Record<FmeaSubsystem, TestCategory>> = {
  power: "power",
  usb_c: "power",
  regulator: "power",
  esp32_mcu: "firmware_bringup",
  wifi_rf: "connectivity_wifi",
  temp_humidity_sensor: "sensor_temp_humidity",
  light_sensor: "sensor_light",
  soil_probe: "sensor_soil",
  soil_connector: "enclosure_environment",
  analog_frontend: "sensor_soil",
  firmware: "firmware_bringup",
  telemetry: "telemetry_backend",
  enclosure: "enclosure_environment",
  mechanical: "enclosure_environment",
  manufacturing: "debug_testpoints",
  environmental: "enclosure_environment",
};

function fmeaTestPhase(dueStage: FmeaItem["dueStage"]): string {
  switch (dueStage) {
    case "before_schematic_review":
      return "phase_module";
    case "before_greenhouse_test":
      return "phase_greenhouse";
    case "before_pilot":
      return "phase_pilot";
    default:
      return "phase_pcb";
  }
}

const MECH_PCB_CATEGORY: Record<MechanicalCategory, PcbConstraintCategory> = {
  board_outline: "board_outline",
  mounting: "mechanical",
  usb_access: "connector",
  soil_cable_exit: "connector",
  antenna_clearance: "rf_antenna",
  temp_humidity_airflow: "sensor_placement",
  light_window: "sensor_placement",
  button_access: "mechanical",
  led_visibility: "mechanical",
  debug_access: "debug",
  qr_label: "manufacturability",
  strain_relief: "mechanical",
  splash_protection: "environmental",
  condensation_path: "environmental",
  assembly: "manufacturability",
  serviceability: "manufacturability",
  seasonal_storage: "environmental",
  material_uv: "environmental",
};

function WELCOME_MESSAGE(): CopilotMessage {
  return {
    id: genId("msg"),
    role: "system",
    createdAt: nowIso(),
    intent: "critique",
    content:
      "I'm your Hardware Copilot — a strict but helpful reviewer focused on MVP discipline, greenhouse reliability, sensor trust, ESP32 realism, and expert-review readiness. Pick a prompt below. Everything I output is a review sketch, not manufacturing-ready.",
    relatedBlockIds: [],
    relatedNetIds: [],
    actions: [],
  };
}

export const useProjectStore = create<State>()(
  persist(
    (set, get) => ({
      project: createDefaultBloomiiProject(),
      canvasView: "system",
      selectedBlockId: null,
      selectedNetId: null,
      copilotMessages: [WELCOME_MESSAGE()],
      copilotFindings: [],
      pendingCopilotIntent: null,
      edaMappings: buildDefaultEdaMappings(createDefaultBloomiiProject()),
      componentLibrary: buildComponentLibrary(),
      componentMappings: buildComponentMappings(createDefaultBloomiiProject(), buildComponentLibrary()),
      pcbConstraints: buildPcbConstraints(createDefaultBloomiiProject()),
      pcbBoard: { ...DEFAULT_PCB_BOARD },
      firmwareConfig: buildDefaultFirmwareConfig(createDefaultBloomiiProject()),
      telemetryContract: buildDefaultTelemetryContract(createDefaultBloomiiProject()),
      testPlan: buildDefaultTestPlan(createDefaultBloomiiProject()),
      pilotPack: buildDefaultPilotPack(createDefaultBloomiiProject()),
      traceabilityRequirements: buildDefaultBloomiiRequirements(),
      traceabilityLinks: [],
      revisions: buildDefaultBloomiiRevisions(),
      hardwareChanges: [],
      currentRevisionId: DEFAULT_CURRENT_REVISION_ID,
      expertReviewSessions: [],
      expertFeedbackItems: [],
      expertActions: [],
      activeExpertSessionId: null,
      fmeaItems: buildDefaultBloomiiFmea(),
      electricalAssumptions: buildDefaultAssumptions(),
      powerConsumers: buildDefaultConsumers(),
      regulatorInput: buildDefaultRegulatorInput(),
      batteryInput: buildDefaultBatteryInput(),
      i2cInput: buildDefaultI2cInput(),
      adcInput: buildDefaultAdcInput(),
      ledInput: buildDefaultLedInput(),
      enclosureConcept: buildDefaultEnclosureConcept(),
      mechanicalConstraints: buildDefaultMechanicalConstraints(),
      mechanicalRisks: buildDefaultMechanicalRisks(),
      calibrationProcedures: buildDefaultCalibrationProcedures(),
      dataQualityRules: buildDefaultDataQualityRules(),
      sensorQualityFlags: buildDefaultQualityFlags(),
      calibrationLogTemplates: buildDefaultLogTemplates(),
      plausibilityRanges: buildDefaultPlausibilityRanges(),
      sensorTrustStates: buildDefaultTrustStates(),
      prototypeDevices: buildDefaultBenchDevices(),
      bringupRuns: [],
      bringupChecklist: buildDefaultBringupChecklist(),
      bringupIssues: [],
      currentBringupDeviceId: null,
      currentBringupRunId: null,
      complianceAreas: buildDefaultComplianceAreas(),
      complianceChecklist: buildDefaultComplianceChecklist(),
      complianceRisks: buildDefaultComplianceRisks(),
      ruleSuppressions: [],
      cloudConfig: { ...DEFAULT_CLOUD_CONFIG },
      section: "agentHome",
      showGrid: true,
      showLabels: true,
      showOptional: true,

      setSection: (section) => set({ section }),
      setCanvasView: (canvasView) => set({ canvasView }),
      selectBlock: (id) => set({ selectedBlockId: id, selectedNetId: null }),
      selectNet: (id) => set({ selectedNetId: id, selectedBlockId: null }),

      resetDefault: () =>
        set({
          project: createDefaultBloomiiProject(),
          edaMappings: buildDefaultEdaMappings(createDefaultBloomiiProject()),
          componentLibrary: buildComponentLibrary(),
          componentMappings: buildComponentMappings(createDefaultBloomiiProject(), buildComponentLibrary()),
          pcbConstraints: buildPcbConstraints(createDefaultBloomiiProject()),
          pcbBoard: { ...DEFAULT_PCB_BOARD },
          firmwareConfig: buildDefaultFirmwareConfig(createDefaultBloomiiProject()),
          telemetryContract: buildDefaultTelemetryContract(createDefaultBloomiiProject()),
          testPlan: buildDefaultTestPlan(createDefaultBloomiiProject()),
          pilotPack: buildDefaultPilotPack(createDefaultBloomiiProject()),
          traceabilityRequirements: buildDefaultBloomiiRequirements(),
          traceabilityLinks: [],
          revisions: buildDefaultBloomiiRevisions(),
          hardwareChanges: [],
          currentRevisionId: DEFAULT_CURRENT_REVISION_ID,
          expertReviewSessions: [],
          expertFeedbackItems: [],
          expertActions: [],
          activeExpertSessionId: null,
          fmeaItems: buildDefaultBloomiiFmea(),
          electricalAssumptions: buildDefaultAssumptions(),
          powerConsumers: buildDefaultConsumers(),
          regulatorInput: buildDefaultRegulatorInput(),
          batteryInput: buildDefaultBatteryInput(),
          i2cInput: buildDefaultI2cInput(),
          adcInput: buildDefaultAdcInput(),
          ledInput: buildDefaultLedInput(),
          enclosureConcept: buildDefaultEnclosureConcept(),
          mechanicalConstraints: buildDefaultMechanicalConstraints(),
          mechanicalRisks: buildDefaultMechanicalRisks(),
          calibrationProcedures: buildDefaultCalibrationProcedures(),
          dataQualityRules: buildDefaultDataQualityRules(),
          sensorQualityFlags: buildDefaultQualityFlags(),
          calibrationLogTemplates: buildDefaultLogTemplates(),
          plausibilityRanges: buildDefaultPlausibilityRanges(),
          sensorTrustStates: buildDefaultTrustStates(),
          prototypeDevices: buildDefaultBenchDevices(),
          bringupRuns: [],
          bringupChecklist: buildDefaultBringupChecklist(),
          bringupIssues: [],
          currentBringupDeviceId: null,
          currentBringupRunId: null,
          complianceAreas: buildDefaultComplianceAreas(),
          complianceChecklist: buildDefaultComplianceChecklist(),
          complianceRisks: buildDefaultComplianceRisks(),
          ruleSuppressions: [],
          selectedBlockId: null,
          selectedNetId: null,
        }),
      importProject: (project) =>
        set({
          project,
          edaMappings: reconcileEdaMappings(project, get().edaMappings),
          componentMappings: reconcileComponentMappings(project, get().componentLibrary, get().componentMappings),
          pcbConstraints: reconcilePcbConstraints(project, get().pcbConstraints),
          firmwareConfig: reconcileFirmwareConfig(project, get().firmwareConfig),
          telemetryContract: { ...get().telemetryContract, projectId: project.id },
          testPlan: reconcileTestPlan(project, get().testPlan),
          pilotPack: reconcilePilotPack(project, get().pilotPack),
          selectedBlockId: null,
          selectedNetId: null,
        }),
      patchProject: (patch) => set({ project: touch({ ...get().project, ...patch }) }),

      addBlock: () => {
        const p = get().project;
        const id = genId("blk");
        const block: Block = {
          id,
          name: "New Block",
          category: "note",
          status: "optional",
          priority: "could",
          zone: "mcu",
          x: 500,
          y: 200,
          width: 150,
          height: 100,
          ports: [],
          candidateComponents: [],
          riskLevel: "low",
          layoutHints: [],
          schematicHints: [],
          validationTags: [],
        };
        set({ project: touch({ ...p, blocks: [...p.blocks, block] }), selectedBlockId: id });
      },
      updateBlock: (id, patch) =>
        set({ project: touch({ ...get().project, blocks: upd(get().project.blocks, id, patch) }) }),
      moveBlock: (id, x, y) =>
        set({
          project: { ...get().project, blocks: upd(get().project.blocks, id, { x, y }) },
        }),
      removeBlock: (id) => {
        const p = get().project;
        set({
          project: touch({
            ...p,
            blocks: rem(p.blocks, id),
            nets: p.nets.filter((n) => n.sourceBlockId !== id && !n.targetBlockIds.includes(id)),
          }),
          selectedBlockId: null,
        });
      },
      setBlockStatus: (id, status) =>
        set({ project: touch({ ...get().project, blocks: upd(get().project.blocks, id, { status }) }) }),

      addNet: (net) =>
        set({ project: touch({ ...get().project, nets: [...get().project.nets, { ...net, id: genId("net") }] }) }),
      updateNet: (id, patch) =>
        set({ project: touch({ ...get().project, nets: upd(get().project.nets, id, patch) }) }),
      removeNet: (id) =>
        set({ project: touch({ ...get().project, nets: rem(get().project.nets, id) }), selectedNetId: null }),

      updateComponent: (id, patch) =>
        set({ project: touch({ ...get().project, bom: upd(get().project.bom, id, patch) }) }),
      addComponent: () => {
        const p = get().project;
        const item: Component = {
          id: genId("bom"),
          blockId: p.blocks[0]?.id ?? "",
          reference: "?",
          category: "New part",
          candidatePart: "",
          required: true,
          quantity: 1,
          risk: "low",
        };
        set({ project: touch({ ...p, bom: [...p.bom, item] }) });
      },
      removeComponent: (id) => set({ project: touch({ ...get().project, bom: rem(get().project.bom, id) }) }),

      updatePin: (id, patch) =>
        set({ project: touch({ ...get().project, pinMap: upd(get().project.pinMap, id, patch) }) }),

      addTestPoint: () => {
        const p = get().project;
        const tp: TestPoint = { id: genId("tp"), label: "TP_NEW", signal: "", reason: "", required: false };
        set({ project: touch({ ...p, testPoints: [...p.testPoints, tp] }) });
      },
      updateTestPoint: (id, patch) =>
        set({ project: touch({ ...get().project, testPoints: upd(get().project.testPoints, id, patch) }) }),
      removeTestPoint: (id) =>
        set({ project: touch({ ...get().project, testPoints: rem(get().project.testPoints, id) }) }),

      regenerateReviewQuestions: () =>
        set({ project: touch({ ...get().project, reviewQuestions: generateReviewQuestions(get().project) }) }),

      addCopilotMessage: (message) => set({ copilotMessages: [...get().copilotMessages, message] }),
      resetCopilot: () => set({ copilotMessages: [WELCOME_MESSAGE()] }),
      setCopilotFindings: (findings) => set({ copilotFindings: findings }),

      applyCopilotAction: (action) => {
        const p = get().project;
        switch (action.actionType) {
          case "add_note": {
            if (!action.blockId || !action.note) return "Nothing to add.";
            const block = p.blocks.find((b) => b.id === action.blockId);
            const existing = block?.notes ?? "";
            const notes = existing.includes(action.note) ? existing : `${existing}${existing ? " " : ""}${action.note}`.trim();
            set({ project: touch({ ...p, blocks: upd(p.blocks, action.blockId, { notes }) }) });
            return `Added note to ${block?.name ?? "block"}.`;
          }
          case "add_review_question": {
            if (!action.question) return "No question provided.";
            if (p.reviewQuestions.some((q) => q.question === action.question)) return "That question already exists.";
            set({ project: touch({ ...p, reviewQuestions: [...p.reviewQuestions, { id: genId("q"), question: action.question, relatedBlockIds: [] }] }) });
            return "Added a review question.";
          }
          case "defer_block": {
            if (!action.blockId) return "No block specified.";
            const block = p.blocks.find((b) => b.id === action.blockId);
            set({ project: touch({ ...p, blocks: upd(p.blocks, action.blockId, { status: "deferred" }) }) });
            return `Marked "${block?.name ?? "block"}" as deferred.`;
          }
          case "add_risk": {
            if (!action.risk) return "No risk provided.";
            if (p.risks.some((r) => r.title.toLowerCase() === action.risk!.title.toLowerCase())) return "That risk is already recorded.";
            set({
              project: touch({
                ...p,
                risks: [...p.risks, { id: genId("risk"), title: action.risk.title, severity: action.risk.severity, affectedBlockIds: [], description: action.risk.description, mitigation: action.risk.mitigation, status: "open" }],
              }),
            });
            return "Added a risk to the register.";
          }
          case "add_validation_tag": {
            if (!action.blockId || !action.validationTag) return "Nothing to tag.";
            const block = p.blocks.find((b) => b.id === action.blockId);
            if (!block) return "Block not found.";
            if (block.validationTags.includes(action.validationTag)) return "Tag already present.";
            set({ project: touch({ ...p, blocks: upd(p.blocks, action.blockId, { validationTags: [...block.validationTags, action.validationTag] }) }) });
            return "Added a validation tag.";
          }
          case "add_test_point": {
            if (!action.testPoint) return "No test point provided.";
            if (p.testPoints.some((t) => t.label === action.testPoint!.label)) return "That test point already exists.";
            set({
              project: touch({
                ...p,
                testPoints: [...p.testPoints, { id: genId("tp"), label: action.testPoint.label, signal: action.testPoint.signal, reason: action.testPoint.reason, locationBlockId: action.testPoint.locationBlockId, required: true }],
              }),
            });
            return `Added test point ${action.testPoint.label}.`;
          }
          case "export_review_pack":
            set({ section: "export" });
            return "Opened the Export panel.";
          case "copy_text":
          case "none":
          default:
            return "";
        }
      },
      requestCopilotIntent: (intent) => set({ pendingCopilotIntent: intent, section: "copilot" }),
      consumeCopilotIntent: () => {
        const intent = get().pendingCopilotIntent;
        if (intent) set({ pendingCopilotIntent: null });
        return intent;
      },

      resetLayout: () => {
        const p = get().project;
        const positions = autoLayout(p);
        const map = new Map(positions.map((pos) => [pos.id, pos]));
        set({
          project: touch({
            ...p,
            blocks: p.blocks.map((b) => {
              const pos = map.get(b.id);
              return pos ? { ...b, x: pos.x, y: pos.y } : b;
            }),
          }),
        });
      },
      toggleGrid: () => set({ showGrid: !get().showGrid }),
      toggleLabels: () => set({ showLabels: !get().showLabels }),
      toggleOptional: () => set({ showOptional: !get().showOptional }),

      updateDecision: (id, patch) =>
        set({ project: touch({ ...get().project, decisions: upd(get().project.decisions, id, patch) }) }),

      applyDecisionRecommendation: (id) => {
        const { project, message } = applyDecision(get().project, id);
        set({ project: touch(project) });
        return message;
      },

      updateEdaMapping: (id, patch) =>
        set({ edaMappings: upd(get().edaMappings, id, patch) }),
      resetEdaMappings: () =>
        set({ edaMappings: buildDefaultEdaMappings(get().project) }),

      updateComponentEntry: (id, patch) => {
        const library = get().componentLibrary.map((e) => (e.id === id ? { ...e, ...patch } : e));
        const project = get().project;
        const mappings = get().componentMappings.map((m) => refreshMapping(project, library, m));
        set({ componentLibrary: library, componentMappings: mappings });
      },
      updateComponentMapping: (blockId, patch) => {
        const project = get().project;
        const library = get().componentLibrary;
        const mappings = get().componentMappings.map((m) =>
          m.blockId === blockId ? refreshMapping(project, library, { ...m, ...patch }) : m,
        );
        set({ componentMappings: mappings });
      },
      selectComponentForBlock: (blockId, entryId) => {
        const project = get().project;
        // Selecting an entry marks it selected in the library; deselect leaves status.
        const library = entryId
          ? get().componentLibrary.map((e) => (e.id === entryId ? { ...e, selectionStatus: "selected" as const } : e))
          : get().componentLibrary;
        const mappings = get().componentMappings.map((m) =>
          m.blockId === blockId ? refreshMapping(project, library, { ...m, selectedEntryId: entryId }) : m,
        );
        set({ componentLibrary: library, componentMappings: mappings });
      },
      resetComponentMapping: () =>
        set({
          componentLibrary: buildComponentLibrary(),
          componentMappings: buildComponentMappings(get().project, buildComponentLibrary()),
        }),

      updatePcbConstraint: (id, patch) =>
        set({ pcbConstraints: upd(get().pcbConstraints, id, patch) }),
      updatePcbBoard: (patch) =>
        set({ pcbBoard: { ...get().pcbBoard, ...patch } }),
      resetPcbConstraints: () =>
        set({ pcbConstraints: buildPcbConstraints(get().project), pcbBoard: { ...DEFAULT_PCB_BOARD } }),

      updateFirmwareConfig: (patch) =>
        set({ firmwareConfig: { ...get().firmwareConfig, ...patch } }),
      updateFirmwarePins: (patch) =>
        set({ firmwareConfig: { ...get().firmwareConfig, pins: { ...get().firmwareConfig.pins, ...patch } } }),
      resetFirmwareConfig: () =>
        set({ firmwareConfig: buildDefaultFirmwareConfig(get().project) }),

      updateTelemetryContract: (patch) =>
        set({ telemetryContract: { ...get().telemetryContract, ...patch } }),
      updateTelemetryField: (name, patch) => {
        const c = get().telemetryContract;
        const map = (list: TelemetryField[]) => list.map((f) => (f.name === name ? { ...f, ...patch } : f));
        set({
          telemetryContract: {
            ...c,
            telemetryFields: map(c.telemetryFields),
            statusFields: map(c.statusFields),
            derivedFields: map(c.derivedFields),
          },
        });
      },
      resetTelemetryContract: () =>
        set({ telemetryContract: buildDefaultTelemetryContract(get().project) }),

      updateTestCase: (id, patch) =>
        set({ testPlan: { ...get().testPlan, testCases: get().testPlan.testCases.map((c) => (c.id === id ? { ...c, ...patch } : c)) } }),
      addTestCase: (phaseId) => {
        const plan = get().testPlan;
        const c = newTestCase(phaseId);
        const testCases = [...plan.testCases, c];
        const testPhases = plan.testPhases.map((p) => (p.id === phaseId ? { ...p, testCaseIds: [...p.testCaseIds, c.id] } : p));
        set({ testPlan: { ...plan, testCases, testPhases } });
      },
      removeTestCase: (id) => {
        const plan = get().testPlan;
        set({
          testPlan: {
            ...plan,
            testCases: plan.testCases.filter((c) => c.id !== id),
            testPhases: plan.testPhases.map((p) => ({ ...p, testCaseIds: p.testCaseIds.filter((x) => x !== id) })),
          },
        });
      },
      updateTestPlan: (patch) =>
        set({ testPlan: { ...get().testPlan, ...patch } }),
      resetTestPlan: () =>
        set({ testPlan: buildDefaultTestPlan(get().project) }),

      updatePilotPack: (patch) =>
        set({ pilotPack: { ...get().pilotPack, ...patch } }),
      toggleRequiredInput: (id) =>
        set({ pilotPack: { ...get().pilotPack, requiredInputs: get().pilotPack.requiredInputs.map((r) => (r.id === id ? { ...r, provided: !r.provided } : r)) } }),
      toggleManufacturingFile: (id) =>
        set({ pilotPack: { ...get().pilotPack, manufacturingFiles: get().pilotPack.manufacturingFiles.map((m) => (m.id === id ? { ...m, provided: !m.provided } : m)) } }),
      setRiskGateStatus: (id, status) =>
        set({ pilotPack: { ...get().pilotPack, riskGates: get().pilotPack.riskGates.map((g) => (g.id === id ? { ...g, status } : g)) } }),
      resetPilotPack: () =>
        set({ pilotPack: buildDefaultPilotPack(get().project) }),

      updateRequirement: (id, patch) =>
        set({
          traceabilityRequirements: get().traceabilityRequirements.map((r) =>
            r.id === id ? { ...r, ...patch, updatedAt: nowIso() } : r,
          ),
        }),
      acceptSuggestedLink: (link) => {
        const links = get().traceabilityLinks;
        if (links.some((l) => l.requirementId === link.requirementId && l.targetType === link.targetType && l.targetId === link.targetId)) return;
        set({ traceabilityLinks: [...links, link] });
      },
      acceptSuggestedLinks: (incoming) => {
        const links = [...get().traceabilityLinks];
        for (const link of incoming) {
          if (!links.some((l) => l.requirementId === link.requirementId && l.targetType === link.targetType && l.targetId === link.targetId)) {
            links.push(link);
          }
        }
        set({ traceabilityLinks: links });
      },
      removeTraceLink: (id) =>
        set({ traceabilityLinks: get().traceabilityLinks.filter((l) => l.id !== id) }),
      resetTraceability: () =>
        set({ traceabilityRequirements: buildDefaultBloomiiRequirements(), traceabilityLinks: [] }),

      createRevision: (input) => {
        const rev = createRevisionFromProject(revDepsOf(get()), input);
        set({ revisions: [...get().revisions, rev], currentRevisionId: rev.id });
      },
      snapshotCurrentRevision: () => {
        const id = get().currentRevisionId;
        const snapshot = buildSnapshot(revDepsOf(get()));
        set({ revisions: get().revisions.map((r) => (r.id === id ? { ...r, snapshot, updatedAt: nowIso() } : r)) });
      },
      setRevisionStatus: (id, status) =>
        set({ revisions: get().revisions.map((r) => (r.id === id ? { ...r, status, updatedAt: nowIso() } : r)) }),
      updateRevision: (id, patch) =>
        set({ revisions: get().revisions.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowIso() } : r)) }),
      setCurrentRevision: (id) => set({ currentRevisionId: id }),
      addChangeRequest: (revisionId, patch) => {
        const change = newChangeRequest(revisionId, get().hardwareChanges, patch);
        set({
          hardwareChanges: [...get().hardwareChanges, change],
          revisions: get().revisions.map((r) => (r.id === revisionId ? { ...r, changeIds: [...r.changeIds, change.id], updatedAt: nowIso() } : r)),
        });
      },
      updateChange: (id, patch) =>
        set({ hardwareChanges: get().hardwareChanges.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowIso() } : c)) }),
      removeChange: (id) =>
        set({
          hardwareChanges: rem(get().hardwareChanges, id),
          revisions: get().revisions.map((r) => ({ ...r, changeIds: r.changeIds.filter((x) => x !== id) })),
        }),
      restoreRevisionSnapshot: (id) => {
        const rev = get().revisions.find((r) => r.id === id);
        if (!rev?.snapshot) return;
        const snap = rev.snapshot;
        const cl = <T,>(v: T): T => structuredClone(v);
        set({
          project: touch({
            ...get().project,
            blocks: cl(snap.blocks),
            nets: cl(snap.nets),
            components: cl(snap.components),
            powerRails: cl(snap.powerRails),
            connectors: [...snap.connectors],
            pinMap: cl(snap.pinMap),
            testPoints: cl(snap.testPoints),
            bom: cl(snap.bom),
            risks: cl(snap.risks),
            decisions: cl(snap.decisions),
          }),
          pcbConstraints: cl(snap.pcbConstraints),
          firmwareConfig: cl(snap.firmwareConfig),
          telemetryContract: cl(snap.telemetryContract),
          traceabilityRequirements: cl(snap.requirements),
          currentRevisionId: id,
        });
      },
      resetRevisions: () =>
        set({ revisions: buildDefaultBloomiiRevisions(), hardwareChanges: [], currentRevisionId: DEFAULT_CURRENT_REVISION_ID }),

      importExpertFeedback: (input) => {
        const s = get();
        const result = importFeedback(expertCtxOf(s), input, {
          sessions: s.expertReviewSessions,
          items: s.expertFeedbackItems,
          actions: s.expertActions,
        });
        set({
          expertReviewSessions: [...s.expertReviewSessions, result.session],
          expertFeedbackItems: [...s.expertFeedbackItems, ...result.items],
          expertActions: [...s.expertActions, ...result.actions],
          activeExpertSessionId: result.session.id,
        });
        return `Imported ${result.items.length} feedback item(s) as ${result.session.reviewCode}.`;
      },
      updateFeedbackItem: (id, patch) =>
        set({ expertFeedbackItems: get().expertFeedbackItems.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: nowIso() } : i)) }),
      updateExpertSession: (id, patch) =>
        set({ expertReviewSessions: get().expertReviewSessions.map((se) => (se.id === id ? { ...se, ...patch } : se)) }),
      updateExpertAction: (id, patch) =>
        set({ expertActions: get().expertActions.map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
      setActiveExpertSession: (id) => set({ activeExpertSessionId: id }),
      removeExpertSession: (id) => {
        const items = get().expertFeedbackItems.filter((i) => i.sessionId === id).map((i) => i.id);
        set({
          expertReviewSessions: rem(get().expertReviewSessions, id),
          expertFeedbackItems: get().expertFeedbackItems.filter((i) => i.sessionId !== id),
          expertActions: get().expertActions.filter((a) => !items.includes(a.feedbackItemId)),
          activeExpertSessionId: get().activeExpertSessionId === id ? null : get().activeExpertSessionId,
        });
      },
      resetExpertReview: () =>
        set({ expertReviewSessions: [], expertFeedbackItems: [], expertActions: [], activeExpertSessionId: null }),

      applyExpertAction: (id) => {
        const s = get();
        const action = s.expertActions.find((a) => a.id === id);
        if (!action) return "Action not found.";
        const item = s.expertFeedbackItems.find((i) => i.id === action.feedbackItemId);
        if (!item) return "Feedback not found.";

        let message = "";
        let linkedChangeId = action.linkedChangeId;
        const itemPatch: Partial<ExpertFeedbackItem> = {};
        let testPlan = s.testPlan;
        let pcbConstraints = s.pcbConstraints;
        let project = s.project;
        let componentMappings = s.componentMappings;
        let hardwareChanges = s.hardwareChanges;
        let revisions = s.revisions;
        let fmeaItems = s.fmeaItems;

        // Concrete, confirmed artifact creation.
        if (action.actionType === "add_test") {
          const base = newTestCase("phase_pcb");
          const tc: TestCase = { ...base, title: item.title, purpose: item.summary, category: TEST_CATEGORY_BY_FEEDBACK[item.category] ?? "power", relatedBlocks: item.relatedBlockIds, priority: item.severity === "critical" || item.severity === "major" ? "must" : "should", notes: `From expert feedback ${item.feedbackCode}.` };
          testPlan = { ...testPlan, testCases: [...testPlan.testCases, tc], testPhases: testPlan.testPhases.map((p) => (p.id === "phase_pcb" ? { ...p, testCaseIds: [...p.testCaseIds, tc.id] } : p)) };
          itemPatch.relatedTestCaseIds = [...new Set([...item.relatedTestCaseIds, tc.id])];
          message = `Added test case ${tc.id}.`;
        } else if (action.actionType === "update_pcb_constraint") {
          const severity: PcbSeverity = item.severity === "critical" ? "critical" : item.severity === "info" || item.severity === "suggestion" ? "info" : "warning";
          const priority: PcbPriority = item.severity === "critical" || item.severity === "major" ? "must" : "should";
          const constraint: PcbConstraint = {
            id: genId("pcb_erv"),
            title: item.title,
            category: PCB_CATEGORY_BY_FEEDBACK[item.category] ?? "board_outline",
            priority,
            severity,
            appliesToBlockIds: item.relatedBlockIds,
            appliesToComponentIds: item.relatedComponentIds,
            appliesToNets: item.relatedNetIds,
            description: item.summary,
            rationale: `Raised in expert feedback ${item.feedbackCode}.`,
            implementationGuidance: [],
            verificationMethod: [],
            status: "needs_expert_review",
            notes: `From expert feedback ${item.feedbackCode}.`,
          };
          pcbConstraints = [...pcbConstraints, constraint];
          itemPatch.relatedPcbConstraintIds = [...new Set([...item.relatedPcbConstraintIds, constraint.id])];
          message = `Added PCB constraint "${constraint.title}".`;
        } else if (action.actionType === "document_risk") {
          const risk: Risk = {
            id: genId("risk"),
            title: item.title,
            severity: RISK_SEVERITY_BY_FEEDBACK[item.severity],
            affectedBlockIds: item.relatedBlockIds,
            description: `${item.summary} (expert feedback ${item.feedbackCode}).`,
            mitigation: "",
            status: "open",
          };
          project = { ...project, risks: [...project.risks, risk] };
          itemPatch.relatedRiskIds = [...new Set([...item.relatedRiskIds, risk.id])];
          message = `Recorded risk "${risk.title}".`;
        } else if (action.actionType === "update_fmea") {
          const fmea = newFmeaItem(fmeaItems, {
            subsystem: FEEDBACK_TO_FMEA_SUBSYSTEM[item.category],
            failureMode: item.title,
            effect: item.summary,
            severity: item.severity === "critical" ? 9 : item.severity === "major" ? 8 : 6,
            occurrence: 4,
            detection: 5,
            linkedBlockIds: item.relatedBlockIds,
            linkedRequirementIds: item.relatedRequirementIds,
            linkedExpertFeedbackIds: [item.feedbackCode],
            notes: `From expert feedback ${item.feedbackCode}.`,
          });
          fmeaItems = [...fmeaItems, fmea];
          itemPatch.relatedFmeaItemIds = [...new Set([...item.relatedFmeaItemIds, fmea.id])];
          message = `Recorded FMEA item ${fmea.fmeaCode}.`;
        } else if (action.actionType === "update_component") {
          const bid = item.relatedBlockIds[0];
          if (bid) {
            componentMappings = componentMappings.map((m) => (m.blockId === bid ? { ...m, warnings: [...new Set([...m.warnings, `Expert feedback ${item.feedbackCode}: ${item.summary}`])] } : m));
            message = `Added a component-mapping warning to ${bid}.`;
          } else {
            message = "No mapped block to warn on.";
          }
        }

        // Change request for project-modifying actions (revision manager integration).
        if (action.actionType !== "ask_followup" && action.actionType !== "no_action") {
          const change = newChangeRequest(s.currentRevisionId, hardwareChanges, {
            title: action.title,
            description: item.summary,
            changeType: CHANGE_TYPE_BY_ACTION[action.actionType] ?? "modified",
            reason: "expert_feedback",
            affectedArtifactTypes: artifactsForCategory(item.category),
            expertFeedbackIds: [item.feedbackCode],
            requirementsAffected: item.relatedRequirementIds,
            testsAffected: itemPatch.relatedTestCaseIds ?? item.relatedTestCaseIds,
            riskReduced: item.severity === "critical" || item.severity === "major" ? item.title : "",
            critical: item.severity === "critical",
          });
          hardwareChanges = [...hardwareChanges, change];
          revisions = revisions.map((r) => (r.id === s.currentRevisionId ? { ...r, changeIds: [...r.changeIds, change.id], updatedAt: nowIso() } : r));
          linkedChangeId = change.id;
          if (!message) message = `Created change request ${change.changeCode}.`;
        }

        const newStatus: ExpertFeedbackItem["status"] =
          action.actionType === "ask_followup" ? "needs_clarification" : action.actionType === "defer_feature" ? "deferred" : action.actionType === "no_action" ? "triaged" : "accepted";

        set({
          testPlan,
          pcbConstraints,
          project: touch(project),
          componentMappings,
          hardwareChanges,
          revisions,
          fmeaItems,
          expertActions: s.expertActions.map((a) => (a.id === id ? { ...a, status: "done", linkedChangeId } : a)),
          expertFeedbackItems: s.expertFeedbackItems.map((i) => (i.id === item.id ? { ...i, ...itemPatch, status: newStatus, founderDecision: i.founderDecision || `Applied ${action.actionCode}`, updatedAt: nowIso() } : i)),
        });
        return message || `Applied ${action.actionCode}.`;
      },

      addRisk: (risk) => {
        const id = genId("risk");
        set({ project: touch({ ...get().project, risks: [...get().project.risks, { ...risk, id }] }) });
        return id;
      },
      addPcbConstraintItem: (constraint) =>
        set({ pcbConstraints: [...get().pcbConstraints, constraint] }),
      addTestCaseWith: (phaseId, patch) => {
        const plan = get().testPlan;
        const tc: TestCase = { ...newTestCase(phaseId), ...patch };
        set({ testPlan: { ...plan, testCases: [...plan.testCases, tc], testPhases: plan.testPhases.map((p) => (p.id === phaseId ? { ...p, testCaseIds: [...p.testCaseIds, tc.id] } : p)) } });
        return tc.id;
      },

      updateFmeaItem: (id, patch) =>
        set({ fmeaItems: get().fmeaItems.map((i) => (i.id === id ? rescoreItem({ ...i, ...patch, updatedAt: nowIso() }) : i)) }),
      addFmeaItem: (patch) => {
        const item = newFmeaItem(get().fmeaItems, patch);
        set({ fmeaItems: [...get().fmeaItems, item] });
        return item.id;
      },
      removeFmeaItem: (id) => set({ fmeaItems: rem(get().fmeaItems, id) }),
      setFmeaMitigationStatus: (id, status) =>
        set({ fmeaItems: get().fmeaItems.map((i) => (i.id === id ? { ...i, mitigationStatus: status, updatedAt: nowIso() } : i)) }),
      createFmeaTestCase: (fmeaId) => {
        const s = get();
        const item = s.fmeaItems.find((i) => i.id === fmeaId);
        if (!item) return "";
        const phaseId = fmeaTestPhase(item.dueStage);
        const tc: TestCase = {
          ...newTestCase(phaseId),
          title: `Verify: ${item.failureMode}`,
          category: FMEA_TEST_CATEGORY[item.subsystem] ?? "power",
          priority: item.criticality === "critical" || item.criticality === "high" ? "must" : "should",
          relatedBlocks: item.linkedBlockIds,
          purpose: item.effect,
          notes: `Risk-based test for ${item.fmeaCode}.`,
        };
        set({
          testPlan: { ...s.testPlan, testCases: [...s.testPlan.testCases, tc], testPhases: s.testPlan.testPhases.map((p) => (p.id === phaseId ? { ...p, testCaseIds: [...p.testCaseIds, tc.id] } : p)) },
          fmeaItems: s.fmeaItems.map((i) => (i.id === fmeaId ? { ...i, linkedTestCaseIds: [...new Set([...i.linkedTestCaseIds, tc.id])], updatedAt: nowIso() } : i)),
        });
        return tc.id;
      },
      createFmeaPcbConstraint: (fmeaId) => {
        const s = get();
        const item = s.fmeaItems.find((i) => i.id === fmeaId);
        if (!item) return "";
        const constraint: PcbConstraint = {
          id: genId("pcb_fmea"),
          title: `Mitigate ${item.fmeaCode}: ${item.failureMode}`,
          category: FMEA_PCB_CATEGORY[item.subsystem] ?? "board_outline",
          priority: item.criticality === "critical" || item.criticality === "high" ? "must" : "should",
          severity: item.criticality === "critical" ? "critical" : item.criticality === "low" ? "info" : "warning",
          appliesToBlockIds: item.linkedBlockIds,
          appliesToComponentIds: item.linkedComponentIds,
          appliesToNets: item.linkedNetIds,
          description: item.effect,
          rationale: `Mitigation for FMEA ${item.fmeaCode} (RPN ${item.rpn}).`,
          implementationGuidance: item.recommendedMitigations,
          verificationMethod: [],
          status: "needs_expert_review",
          notes: `From FMEA ${item.fmeaCode}.`,
        };
        set({
          pcbConstraints: [...s.pcbConstraints, constraint],
          fmeaItems: s.fmeaItems.map((i) => (i.id === fmeaId ? { ...i, linkedPcbConstraintIds: [...new Set([...i.linkedPcbConstraintIds, constraint.id])], updatedAt: nowIso() } : i)),
        });
        return constraint.id;
      },
      createFmeaRevisionChange: (fmeaId) => {
        const s = get();
        const item = s.fmeaItems.find((i) => i.id === fmeaId);
        if (!item) return "";
        const change = newChangeRequest(s.currentRevisionId, s.hardwareChanges, {
          title: `Mitigate ${item.fmeaCode}: ${item.failureMode}`,
          description: `${item.effect} Mitigations: ${item.recommendedMitigations.join("; ")}`,
          changeType: "risk_mitigation",
          reason: "risk_reduction",
          affectedArtifactTypes: ["fmea", "risk"],
          riskReduced: item.failureMode,
          critical: item.criticality === "critical",
        });
        set({
          hardwareChanges: [...s.hardwareChanges, change],
          revisions: s.revisions.map((r) => (r.id === s.currentRevisionId ? { ...r, changeIds: [...r.changeIds, change.id], updatedAt: nowIso() } : r)),
          fmeaItems: s.fmeaItems.map((i) => (i.id === fmeaId ? { ...i, linkedRevisionIds: [...new Set([...i.linkedRevisionIds, s.currentRevisionId])], updatedAt: nowIso() } : i)),
        });
        return change.id;
      },
      resetFmea: () => set({ fmeaItems: buildDefaultBloomiiFmea() }),

      updateElectricalAssumption: (id, patch) =>
        set({ electricalAssumptions: get().electricalAssumptions.map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
      addElectricalAssumption: () =>
        set({ electricalAssumptions: [...get().electricalAssumptions, { id: genId("asm"), name: "New assumption", category: "power", value: 0, unit: "mA", source: "user", confidence: "low", notes: "" }] }),
      removeElectricalAssumption: (id) =>
        set({ electricalAssumptions: rem(get().electricalAssumptions, id) }),
      updatePowerConsumer: (id, patch) =>
        set({ powerConsumers: get().powerConsumers.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
      addPowerConsumer: () =>
        set({ powerConsumers: [...get().powerConsumers, { id: genId("pc"), name: "New consumer", relatedBlockId: "", voltage: 3.3, activeCurrentMa: 0, peakCurrentMa: 0, sleepCurrentMa: 0, activeDutyCyclePercent: 100, notes: "", confidence: "low" }] }),
      removePowerConsumer: (id) =>
        set({ powerConsumers: rem(get().powerConsumers, id) }),
      updateRegulatorInput: (patch) => set({ regulatorInput: { ...get().regulatorInput, ...patch } }),
      updateBatteryInput: (patch) => set({ batteryInput: { ...get().batteryInput, ...patch } }),
      updateI2cInput: (patch) => set({ i2cInput: { ...get().i2cInput, ...patch } }),
      updateAdcInput: (patch) => set({ adcInput: { ...get().adcInput, ...patch } }),
      updateLedInput: (patch) => set({ ledInput: { ...get().ledInput, ...patch } }),
      resetElectrical: () =>
        set({
          electricalAssumptions: buildDefaultAssumptions(),
          powerConsumers: buildDefaultConsumers(),
          regulatorInput: buildDefaultRegulatorInput(),
          batteryInput: buildDefaultBatteryInput(),
          i2cInput: buildDefaultI2cInput(),
          adcInput: buildDefaultAdcInput(),
          ledInput: buildDefaultLedInput(),
        }),

      updateEnclosureConcept: (patch) =>
        set({ enclosureConcept: { ...get().enclosureConcept, ...patch } }),
      updateMechanicalConstraint: (id, patch) =>
        set({ mechanicalConstraints: get().mechanicalConstraints.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
      addMechanicalConstraint: () =>
        set({ mechanicalConstraints: [...get().mechanicalConstraints, newMechanicalConstraint()] }),
      removeMechanicalConstraint: (id) =>
        set({ mechanicalConstraints: rem(get().mechanicalConstraints, id) }),
      updateMechanicalRisk: (id, patch) =>
        set({ mechanicalRisks: get().mechanicalRisks.map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
      createPcbFromMechanical: (constraintId) => {
        const s = get();
        const c = s.mechanicalConstraints.find((x) => x.id === constraintId);
        if (!c) return "";
        const constraint: PcbConstraint = {
          id: genId("pcb_mech"),
          title: c.title,
          category: MECH_PCB_CATEGORY[c.category],
          priority: c.priority,
          severity: c.severity,
          appliesToBlockIds: c.relatedBlockIds,
          appliesToComponentIds: c.relatedComponentIds,
          appliesToNets: [],
          description: c.description,
          rationale: c.rationale,
          implementationGuidance: c.designGuidance,
          verificationMethod: c.verificationMethod,
          status: "needs_expert_review",
          notes: `From mechanical constraint ${c.id}.`,
        };
        set({
          pcbConstraints: [...s.pcbConstraints, constraint],
          mechanicalConstraints: s.mechanicalConstraints.map((x) => (x.id === constraintId ? { ...x, relatedPcbConstraintIds: [...new Set([...x.relatedPcbConstraintIds, constraint.id])], status: "needs_pcb_review" } : x)),
        });
        return constraint.id;
      },
      createFmeaFromMechanicalRisk: (riskId) => {
        const s = get();
        const r = s.mechanicalRisks.find((x) => x.id === riskId);
        if (!r) return "";
        const fmea = newFmeaItem(s.fmeaItems, {
          subsystem: "enclosure",
          failureMode: r.title,
          effect: r.description,
          severity: r.severity === "critical" ? 8 : r.severity === "warning" ? 6 : 4,
          occurrence: 5,
          detection: 5,
          recommendedMitigations: r.mitigation ? [r.mitigation] : [],
          notes: `From mechanical risk ${r.id}.`,
        });
        set({
          fmeaItems: [...s.fmeaItems, fmea],
          mechanicalRisks: s.mechanicalRisks.map((x) => (x.id === riskId ? { ...x, relatedFmeaItemIds: [...new Set([...x.relatedFmeaItemIds, fmea.id])], status: "planned" } : x)),
        });
        return fmea.id;
      },
      createTestFromMechanical: (constraintId) => {
        const s = get();
        const c = s.mechanicalConstraints.find((x) => x.id === constraintId);
        if (!c) return "";
        const tc: TestCase = {
          ...newTestCase("phase_enclosure"),
          title: `Verify: ${c.title}`,
          category: "enclosure_environment",
          priority: c.priority === "must" ? "must" : "should",
          relatedBlocks: c.relatedBlockIds,
          purpose: c.description,
          notes: `From mechanical constraint ${c.id}.`,
        };
        set({
          testPlan: { ...s.testPlan, testCases: [...s.testPlan.testCases, tc], testPhases: s.testPlan.testPhases.map((p) => (p.id === "phase_enclosure" ? { ...p, testCaseIds: [...p.testCaseIds, tc.id] } : p)) },
          mechanicalConstraints: s.mechanicalConstraints.map((x) => (x.id === constraintId ? { ...x, relatedTestCaseIds: [...new Set([...x.relatedTestCaseIds, tc.id])], status: "prototype_test_required" } : x)),
        });
        return tc.id;
      },
      resetMechanical: () =>
        set({ enclosureConcept: buildDefaultEnclosureConcept(), mechanicalConstraints: buildDefaultMechanicalConstraints(), mechanicalRisks: buildDefaultMechanicalRisks() }),

      updateCalibrationProcedure: (id, patch) =>
        set({ calibrationProcedures: get().calibrationProcedures.map((p) => (p.id === id ? { ...p, ...patch } : p)) }),
      addCalibrationProcedure: () =>
        set({ calibrationProcedures: [...get().calibrationProcedures, newCalibrationProcedure()] }),
      removeCalibrationProcedure: (id) =>
        set({ calibrationProcedures: rem(get().calibrationProcedures, id) }),
      updateDataQualityRule: (id, patch) =>
        set({ dataQualityRules: get().dataQualityRules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
      addDataQualityRule: () =>
        set({ dataQualityRules: [...get().dataQualityRules, newDataQualityRule()] }),
      removeDataQualityRule: (id) =>
        set({ dataQualityRules: rem(get().dataQualityRules, id) }),
      updatePlausibilityRange: (id, patch) =>
        set({ plausibilityRanges: get().plausibilityRanges.map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
      updateSensorTrust: (sensorType, patch) =>
        set({ sensorTrustStates: get().sensorTrustStates.map((t) => (t.sensorType === sensorType ? { ...t, ...patch } : t)) }),
      createTestFromCalibration: (procedureId) => {
        const s = get();
        const proc = s.calibrationProcedures.find((p) => p.id === procedureId);
        if (!proc) return "";
        const phaseId = STAGE_TO_PHASE[proc.stage];
        const tc: TestCase = {
          ...newTestCase(phaseId),
          title: `Calibration: ${proc.title}`,
          category: (SENSOR_TO_TEST_CATEGORY[proc.sensorType] as TestCase["category"]),
          priority: "should",
          relatedBlocks: proc.relatedBlockIds,
          purpose: proc.purpose,
          steps: proc.steps,
          dataToRecord: proc.dataToRecord,
          passCriteria: proc.passCriteria,
          failCriteria: proc.failCriteria,
          notes: `From calibration procedure ${proc.code}.`,
        };
        set({
          testPlan: { ...s.testPlan, testCases: [...s.testPlan.testCases, tc], testPhases: s.testPlan.testPhases.map((p) => (p.id === phaseId ? { ...p, testCaseIds: [...p.testCaseIds, tc.id] } : p)) },
          calibrationProcedures: s.calibrationProcedures.map((p) => (p.id === procedureId ? { ...p, relatedTestCaseIds: [...new Set([...p.relatedTestCaseIds, tc.id])] } : p)),
        });
        return tc.id;
      },
      createFmeaFromDataQualityRule: (ruleId) => {
        const s = get();
        const r = s.dataQualityRules.find((x) => x.id === ruleId);
        if (!r) return "";
        const subsystemBySignal: Record<string, FmeaItem["subsystem"]> = {
          temperature_c: "temp_humidity_sensor",
          humidity_percent: "temp_humidity_sensor",
          soil_moisture_raw: "soil_probe",
          soil_moisture_status: "soil_probe",
          light_level_raw: "light_sensor",
          signal_strength: "wifi_rf",
          received_at: "telemetry",
          power_status: "power",
        };
        const fmea = newFmeaItem(s.fmeaItems, {
          subsystem: subsystemBySignal[r.signal] ?? "telemetry",
          failureMode: r.title,
          effect: r.description,
          severity: r.severity === "critical" ? 8 : r.severity === "error" ? 7 : r.severity === "warning" ? 6 : 4,
          occurrence: 4,
          detection: 5,
          recommendedMitigations: [r.firmwareImplication, r.telemetryImplication].filter(Boolean),
          notes: `From data-quality rule ${r.ruleCode}.`,
        });
        set({ fmeaItems: [...s.fmeaItems, fmea] });
        return fmea.id;
      },
      resetSensorQuality: () =>
        set({
          calibrationProcedures: buildDefaultCalibrationProcedures(),
          dataQualityRules: buildDefaultDataQualityRules(),
          sensorQualityFlags: buildDefaultQualityFlags(),
          calibrationLogTemplates: buildDefaultLogTemplates(),
          plausibilityRanges: buildDefaultPlausibilityRanges(),
          sensorTrustStates: buildDefaultTrustStates(),
        }),

      addDevice: () =>
        set({ prototypeDevices: [...get().prototypeDevices, newDevice(get().prototypeDevices, get().currentRevisionId)] }),
      updateDevice: (id, patch) =>
        set({ prototypeDevices: get().prototypeDevices.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: nowIso() } : d)) }),
      removeDevice: (id) =>
        set({
          prototypeDevices: rem(get().prototypeDevices, id),
          bringupRuns: get().bringupRuns.filter((r) => r.deviceId !== id),
          bringupIssues: get().bringupIssues.filter((i) => i.deviceId !== id),
          currentBringupDeviceId: get().currentBringupDeviceId === id ? null : get().currentBringupDeviceId,
        }),
      importDeviceCsv: (text) => {
        const added = parseDeviceCsv(text, get().prototypeDevices, get().currentRevisionId);
        if (added.length) set({ prototypeDevices: [...get().prototypeDevices, ...added] });
        return `Imported ${added.length} device(s).`;
      },
      setCurrentBringupDevice: (id) => set({ currentBringupDeviceId: id }),
      createBringupRun: (deviceId) => {
        const s = get();
        const device = s.prototypeDevices.find((d) => d.id === deviceId);
        if (!device) return "";
        const run = newRun(device, s.bringupRuns, s.bringupChecklist);
        set({
          bringupRuns: [...s.bringupRuns, run],
          prototypeDevices: s.prototypeDevices.map((d) => (d.id === deviceId ? { ...d, bringupRunIds: [...d.bringupRunIds, run.id], updatedAt: nowIso() } : d)),
          currentBringupRunId: run.id,
          currentBringupDeviceId: deviceId,
        });
        return run.id;
      },
      updateBringupRun: (id, patch) =>
        set({ bringupRuns: get().bringupRuns.map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
      setCurrentBringupRun: (id) => set({ currentBringupRunId: id }),
      setChecklistResult: (runId, checklistItemId, patch) => {
        const s = get();
        const checklist = s.bringupChecklist;
        set({
          bringupRuns: s.bringupRuns.map((r) => {
            if (r.id !== runId) return r;
            const results = r.checklistItemResults.map((x) => (x.checklistItemId === checklistItemId ? { ...x, ...patch } : x));
            const updated = { ...r, checklistItemResults: results };
            return { ...updated, overallResult: deriveRunResult(updated, checklist) };
          }),
        });
      },
      addSerialLogToRun: (runId, text) =>
        set({ bringupRuns: get().bringupRuns.map((r) => (r.id === runId ? { ...r, serialLogs: [...r.serialLogs, text] } : r)) }),
      addBringupIssue: (patch) =>
        set({ bringupIssues: [...get().bringupIssues, newIssue(get().bringupIssues, patch)] }),
      updateBringupIssue: (id, patch) =>
        set({ bringupIssues: get().bringupIssues.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: nowIso() } : i)) }),
      createIssueFromChecklist: (runId, checklistItemId) => {
        const s = get();
        const run = s.bringupRuns.find((r) => r.id === runId);
        const item = s.bringupChecklist.find((c) => c.id === checklistItemId);
        if (!run || !item) return "";
        const issue = newIssue(s.bringupIssues, {
          deviceId: run.deviceId,
          runId,
          title: `${item.code} failed: ${item.title}`,
          description: item.failCriteria || item.expectedResult,
          severity: item.priority === "must" ? "high" : "medium",
          category: item.category,
          linkedFmeaItemIds: item.linkedFmeaItemIds,
          linkedRevisionIds: run.hardwareRevisionId ? [run.hardwareRevisionId] : [],
        });
        set({
          bringupIssues: [...s.bringupIssues, issue],
          bringupRuns: s.bringupRuns.map((r) => (r.id === runId ? { ...r, issuesCreated: [...r.issuesCreated, issue.id] } : r)),
          prototypeDevices: s.prototypeDevices.map((d) => (d.id === run.deviceId ? { ...d, linkedIssueIds: [...d.linkedIssueIds, issue.id] } : d)),
        });
        return issue.id;
      },
      createFmeaFromBringupIssue: (issueId) => {
        const s = get();
        const issue = s.bringupIssues.find((i) => i.id === issueId);
        if (!issue) return "";
        const subsystemByCategory: Record<ChecklistCategory, FmeaItem["subsystem"]> = {
          visual_inspection: "manufacturing",
          power: "power",
          flashing: "esp32_mcu",
          boot: "esp32_mcu",
          i2c: "esp32_mcu",
          temp_humidity: "temp_humidity_sensor",
          light: "light_sensor",
          soil_adc: "soil_probe",
          led_button: "user_handling",
          wifi: "wifi_rf",
          telemetry: "telemetry",
          debug: "manufacturing",
          enclosure: "enclosure",
          label_registry: "manufacturing",
          continuous_run: "power",
        };
        const fmea = newFmeaItem(s.fmeaItems, {
          subsystem: subsystemByCategory[issue.category] ?? "power",
          failureMode: issue.title,
          effect: issue.description,
          severity: issue.severity === "critical" ? 8 : issue.severity === "high" ? 7 : issue.severity === "medium" ? 5 : 3,
          occurrence: 4,
          detection: 4,
          linkedBlockIds: issue.linkedBlockIds,
          notes: `From bring-up issue ${issue.issueCode}.`,
        });
        set({
          fmeaItems: [...s.fmeaItems, fmea],
          bringupIssues: s.bringupIssues.map((i) => (i.id === issueId ? { ...i, linkedFmeaItemIds: [...new Set([...i.linkedFmeaItemIds, fmea.id])] } : i)),
        });
        return fmea.id;
      },
      resetBringup: () =>
        set({ prototypeDevices: buildDefaultBenchDevices(), bringupRuns: [], bringupChecklist: buildDefaultBringupChecklist(), bringupIssues: [], currentBringupDeviceId: null, currentBringupRunId: null }),

      updateComplianceArea: (id, patch) =>
        set({ complianceAreas: get().complianceAreas.map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
      addComplianceChecklistItem: (areaId) =>
        set({ complianceChecklist: [...get().complianceChecklist, newComplianceChecklistItem(areaId)] }),
      updateComplianceChecklistItem: (id, patch) =>
        set({ complianceChecklist: get().complianceChecklist.map((c) => (c.id === id ? { ...c, ...patch } : c)) }),
      removeComplianceChecklistItem: (id) =>
        set({ complianceChecklist: rem(get().complianceChecklist, id) }),
      addComplianceRisk: (patch) =>
        set({ complianceRisks: [...get().complianceRisks, newComplianceRisk(get().complianceRisks, patch)] }),
      updateComplianceRisk: (id, patch) =>
        set({ complianceRisks: get().complianceRisks.map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
      removeComplianceRisk: (id) =>
        set({ complianceRisks: rem(get().complianceRisks, id) }),
      createFmeaFromComplianceRisk: (riskId) => {
        const s = get();
        const risk = s.complianceRisks.find((r) => r.id === riskId);
        if (!risk) return "";
        const fmea = newFmeaItem(s.fmeaItems, {
          subsystem: "compliance_future",
          failureMode: risk.title,
          effect: risk.description,
          severity: risk.severity === "critical" ? 8 : risk.severity === "high" ? 7 : risk.severity === "medium" ? 5 : 3,
          occurrence: 3,
          detection: 5,
          linkedBlockIds: risk.relatedBlockIds,
          notes: `From compliance risk. ${risk.mitigation ? `Mitigation: ${risk.mitigation}` : ""}`.trim(),
        });
        set({ fmeaItems: [...s.fmeaItems, fmea] });
        return fmea.id;
      },
      resetCompliance: () =>
        set({ complianceAreas: buildDefaultComplianceAreas(), complianceChecklist: buildDefaultComplianceChecklist(), complianceRisks: buildDefaultComplianceRisks() }),

      addRuleSuppression: (supp) => set({ ruleSuppressions: [...get().ruleSuppressions, supp] }),
      removeRuleSuppression: (id) => set({ ruleSuppressions: rem(get().ruleSuppressions, id) }),
      resetRuleSuppressions: () => set({ ruleSuppressions: [] }),

      setCloudConfig: (patch) => set({ cloudConfig: { ...get().cloudConfig, ...patch } }),
      resetCloudConfig: () => set({ cloudConfig: { ...DEFAULT_CLOUD_CONFIG } }),
    }),
    {
      name: "bloomii-schematic-sketcher",
      version: 1,
      // R1: Agent Home is the new default landing. Move users who were still on
      // the previous default ("cockpit") — or have no stored section — onto it.
      migrate: (persisted, version) => {
        const state = persisted as { section?: Section } | undefined;
        if (state && version < 1 && (!state.section || state.section === "cockpit")) {
          state.section = "agentHome";
        }
        return state as never;
      },
      partialize: (state) => ({
        project: state.project,
        section: state.section,
        canvasView: state.canvasView,
        copilotFindings: state.copilotFindings,
        edaMappings: state.edaMappings,
        componentLibrary: state.componentLibrary,
        componentMappings: state.componentMappings,
        pcbConstraints: state.pcbConstraints,
        pcbBoard: state.pcbBoard,
        firmwareConfig: state.firmwareConfig,
        telemetryContract: state.telemetryContract,
        testPlan: state.testPlan,
        pilotPack: state.pilotPack,
        traceabilityRequirements: state.traceabilityRequirements,
        traceabilityLinks: state.traceabilityLinks,
        revisions: state.revisions,
        hardwareChanges: state.hardwareChanges,
        currentRevisionId: state.currentRevisionId,
        expertReviewSessions: state.expertReviewSessions,
        expertFeedbackItems: state.expertFeedbackItems,
        expertActions: state.expertActions,
        activeExpertSessionId: state.activeExpertSessionId,
        fmeaItems: state.fmeaItems,
        electricalAssumptions: state.electricalAssumptions,
        powerConsumers: state.powerConsumers,
        regulatorInput: state.regulatorInput,
        batteryInput: state.batteryInput,
        i2cInput: state.i2cInput,
        adcInput: state.adcInput,
        ledInput: state.ledInput,
        enclosureConcept: state.enclosureConcept,
        mechanicalConstraints: state.mechanicalConstraints,
        mechanicalRisks: state.mechanicalRisks,
        calibrationProcedures: state.calibrationProcedures,
        dataQualityRules: state.dataQualityRules,
        sensorQualityFlags: state.sensorQualityFlags,
        calibrationLogTemplates: state.calibrationLogTemplates,
        plausibilityRanges: state.plausibilityRanges,
        sensorTrustStates: state.sensorTrustStates,
        prototypeDevices: state.prototypeDevices,
        bringupRuns: state.bringupRuns,
        bringupChecklist: state.bringupChecklist,
        bringupIssues: state.bringupIssues,
        currentBringupDeviceId: state.currentBringupDeviceId,
        currentBringupRunId: state.currentBringupRunId,
        complianceAreas: state.complianceAreas,
        complianceChecklist: state.complianceChecklist,
        complianceRisks: state.complianceRisks,
        ruleSuppressions: state.ruleSuppressions,
        cloudConfig: state.cloudConfig,
        showGrid: state.showGrid,
        showLabels: state.showLabels,
        showOptional: state.showOptional,
      }),
    },
  ),
);
