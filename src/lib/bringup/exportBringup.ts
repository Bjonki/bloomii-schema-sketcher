import { toCsv } from "@/lib/export/exportTypes";
import {
  BRINGUP_DISCLAIMER,
  CHECKLIST_RESULT_LABEL,
  DEVICE_STATUS_LABEL,
  ISSUE_STATUS_LABEL,
  QA_STATUS_LABEL,
  RUN_RESULT_LABEL,
  type BringupChecklistItem,
  type BringupIssue,
  type BringupRun,
  type PrototypeDevice,
} from "./bringupTypes";
import {
  computeDeviceReadiness,
  issuesForDevice,
  newDevice,
  runsForDevice,
  summarizeQa,
} from "./bringupEngine";
import { parseSerialLog, summarizeSerialLog } from "./serialLogParser";

/**
 * Bring-up exports + a device-registry CSV importer.
 *
 * 1. device_registry.csv
 * 2. bringup_run_report_<deviceId>.md
 * 3. qa_summary.md
 * 4. failed_units_report.md
 * 5. serial_log_summary.md
 * 6. greenhouse_ready_devices.csv
 * 7. pilot_ready_devices.csv
 */

const REGISTRY_HEADERS = ["Device ID", "Label", "HW Revision", "PCB Revision", "Firmware", "Enclosure", "Soil Probe", "Status", "QA", "Location", "Pilot User", "Notes"];

// ---------- 1. device_registry.csv ----------

export function exportDeviceRegistryCsv(devices: PrototypeDevice[]): string {
  const rows = devices.map((d) => [d.deviceId, d.humanLabel, d.hardwareRevisionId, d.pcbRevision, d.firmwareVersion, d.enclosureRevision, d.soilProbeId, DEVICE_STATUS_LABEL[d.status], QA_STATUS_LABEL[d.qaStatus], d.assignedLocation, d.assignedPilotUserCode, d.notes]);
  return toCsv(REGISTRY_HEADERS, rows);
}

// ---------- CSV import ----------

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

/** Parse a device-registry CSV into new devices to append. Only rows with a Device ID are used. */
export function parseDeviceCsv(text: string, existing: PrototypeDevice[], currentRevisionId: string): PrototypeDevice[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.findIndex((h) => h.includes(name));
  const iDevice = idx("device id") >= 0 ? idx("device id") : 0;
  const iLabel = idx("label");
  const iPcb = idx("pcb");
  const iFw = idx("firmware");
  const iEnc = idx("enclosure");
  const iSoil = idx("soil");
  const iLoc = idx("location");
  const iPilot = idx("pilot");
  const iNotes = idx("notes");

  const known = new Set(existing.map((d) => d.deviceId));
  const out: PrototypeDevice[] = [];
  const acc = [...existing];
  for (const r of rows.slice(1)) {
    const deviceId = (r[iDevice] ?? "").trim();
    if (!deviceId || known.has(deviceId)) continue;
    known.add(deviceId);
    const d = newDevice(acc, currentRevisionId, {
      deviceId,
      humanLabel: (iLabel >= 0 ? r[iLabel] : "")?.trim() || deviceId,
      pcbRevision: (iPcb >= 0 ? r[iPcb] : "")?.trim() || "Rev 0.1",
      firmwareVersion: (iFw >= 0 ? r[iFw] : "")?.trim() || "",
      enclosureRevision: (iEnc >= 0 ? r[iEnc] : "")?.trim() || "",
      soilProbeId: (iSoil >= 0 ? r[iSoil] : "")?.trim() || "",
      assignedLocation: (iLoc >= 0 ? r[iLoc] : "")?.trim() || "",
      assignedPilotUserCode: (iPilot >= 0 ? r[iPilot] : "")?.trim() || "",
      notes: (iNotes >= 0 ? r[iNotes] : "")?.trim() || "",
    });
    acc.push(d);
    out.push(d);
  }
  return out;
}

// ---------- 2. bringup_run_report_<deviceId>.md ----------

