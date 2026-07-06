/**
 * Prototype Test Plan Generator — data model.
 *
 * Generates bench, firmware, sensor, enclosure, connectivity and greenhouse
 * validation test plans for the Bloomii MVP, so the founder can validate the
 * hardware before custom PCB manufacture, a pilot batch, a greenhouse user
 * pilot, and commercial hardware decisions.
 *
 * This is a planning aid — not a safety certification.
 */

export const TEST_PLAN_DISCLAIMER =
  "Prototype validation test plan — a planning aid, not a safety certification. " +
  "USB low-voltage only; no mains-voltage testing; never expose powered electronics to unsafe water or submerge the device.";

export type TestStage =
  | "module_prototype"
  | "pcb_bringup"
  | "enclosure_test"
  | "greenhouse_test"
  | "pilot_precheck";

export type TestPriority = "must" | "should" | "could";

export type TestStatus = "not_started" | "in_progress" | "passed" | "failed" | "blocked" | "deferred";

export type TestCategory =
  | "visual_inspection"
  | "power"
  | "firmware_bringup"
  | "sensor_temp_humidity"
  | "sensor_soil"
  | "sensor_light"
  | "connectivity_wifi"
  | "telemetry_backend"
  | "enclosure_environment"
  | "condensation_humidity"
  | "sunlight_heat"
  | "debug_testpoints"
  | "button_led"
  | "continuous_run"
  | "greenhouse_field"
  | "user_installation"
  | "pilot_readiness";

export interface TestCase {
  id: string;
  title: string;
  category: TestCategory;
  phase: string;
  priority: TestPriority;
  relatedBlocks: string[];
  relatedRisks: string[];
  purpose: string;
  setup: string;
  equipment: string[];
  steps: string[];
  dataToRecord: string[];
  passCriteria: string;
  failCriteria: string;
  expectedDuration: string;
  owner: string;
  status: TestStatus;
  notes: string;
}

export interface TestPhase {
  id: string;
  name: string;
  purpose: string;
  stage: TestStage;
  order: number;
  entryCriteria: string[];
  exitCriteria: string[];
  testCaseIds: string[];
}

export interface CoverageCell {
  column: TestStage;
  count: number;
}

export interface CoverageRow {
  id: string;
  label: string;
  cells: CoverageCell[];
  total: number;
}

export interface TestCoverageMatrix {
  rows: CoverageRow[];
  columns: TestStage[];
}

export interface TestPlan {
  id: string;
  projectId: string;
  revision: string;
  testObjectives: string[];
  testPhases: TestPhase[];
  testCases: TestCase[];
  requiredEquipment: string[];
  passFailCriteria: string[];
  coverageMatrix: TestCoverageMatrix;
  openIssues: string[];
  pilotReadinessCriteria: string[];
  notes: string;
}

export interface TestValidationIssue {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  recommendation: string;
}

export const STAGE_LABEL: Record<TestStage, string> = {
  module_prototype: "Module prototype",
  pcb_bringup: "PCB bring-up",
  enclosure_test: "Enclosure test",
  greenhouse_test: "Greenhouse test",
  pilot_precheck: "Pilot precheck",
};

export const STAGE_SHORT: Record<TestStage, string> = {
  module_prototype: "Module",
  pcb_bringup: "PCB",
  enclosure_test: "Enclosure",
  greenhouse_test: "Greenhouse",
  pilot_precheck: "Pilot",
};

export const PRIORITY_LABEL: Record<TestPriority, string> = {
  must: "Must",
  should: "Should",
  could: "Could",
};

export const STATUS_LABEL: Record<TestStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  passed: "Passed",
  failed: "Failed",
  blocked: "Blocked",
  deferred: "Deferred",
};

export const CATEGORY_LABEL: Record<TestCategory, string> = {
  visual_inspection: "Visual inspection",
  power: "Power",
  firmware_bringup: "Firmware bring-up",
  sensor_temp_humidity: "Temp / humidity sensor",
  sensor_soil: "Soil sensor",
  sensor_light: "Light sensor",
  connectivity_wifi: "Wi-Fi connectivity",
  telemetry_backend: "Telemetry / backend",
  enclosure_environment: "Enclosure environment",
  condensation_humidity: "Condensation / humidity",
  sunlight_heat: "Sunlight / heat",
  debug_testpoints: "Debug / test points",
  button_led: "Button / LED",
  continuous_run: "Continuous run",
  greenhouse_field: "Greenhouse field",
  user_installation: "User installation",
  pilot_readiness: "Pilot readiness",
};
