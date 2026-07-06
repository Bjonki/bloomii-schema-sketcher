import { describe, expect, it } from "vitest";
import {
  buildDefaultBenchDevices,
  buildDefaultBringupChecklist,
  computeBringupReadiness,
  computeDeviceReadiness,
  deriveRunResult,
  exportDeviceRegistryCsv,
  exportQaSummaryMarkdown,
  itemIdFromCode,
  newIssue,
  newRun,
  parseDeviceCsv,
  parseSerialLog,
  summarizeQa,
  summarizeSerialLog,
  type BringupRun,
  type ChecklistResult,
  type PrototypeDevice,
} from "./index";

const checklist = buildDefaultBringupChecklist();

function runWith(device: PrototypeDevice, results: Record<string, ChecklistResult>): BringupRun {
  const run = newRun(device, [], checklist);
  run.checklistItemResults = run.checklistItemResults.map((r) => {
    const code = r.checklistItemId.toUpperCase().replace(/_/g, "-");
    return results[code] ? { ...r, result: results[code] } : r;
  });
  return run;
}

describe("defaults", () => {
  it("build a deterministic checklist + bench devices", () => {
    expect(buildDefaultBringupChecklist()).toEqual(buildDefaultBringupChecklist());
    expect(checklist.length).toBeGreaterThanOrEqual(40);
    expect(new Set(checklist.map((c) => c.id)).size).toBe(checklist.length);
    const devices = buildDefaultBenchDevices();
    expect(devices.length).toBe(5);
    expect(devices[0].deviceId).toBe("BLOOMII-BENCH-001");
  });

  it("maps codes to ids", () => {
    expect(itemIdFromCode("BU-005")).toBe("bu_005");
  });
});

describe("readiness", () => {
  it("a fresh device is not greenhouse-ready", () => {
    const d = buildDefaultBenchDevices()[0];
    const r = computeDeviceReadiness(d, [], []);
    expect(r.greenhouseReady).toBe(false);
    expect(r.greenhouseChecks.length).toBe(9);
  });

  it("greenhouse-ready when the required items pass and no critical issue is open", () => {
    const d = buildDefaultBenchDevices()[0];
    const run = runWith(d, {
      "BU-001": "pass",
      "BU-005": "pass",
      "BU-011": "pass",
      "BU-012": "pass",
      "BU-022": "pass",
      "BU-031": "pass",
      "BU-050": "pass",
      "BU-051": "pass",
      "BU-053": "pass",
    });
    const dev = { ...d, bringupRunIds: [run.id] };
    const r = computeDeviceReadiness(dev, [run], []);
    expect(r.greenhouseReady).toBe(true);
  });

  it("a critical open issue blocks greenhouse readiness", () => {
    const d = buildDefaultBenchDevices()[0];
    const run = runWith(d, { "BU-001": "pass", "BU-005": "pass", "BU-011": "pass", "BU-012": "pass", "BU-022": "pass", "BU-031": "pass", "BU-050": "pass", "BU-051": "pass", "BU-053": "pass" });
    const dev = { ...d, bringupRunIds: [run.id] };
    const issue = newIssue([], { deviceId: dev.id, severity: "critical", status: "open" });
    expect(computeDeviceReadiness(dev, [run], [issue]).greenhouseReady).toBe(false);
  });
});

describe("run roll-up + QA", () => {
  it("derives a failed run when a must item fails", () => {
    const d = buildDefaultBenchDevices()[0];
    const run = runWith(d, { "BU-005": "fail" });
    expect(deriveRunResult(run, checklist)).toBe("failed");
  });

  it("summarizes QA + cockpit readiness", () => {
    const devices = buildDefaultBenchDevices();
    const s = summarizeQa(devices, [], []);
    expect(s.totalDevices).toBe(5);
    const r = computeBringupReadiness(devices, [], []);
    expect(r.activeDevices).toBe(5);
    expect(r.score).toBeGreaterThanOrEqual(0);
  });
});

describe("serial log parser", () => {
  it("detects firmware, wifi, rssi, telemetry and reboots", () => {
    const log = "rst:0x1 boot\nDevice ID: BLOOMII-BENCH-002\nFirmware version: 0.1.0\nWiFi connected, got IP\nRSSI: -62\nSensor temp OK\ntelemetry sent 200\nbrownout detected";
    const p = parseSerialLog(log);
    expect(p.firmwareVersion).toBe("0.1.0");
    expect(p.deviceId).toBe("BLOOMII-BENCH-002");
    expect(p.wifiConnected).toBe(true);
    expect(p.rssiDbm).toBe(-62);
    expect(p.telemetrySent).toBe(true);
    expect(p.rebootDetected).toBe(true);
    expect(summarizeSerialLog(p)).toContain("fw 0.1.0");
  });
});

describe("csv round trip", () => {
  it("exports and re-imports devices", () => {
    const devices = buildDefaultBenchDevices();
    const csv = exportDeviceRegistryCsv(devices);
    expect(csv.split("\r\n")[0]).toContain("Device ID");
    // Import a fresh device via CSV.
    const imported = parseDeviceCsv("Device ID,Label\nBLOOMII-NEW-001,New board", devices, "rev_0_3");
    expect(imported.length).toBe(1);
    expect(imported[0].deviceId).toBe("BLOOMII-NEW-001");
    // Existing ids are not duplicated.
    expect(parseDeviceCsv("Device ID\nBLOOMII-BENCH-001", devices, "rev_0_3").length).toBe(0);
  });

  it("renders a QA summary", () => {
    expect(exportQaSummaryMarkdown(buildDefaultBenchDevices(), [], [])).toContain("# Bloomii Bring-Up QA Summary");
  });
});