export function exportBringupRunReport(device: PrototypeDevice, run: BringupRun, checklist: BringupChecklistItem[]): string {
  const byId = new Map(checklist.map((c) => [c.id, c]));
  const L: string[] = [];
  L.push(`# Bring-Up Run Report — ${device.deviceId}`);
  L.push("");
  L.push(`> ${BRINGUP_DISCLAIMER}`);
  L.push("");
  L.push(`- **Run:** ${run.runCode} · **Date:** ${run.date.slice(0, 10)} · **Tester:** ${run.tester || "—"}`);
  L.push(`- **HW revision:** ${run.hardwareRevisionId} · **Firmware:** ${run.firmwareVersion || "—"}`);
  L.push(`- **Overall result:** ${RUN_RESULT_LABEL[run.overallResult]}`);
  L.push("");
  L.push("| Item | Title | Result | Measured | Notes |");
  L.push("| --- | --- | --- | --- | --- |");
  for (const res of run.checklistItemResults) {
    const it = byId.get(res.checklistItemId);
    if (!it) continue;
    const measured = Object.entries(res.measuredValues).map(([k, v]) => `${k}=${v}`).join("; ");
    L.push(`| ${it.code} | ${it.title} | ${CHECKLIST_RESULT_LABEL[res.result]} | ${measured || "—"} | ${res.notes || "—"} |`);
  }
  L.push("");
  if (run.serialLogs.length) {
    L.push("## Serial log markers");
    for (const log of run.serialLogs) L.push(`- ${summarizeSerialLog(parseSerialLog(log))}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 3. qa_summary.md ----------

export function exportQaSummaryMarkdown(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): string {
  const s = summarizeQa(devices, runs, issues);
  const L: string[] = [];
  L.push("# Bloomii Bring-Up QA Summary");
  L.push("");
  L.push(`> ${BRINGUP_DISCLAIMER}`);
  L.push("");
  L.push(`- Devices: **${s.totalDevices}** — passed ${s.byQa.passed}, failed ${s.byQa.failed}, in progress ${s.byQa.in_progress}, blocked ${s.byQa.blocked}, not started ${s.byQa.not_started}`);
  L.push(`- Greenhouse-ready: ${s.greenhouseReadyCount} · Pilot-ready: ${s.pilotReadyCount}`);
  L.push(`- Unresolved critical issues: ${s.unresolvedCritical.length} · Unresolved high: ${s.unresolvedHigh}`);
  L.push("");
  L.push("## Failed / at-risk devices");
  if (s.failedDevices.length === 0) L.push("_None._");
  else for (const d of s.failedDevices) L.push(`- ${d.deviceId} (${DEVICE_STATUS_LABEL[d.status]}, QA ${QA_STATUS_LABEL[d.qaStatus]})`);
  L.push("");
  L.push("## Common issue categories");
  if (s.issueByCategory.length === 0) L.push("_No issues logged._");
  else for (const c of s.issueByCategory) L.push(`- ${c.category}: ${c.count}`);
  L.push("");
  return L.join("\n");
}

// ---------- 4. failed_units_report.md ----------

export function exportFailedUnitsReport(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): string {
  const L: string[] = [];
  L.push("# Failed / Blocked Units Report");
  L.push("");
  L.push(`> ${BRINGUP_DISCLAIMER}`);
  L.push("");
  const failed = devices.filter((d) => d.status === "failed" || d.qaStatus === "failed" || d.qaStatus === "blocked");
  if (failed.length === 0) {
    L.push("_No failed or blocked units._");
    return L.join("\n");
  }
  for (const d of failed) {
    L.push(`## ${d.deviceId} — ${DEVICE_STATUS_LABEL[d.status]} (QA ${QA_STATUS_LABEL[d.qaStatus]})`);
    const devIssues = issuesForDevice(issues, d.id);
    if (devIssues.length === 0) L.push("- No issues logged.");
    else for (const i of devIssues) L.push(`- **${i.issueCode}** [${i.severity}/${ISSUE_STATUS_LABEL[i.status]}] ${i.title}${i.suspectedCause ? ` — cause: ${i.suspectedCause}` : ""}`);
    const r = runsForDevice(runs, d)[0];
    if (r) {
      const fails = r.checklistItemResults.filter((x) => x.result === "fail");
      if (fails.length) L.push(`- Failed checklist items: ${fails.map((x) => x.checklistItemId.toUpperCase().replace(/_/g, "-")).join(", ")}`);
    }
    L.push("");
  }
  return L.join("\n");
}

// ---------- 5. serial_log_summary.md ----------

export function exportSerialLogSummary(devices: PrototypeDevice[], runs: BringupRun[]): string {
  const L: string[] = [];
  L.push("# Serial Log Summary");
  L.push("");
  L.push(`> ${BRINGUP_DISCLAIMER}`);
  L.push("");
  const deviceOf = (id: string) => devices.find((d) => d.id === id)?.deviceId ?? id;
  let any = false;
  for (const run of runs) {
    if (run.serialLogs.length === 0) continue;
    any = true;
    L.push(`## ${deviceOf(run.deviceId)} — ${run.runCode}`);
    for (const log of run.serialLogs) {
      const parsed = parseSerialLog(log);
      L.push(`- ${summarizeSerialLog(parsed)}`);
      if (parsed.errorCodes.length) L.push(`  - errors: ${parsed.errorCodes.join(", ")}`);
    }
    L.push("");
  }
  if (!any) L.push("_No serial logs captured yet._");
  return L.join("\n");
}

// ---------- 6 + 7. readiness CSVs ----------

function readinessCsv(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[], pick: "greenhouse" | "pilot"): string {
  const headers = ["Device ID", "Label", "HW Revision", "Firmware", "Status", "QA", "Location"];
  const rows = devices
    .filter((d) => {
      const r = computeDeviceReadiness(d, runs, issues);
      return pick === "greenhouse" ? r.greenhouseReady : r.pilotReady;
    })
    .map((d) => [d.deviceId, d.humanLabel, d.hardwareRevisionId, d.firmwareVersion, DEVICE_STATUS_LABEL[d.status], QA_STATUS_LABEL[d.qaStatus], d.assignedLocation]);
  return toCsv(headers, rows);
}

export function exportGreenhouseReadyCsv(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): string {
  return readinessCsv(devices, runs, issues, "greenhouse");
}

export function exportPilotReadyCsv(devices: PrototypeDevice[], runs: BringupRun[], issues: BringupIssue[]): string {
  return readinessCsv(devices, runs, issues, "pilot");
}
