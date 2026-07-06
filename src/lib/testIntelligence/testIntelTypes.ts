/**
 * Simulation / Test Intelligence Layer — shared types.
 *
 * Mirrors backend `backend/app/test_intelligence/`. Deterministic analysis of
 * collected prototype test data, with grounded AI summaries. NOT a replacement
 * for real lab testing. Hardware engineering scope only.
 */

export type DatasetType =
  | "serial_log"
  | "telemetry_csv"
  | "telemetry_jsonl"
  | "calibration_log"
  | "greenhouse_run"
  | "wifi_rssi_log"
  | "soil_test_log"
  | "power_stability_log";

export type ParseStatus = "not_parsed" | "parsing" | "parsed" | "failed";
export type AnalysisStatus = "not_analyzed" | "analyzing" | "analyzed" | "failed";

export type AnomalyType =
  | "missing_gap"
  | "out_of_range"
  | "sudden_jump"
  | "stuck_value"
  | "saturation"
  | "repeated_reboot"
  | "weak_rssi"
  | "implausible_soil"
  | "humidity_out_of_bounds"
  | "light_maxed";

export type Severity = "info" | "warning" | "error" | "critical";

export interface TestDataset {
  id: string;
  projectId: string;
  deviceId: string;
  revisionId: string;
  datasetType: DatasetType;
  filename: string;
  contentType: string;
  blobPath: string;
  artifactId: string;
  hash: string;
  rowCount: number;
  parseStatus: ParseStatus;
  analysisStatus: AnalysisStatus;
  createdAt: string;
}

export interface SignalAnalysis {
  datasetId: string;
  signalName: string;
  sampleCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  missingCount: number;
  anomalyCount: number;
  trendSummary: string;
  qualityFlags: string[];
  notes: string;
}

export interface Anomaly {
  id: string;
  datasetId: string;
  signalName: string;
  anomalyType: AnomalyType;
  index: number | null;
  timestamp: string | null;
  value: number | null;
  severity: Severity;
  message: string;
}

export interface ChartMarker {
  index: number;
  kind: string;
  label: string;
}
export interface ChartPoint {
  index: number;
  t: string | null;
  value: number | null;
}
export interface ChartSeries {
  signalName: string;
  unit: string;
  points: ChartPoint[];
  markers: ChartMarker[];
}

export interface LogSummary {
  bootCount: number;
  firmwareVersion: string;
  deviceId: string;
  wifiConnects: number;
  wifiDisconnects: number;
  rssiSamples: number[];
  sensorOk: number;
  sensorError: number;
  i2cDevicesFound: string[];
  brownouts: number;
  reboots: number;
  telemetrySent: number;
  telemetryFailed: number;
}

export interface WifiQuality {
  rssiMin: number | null;
  rssiMean: number | null;
  rssiMax: number | null;
  offlinePeriods: number;
  reconnectCount: number;
  weakSignalCount: number;
  weakThresholdDbm: number;
  conclusion: string;
}

export interface PowerStability {
  resets: number;
  brownoutKeywords: number;
  uptimeDrops: number;
  suspiciousRestarts: number;
  conclusion: string;
}

export interface SoilCalibration {
  dryMean: number | null;
  moistMean: number | null;
  wetMean: number | null;
  separation: number | null;
  overlap: boolean;
  categoryConfidence: "low" | "medium" | "high";
  calibrationNeeded: boolean;
  notes: string;
}

export interface AnalysisResult {
  datasetId: string;
  datasetType: DatasetType;
  rowCount: number;
  signals: SignalAnalysis[];
  anomalies: Anomaly[];
  charts: ChartSeries[];
  logSummary: LogSummary | null;
  wifiQuality: WifiQuality | null;
  powerStability: PowerStability | null;
  soilCalibration: SoilCalibration | null;
  detectedIssues: string[];
  warnings: string[];
}

export interface ReportLink {
  targetType: string;
  targetId: string;
  targetName: string;
  reason: string;
}

export interface TestIntelligenceReport {
  id: string;
  datasetId: string;
  projectId: string;
  summary: string;
  detectedIssues: string[];
  linkedFmeaItems: ReportLink[];
  linkedTestCases: ReportLink[];
  linkedRequirements: ReportLink[];
  recommendations: string[];
  chartSignals: string[];
  usedLiveModel: boolean;
  disclaimer: string;
  createdAt: string;
}

export const DATASET_TYPE_LABELS: Record<DatasetType, string> = {
  serial_log: "Serial log",
  telemetry_csv: "Telemetry CSV",
  telemetry_jsonl: "Telemetry JSONL",
  calibration_log: "Calibration log",
  greenhouse_run: "Greenhouse run",
  wifi_rssi_log: "Wi-Fi RSSI log",
  soil_test_log: "Soil dry/wet log",
  power_stability_log: "Power stability log",
};

export const DATASET_TYPE_OPTIONS: { value: DatasetType; label: string }[] = (
  Object.keys(DATASET_TYPE_LABELS) as DatasetType[]
).map((v) => ({ value: v, label: DATASET_TYPE_LABELS[v] }));

export const ANOMALY_TYPE_LABELS: Record<AnomalyType, string> = {
  missing_gap: "Missing gap",
  out_of_range: "Out of range",
  sudden_jump: "Sudden jump",
  stuck_value: "Stuck value",
  saturation: "Saturation",
  repeated_reboot: "Repeated reboot",
  weak_rssi: "Weak RSSI",
  implausible_soil: "Implausible soil",
  humidity_out_of_bounds: "Humidity out of bounds",
  light_maxed: "Light maxed",
};
