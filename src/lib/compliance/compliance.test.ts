import { describe, expect, it } from "vitest";
import {
  buildDefaultComplianceAreas,
  buildDefaultComplianceChecklist,
  buildDefaultComplianceRisks,
  buildAdvisorQuestions,
  computeComplianceReadiness,
  computeComplianceWarnings,
  deriveComplianceSignals,
  exportCompliancePrecheckReport,
  exportComplianceChecklistCsv,
  exportPilotUserWarningNotes,
  summarizeCompliance,
  type HardwareComplianceSignals,
} from "./index";

const baseSignals: HardwareComplianceSignals = {
  hasRadio: true,
  hasBatteryCharger: false,
  hasMainsOrRelay: false,
  powerAdapterSupplied: false,
  ipRatingClaimed: false,
  enclosureMaterialKnown: true,
  pilotOrCommercialIntent: true,
};

describe("compliance defaults", () => {
  it("builds 12 areas with unique ids and a battery area that is out of current scope", () => {
    const areas = buildDefaultComplianceAreas();
    expect(areas).toHaveLength(12);
    expect(new Set(areas.map((a) => a.id)).size).toBe(12);
    const batt = areas.find((a) => a.id === "cmp_battery");
    expect(batt?.relevance).toBe("not_relevant_current_scope");
  });

  it("checklist items all reference an existing area", () => {
    const areas = buildDefaultComplianceAreas();
    const ids = new Set(areas.map((a) => a.id));
    for (const c of buildDefaultComplianceChecklist()) expect(ids.has(c.areaId)).toBe(true);
  });
});

describe("hardware signal derivation", () => {
  it("detects radio, battery charger and mains from blocks", () => {
    const s = deriveComplianceSignals({
      blocks: [
        { id: "esp32", name: "ESP32 module", category: "mcu", status: "required" },
        { id: "charger", name: "LiPo charger", category: "power", status: "required" },
        { id: "relay_out", name: "Relay output", category: "user_output", status: "required" },
      ],
      ipTarget: "ip65_future",
      materialAssumption: "to be selected",
      powerAdapterSupplied: false,
      pilotOrCommercialIntent: true,
    });
    expect(s.hasRadio).toBe(true);
    expect(s.hasBatteryCharger).toBe(true);
    expect(s.hasMainsOrRelay).toBe(true);
    expect(s.ipRatingClaimed).toBe(true);
    expect(s.enclosureMaterialKnown).toBe(false);
  });

  it("treats a decided material as known and no-IP target as not claimed", () => {
    const s = deriveComplianceSignals({
      blocks: [],
      ipTarget: "practical_splash_resistant",
      materialAssumption: "ASA, UV-stable",
      powerAdapterSupplied: false,
      pilotOrCommercialIntent: false,
    });
    expect(s.enclosureMaterialKnown).toBe(true);
    expect(s.ipRatingClaimed).toBe(false);
    expect(s.hasRadio).toBe(false);
  });
});

describe("compliance warnings", () => {
  it("has no critical warnings for the default Bloomii scope", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const warnings = computeComplianceWarnings({ areas, checklist, risks, signals: baseSignals });
    expect(warnings.some((w) => w.severity === "critical")).toBe(false);
  });

  it("raises a critical warning when a mains/relay block appears", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const warnings = computeComplianceWarnings({ areas, checklist, risks, signals: { ...baseSignals, hasMainsOrRelay: true } });
    expect(warnings.find((w) => w.id === "wn_mains")?.severity).toBe("critical");
  });

  it("raises a critical warning when a battery charger is added but battery area is inactive", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const warnings = computeComplianceWarnings({ areas, checklist, risks, signals: { ...baseSignals, hasBatteryCharger: true } });
    expect(warnings.find((w) => w.id === "wn_battery")?.severity).toBe("critical");
  });

  it("warns when an IP rating is claimed without evidence", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const warnings = computeComplianceWarnings({ areas, checklist, risks, signals: { ...baseSignals, ipRatingClaimed: true } });
    expect(warnings.some((w) => w.id === "wn_ip_claim")).toBe(true);
  });
});

describe("summary + readiness + advisor questions", () => {
  it("summarizes areas, checklist and risks", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const s = summarizeCompliance(areas, checklist, risks);
    expect(s.totalAreas).toBe(12);
    expect(s.checklistTotal).toBe(checklist.length);
    expect(s.risksTotal).toBe(risks.length);
  });

  it("readiness score drops with critical warnings", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const clean = computeComplianceReadiness({ areas, checklist, risks, signals: baseSignals });
    const withMains = computeComplianceReadiness({ areas, checklist, risks, signals: { ...baseSignals, hasMainsOrRelay: true } });
    expect(withMains.criticalWarnings).toBeGreaterThan(0);
    expect(withMains.score).toBeLessThan(clean.score);
  });

  it("groups advisor questions by role", () => {
    const areas = buildDefaultComplianceAreas();
    const risks = buildDefaultComplianceRisks();
    const groups = buildAdvisorQuestions(areas, risks);
    expect(groups.some((g) => g.role === "rf_radio")).toBe(true);
    expect(groups.every((g) => g.questions.length > 0)).toBe(true);
  });
});

describe("compliance exports", () => {
  it("precheck report and warning notes carry the disclaimer and never certify", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const risks = buildDefaultComplianceRisks();
    const report = exportCompliancePrecheckReport(areas, checklist, risks, baseSignals);
    expect(report).toContain("Pre-check only");
    expect(report.toLowerCase()).not.toContain("is certified");
    const notes = exportPilotUserWarningNotes();
    expect(notes).toContain("not a safety device");
    expect(notes).toContain("Do not submerge");
  });

  it("checklist CSV has a header row and one row per item", () => {
    const areas = buildDefaultComplianceAreas();
    const checklist = buildDefaultComplianceChecklist();
    const csv = exportComplianceChecklistCsv(areas, checklist).split("\r\n");
    expect(csv[0]).toContain("Area");
    expect(csv).toHaveLength(checklist.length + 1);
  });
});
