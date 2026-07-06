import type { Tone } from "@/components/ui";

/**
 * Hardware Bring-Up Console — data model.
 *
 * Tracks individual physical Bloomii prototype boards/devices through bench
 * bring-up, flashing, sensor/Wi-Fi/telemetry verification, enclosure assembly,
 * greenhouse assignment, QA status and issue resolution.
 *
 * Hardware-only. Local-first. Passing bring-up is NOT commercial readiness — it
 * only means a specific unit passed its bench/greenhouse checks.
 */

export const BRINGUP_DISCLAIMER =
  "Per-device bring-up + QA tracking. Passing bring-up means a specific unit passed its bench/greenhouse checks — it does NOT imply commercial readiness, certification or fleet quality. A qualified engineer must sign off before scaling.";

// ---------- enums ----------

export const DEVICE_STATUSES = [
  "planned",
  "assembled",
  "inspected",
  "powered",
  "flashed",
  "sensors_verified",
  "wifi_verified",
  "telemetry_verified",
  "enclosure_assembled",
  "greenhouse_ready",
  "greenhouse_testing",
  "pilot_ready",
  "failed",
  "retired",
] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const QA_STATUSES = ["not_started", "in_progress", "passed", "failed", "blocked"] as const;
export type QaStatus = (typeof QA_STATUSES)[number];

export const CHECKLIST_CATEGORIES = [
  "visual_inspection",
  "power",
  "flashing",
  "boot",
  "i2c",
  "temp_humidity",
  "light",
  "soil_adc",
  "led_button",
  "wifi",
  "telemetry",
  "debug",
  "enclosure",
  "label_registry",
  "continuous_run",
] as const;
export type ChecklistCategory = (typeof CHECKLIST_CATEGORIES)[number];

export type ChecklistPriority = "must" | "should" | "could";

export const CHECKLIST_RESULTS = ["pass", "fail", "skipped", "blocked", "not_tested"] as const;
export type ChecklistResult = (typeof CHECKLIST_RESULTS)[number];

export const RUN_RESULTS = ["passed", "failed", "blocked", "partial"] as const;
export type RunResult = (typeof RUN_RESULTS)[number];

export const ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_STATUSES = ["open", "investigating", "fixed", "retest_needed", "accepted", "wont_fix"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

// ---------- entities ----------

export interface PrototypeDevice {
  id: string;
  deviceId: string;
  humanLabel: string;
  hardwareRevisionId: string;
  pcbRevision: string;
  assemblyDate: string;
  firmwareVersion: string;
  enclosureRevision: string;
  soilProbeId: string;
  status: DeviceStatus;
  qaStatus: QaStatus;
  assignedLocation: string;
  assignedPilotUserCode: string;
  notes: string;
  linkedIssueIds: string[];
  bringupRunIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItemResult {
  checklistItemId: string;
  result: ChecklistResult;
  measuredValues: Record<string, string>;
  notes: string;
  evidenceReferences: string[];
}

export interface BringupRun {
  id: string;
  runCode: string;
  deviceId: string;
  date: string;
  tester: string;
  hardwareRevisionId: string;
  firmwareVersion: string;
  checklistItemResults: ChecklistItemResult[];
  measurements: Record<string, string>;
  serialLogs: string[];
  issuesCreated: string[];
  overallResult: RunResult;
  notes: string;
}

export interface BringupChecklistItem {
  id: string;
  code: string;
  title: string;
  category: ChecklistCategory;
  priority: ChecklistPriority;
  instructions: string;
  expectedResult: string;
  measurementFields: string[];
  passCriteria: string;
  failCriteria: string;
  linkedRequirementIds: string[];
  linkedFmeaItemIds: string[];
  linkedTestCaseIds: string[];
}

export interface BringupIssue {
  id: string;
  issueCode: string;
  deviceId: string;
  runId: string;
  title: string;
  description: string;
  severity: IssueSeverity;
  category: ChecklistCategory;
  suspectedCause: string;
  linkedBlockIds: string[];
  linkedComponentIds: string[];
  linkedFmeaItemIds: string[];
  linkedRevisionIds: string[];
  status: IssueStatus;
  resolutionNotes: string;
  createdAt: string;
  updatedAt: string;
}

// ---------- label maps ----------

export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  planned: "Planned",
  assembled: "Assembled",
  inspected: "Inspected",
  powered: "Powered",
  flashed: "Flashed",
  sensors_verified: "Sensors verified",
  wifi_verified: "Wi-Fi verified",
  telemetry_verified: "Telemetry verified",
  enclosure_assembled: "Enclosure assembled",
  greenhouse_ready: "Greenhouse-ready",
  greenhouse_testing: "Greenhouse testing",
  pilot_ready: "Pilot-ready",
  failed: "Failed",
  retired: "Retired",
};

export const DEVICE_STATUS_TONE: Record<DeviceStatus, Tone> = {
  planned: "slate",
  assembled: "slate",
  inspected: "blue",
  powered: "blue",
  flashed: "blue",
  sensors_verified: "blue",
  wifi_verified: "blue",
  telemetry_verified: "blue",
  enclosure_assembled: "violet",
  greenhouse_ready: "green",
  greenhouse_testing: "amber",
  pilot_ready: "green",
  failed: "red",
  retired: "slate",
};

export const QA_STATUS_LABEL: Record<QaStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  passed: "Passed",
  failed: "Failed",
  blocked: "Blocked",
};

export const QA_STATUS_TONE: Record<QaStatus, Tone> = {
  not_started: "slate",
  in_progress: "amber",
  passed: "green",
  failed: "red",
  blocked: "orange",
};

export const CHECKLIST_CATEGORY_LABEL: Record<ChecklistCategory, string> = {
  visual_inspection: "Visual inspection",
  power: "Power",
  flashing: "Flashing",
  boot: "Boot",
  i2c: "I2C",
  temp_humidity: "Temp / Humidity",
  light: "Light",
  soil_adc: "Soil ADC",
  led_button: "LED / Button",
  wifi: "Wi-Fi",
  telemetry: "Telemetry",
  debug: "Debug",
  enclosure: "Enclosure",
  label_registry: "Label / Registry",
  continuous_run: "Continuous run",
};

export const CHECKLIST_RESULT_LABEL: Record<ChecklistResult, string> = {
  pass: "Pass",
  fail: "Fail",
  skipped: "Skipped",
  blocked: "Blocked",
  not_tested: "Not tested",
};

export const CHECKLIST_RESULT_TONE: Record<ChecklistResult, Tone> = {
  pass: "green",
  fail: "red",
  skipped: "slate",
  blocked: "orange",
  not_tested: "slate",
};

export const RUN_RESULT_LABEL: Record<RunResult, string> = {
  passed: "Passed",
  failed: "Failed",
  blocked: "Blocked",
  partial: "Partial",
};

export const RUN_RESULT_TONE: Record<RunResult, Tone> = {
  passed: "green",
  failed: "red",
  blocked: "orange",
  partial: "amber",
};

export const ISSUE_SEVERITY_TONE: Record<IssueSeverity, Tone> = {
  low: "slate",
  medium: "blue",
  high: "orange",
  critical: "red",
};

export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  fixed: "Fixed",
  retest_needed: "Retest needed",
  accepted: "Accepted",
  wont_fix: "Won't fix",
};

/** Issue statuses that count as unresolved. */
export const UNRESOLVED_ISSUE_STATUSES: IssueStatus[] = ["open", "investigating", "retest_needed"];
