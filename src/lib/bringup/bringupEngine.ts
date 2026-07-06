import { genId, nowIso } from "@/data/ids";
import type {
  BringupChecklistItem,
  BringupIssue,
  BringupRun,
  ChecklistItemResult,
  ChecklistResult,
  IssueSeverity,
  PrototypeDevice,
  QaStatus,
} from "./bringupTypes";
import { UNRESOLVED_ISSUE_STATUSES } from "./bringupTypes";

/**
 * Bring-up engine — per-device readiness rules, QA summary, factories and the
 * mappings used to spawn FMEA items from failures. Pure + deterministic.
 */

export function itemIdFromCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

// ---------- run helpers ----------

export function runsForDevice(runs: BringupRun[], device: PrototypeDevice): BringupRun[] {
  return runs
    .filter((r) => device.bringupRunIds.includes(r.id) || r.deviceId === device.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Latest non-"not_tested" result for a checklist code across the device's runs. */
export function latestResult(runs: BringupRun[], code: string): ChecklistResult {
  const itemId = itemIdFromCode(code);
  for (const run of runs) {
    const r = run.checklistItemResults.find((x) => x.checklistItemId === itemId);
    if (r && r.result !== "not_tested") return r.result;
  }
  return "not_tested";
}

const passed = (runs: BringupRun[], code: string) => latestResult(runs, code) === "pass";
const anyPassed = (runs: BringupRun[], codes: string[]) => codes.some((c) => passed(runs, c));

// ---------- issues ----------

export function issuesForDevice(issues: BringupIssue[], deviceId: string): BringupIssue[] {
  return issues.filter((i) => i.deviceId === deviceId);
}

export function unresolvedIssues(issues: BringupIssue[]): BringupIssue[] {
  return issues.filter((i) => UNRESOLVED_ISSUE_STATUSES.includes(i.status));
}

function unresolvedForDevice(issues: BringupIssue[], deviceId: string, severities: IssueSeverity[]): BringupIssue[] {
  return unresolvedIssues(issuesForDevice(issues, deviceId)).filter((i) => severities.includes(i.severity));
}

// ---------- readiness ----------

export interface ReadinessCheck {
  label: string;
  passed: boolean;
}

export interface DeviceReadiness {
  greenhouseReady: boolean;
  pilotReady: boolean;
  greenhouseChecks: ReadinessCheck[];
  pilotChecks: ReadinessCheck[];
}

const ENCLOSURE_CODES = ["BU-060", "BU-061", "BU-062", "BU-063", "BU-064", "BU-065"];

export function computeDeviceReadiness(device: PrototypeDevice, runs: BringupRun[], issues: BringupIssue[]): DeviceReadiness {
  const r = runsForDevice(runs, device);
  const noCriticalOpen = unresolvedForDevice(issues, device.id, ["critical"]).length === 0;
  const noHighCriticalOpen = unresolvedForDevice(issues, device.id, ["high", "critical"]).length === 0;

  const greenhouseChecks: ReadinessCheck[] = [
    { label: "Visual inspection passed", passed: passed(r, "BU-001") },
    { label: "3.3V verified", passed: passed(r, "BU-005") },
    { label: "Firmware flashed", passed: passed(r, "BU-011") },
    { label: "Boot log confirmed", passed: passed(r, "BU-012") },
    { label: "Temp/RH plausible", passed: passed(r, "BU-022") },
    { label: "Soil ADC/probe tested", passed: anyPassed(r, ["BU-030", "BU-031", "BU-032", "BU-033"]) },
    { label: "Wi-Fi + RSSI tested", passed: passed(r, "BU-050") && passed(r, "BU-051") },
    { label: "Telemetry generated", passed: passed(r, "BU-053") },
    { label: "No critical issue open", passed: noCriticalOpen },
  ];

  const pilotChecks: ReadinessCheck[] = [
    { label: "7-day greenhouse run passed", passed: passed(r, "BU-072") },
    { label: "Enclosure checks passed", passed: ENCLOSURE_CODES.every((c) => passed(r, c)) },
    { label: "Label / device registry complete", passed: passed(r, "BU-066") && device.deviceId.trim().length > 0 },
    { label: "No high/critical issue open", passed: noHighCriticalOpen },
    { label: "Firmware version locked", passed: device.firmwareVersion.trim().length > 0 },
    { label: "QA checklist passed", passed: device.qaStatus === "passed" },
  ];

  return {
    greenhouseReady: greenhouseChecks.every((c) => c.passed),
    pilotReady: pilotChecks.every((c) => c.passed),
    greenhouseChecks,
    pilotChecks,
  };
}

// ---------- QA summary ----------

export interface QaSummary {
  totalDevices: number;
  byQa: Record<QaStatus, number>;
  failedDevices: PrototypeDevice[];
  issueByCategory: { category: string; count: number }[];
  greenhouseReadyCount: number;
  pilotReadyCount: number;
  unresolvedCritical: BringupIssue[];
  unresolvedHigh: number;
}

export function summarizeQa(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): QaSummary {
  const byQa = { not_started: 0, in_progress: 0, passed: 0, failed: 0, blocked: 0 } as Record<QaStatus, number>;
  for (const d of devices) byQa[d.qaStatus] += 1;

  const catMap = new Map<string, number>();
  for (const i of issues) catMap.set(i.category, (catMap.get(i.category) ?? 0) + 1);

  const active = devices.filter((d) => d.status !== "retired");
  const readiness = active.map((d) => computeDeviceReadiness(d, runs, issues));

  return {
    totalDevices: devices.length,
    byQa,
    failedDevices: devices.filter((d) => d.status === "failed" || d.qaStatus === "failed"),
    issueByCategory: [...catMap.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    greenhouseReadyCount: readiness.filter((r) => r.greenhouseReady).length,
    pilotReadyCount: readiness.filter((r) => r.pilotReady).length,
    unresolvedCritical: unresolvedIssues(issues).filter((i) => i.severity === "critical"),
    unresolvedHigh: unresolvedIssues(issues).filter((i) => i.severity === "high").length,
  };
}

// ---------- cockpit readiness ----------

export interface BringupReadiness {
  score: number;
  greenhouseReady: number;
  pilotReady: number;
  activeDevices: number;
  criticalIssues: number;
  label: string;
}

export function computeBringupReadiness(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): BringupReadiness {
  const active = devices.filter((d) => d.status !== "retired");
  const readiness = active.map((d) => computeDeviceReadiness(d, runs, issues));
  const greenhouseReady = readiness.filter((r) => r.greenhouseReady).length;
  const pilotReady = readiness.filter((r) => r.pilotReady).length;
  const criticalIssues = unresolvedIssues(issues).filter((i) => i.severity === "critical").length;
  const base = active.length === 0 ? 0 : Math.round((greenhouseReady / active.length) * 60 + (pilotReady / active.length) * 40);
  const score = Math.max(0, Math.min(100, base - criticalIssues * 10));
  const label = active.length === 0
    ? "No active devices in bring-up yet."
    : criticalIssues > 0
      ? `${criticalIssues} unresolved critical bring-up issue(s).`
      : `${greenhouseReady}/${active.length} greenhouse-ready · ${pilotReady}/${active.length} pilot-ready.`;
  return { score, greenhouseReady, pilotReady, activeDevices: active.length, criticalIssues, label };
}

// ---------- factories ----------

function nextCode(prefix: string, existing: string[]): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  const nums = existing.map((c) => re.exec(c)?.[1]).filter((x): x is string => !!x).map((x) => parseInt(x, 10));
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(n).padStart(3, "0")}`;
}

export function newDevice(existing: PrototypeDevice[], currentRevisionId: string, patch: Partial<PrototypeDevice> = {}): PrototypeDevice {
  const now = nowIso();
  const deviceId = patch.deviceId ?? nextCode("BLOOMII-DEV", existing.map((d) => d.deviceId));
  return {
    id: genId("dev"),
    deviceId,
    humanLabel: patch.humanLabel ?? deviceId,
    hardwareRevisionId: patch.hardwareRevisionId ?? currentRevisionId,
    pcbRevision: patch.pcbRevision ?? "Rev 0.1",
    assemblyDate: patch.assemblyDate ?? now.slice(0, 10),
    firmwareVersion: patch.firmwareVersion ?? "",
    enclosureRevision: patch.enclosureRevision ?? "",
    soilProbeId: patch.soilProbeId ?? "",
    status: patch.status ?? "planned",
    qaStatus: patch.qaStatus ?? "not_started",
    assignedLocation: patch.assignedLocation ?? "",
    assignedPilotUserCode: patch.assignedPilotUserCode ?? "",
    notes: patch.notes ?? "",
    linkedIssueIds: [],
    bringupRunIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function newRun(device: PrototypeDevice, existing: BringupRun[], checklist: BringupChecklistItem[]): BringupRun {
  const now = nowIso();
  const results: ChecklistItemResult[] = checklist.map((c) => ({ checklistItemId: c.id, result: "not_tested", measuredValues: {}, notes: "", evidenceReferences: [] }));
  return {
    id: genId("run"),
    runCode: nextCode("RUN", existing.map((r) => r.runCode)),
    deviceId: device.id,
    date: now,
    tester: "",
    hardwareRevisionId: device.hardwareRevisionId,
    firmwareVersion: device.firmwareVersion,
    checklistItemResults: results,
    measurements: {},
    serialLogs: [],
    issuesCreated: [],
    overallResult: "partial",
    notes: "",
  };
}

export function newIssue(existing: BringupIssue[], patch: Partial<BringupIssue> = {}): BringupIssue {
  const now = nowIso();
  return {
    id: genId("bug"),
    issueCode: patch.issueCode ?? nextCode("BUG", existing.map((i) => i.issueCode)),
    deviceId: patch.deviceId ?? "",
    runId: patch.runId ?? "",
    title: patch.title ?? "New bring-up issue",
    description: patch.description ?? "",
    severity: patch.severity ?? "medium",
    category: patch.category ?? "power",
    suspectedCause: patch.suspectedCause ?? "",
    linkedBlockIds: patch.linkedBlockIds ?? [],
    linkedComponentIds: patch.linkedComponentIds ?? [],
    linkedFmeaItemIds: patch.linkedFmeaItemIds ?? [],
    linkedRevisionIds: patch.linkedRevisionIds ?? [],
    status: patch.status ?? "open",
    resolutionNotes: patch.resolutionNotes ?? "",
    createdAt: now,
    updatedAt: now,
  };
}

// ---------- run roll-up ----------

/** Derive an overall run result from its checklist results. */
export function deriveRunResult(run: BringupRun, checklist: BringupChecklistItem[]): BringupRun["overallResult"] {
  const mustIds = new Set(checklist.filter((c) => c.priority === "must").map((c) => c.id));
  const results = run.checklistItemResults;
  if (results.some((r) => r.result === "fail" && mustIds.has(r.checklistItemId))) return "failed";
  if (results.some((r) => r.result === "blocked")) return "blocked";
  const tested = results.filter((r) => r.result !== "not_tested");
  if (tested.length === 0) return "partial";
  if (tested.every((r) => r.result === "pass" || r.result === "skipped")) return "passed";
  return "partial";
}
