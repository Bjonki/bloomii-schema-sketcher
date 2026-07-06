import type { Project } from "@/types/schema";
import type {
  CoverageRow,
  TestCategory,
  TestCoverageMatrix,
  TestPlan,
  TestStage,
} from "./testTypes";

/** Ordered coverage matrix columns. */
export const COVERAGE_COLUMNS: TestStage[] = [
  "module_prototype",
  "pcb_bringup",
  "enclosure_test",
  "greenhouse_test",
  "pilot_precheck",
];

/** Coverage matrix rows (capabilities). */
export const COVERAGE_ROWS: { id: string; label: string }[] = [
  { id: "power_reliability", label: "Power reliability" },
  { id: "esp32_boot_debug", label: "ESP32 boot/debug" },
  { id: "wifi_connectivity", label: "Wi-Fi connectivity" },
  { id: "temp_accuracy", label: "Temp accuracy/trust" },
  { id: "humidity_recovery", label: "Humidity recovery" },
  { id: "soil_categories", label: "Soil moisture categories" },
  { id: "light_usefulness", label: "Light usefulness" },
  { id: "enclosure_airflow", label: "Enclosure airflow" },
  { id: "condensation_resilience", label: "Condensation resilience" },
  { id: "telemetry_completeness", label: "Telemetry completeness" },
  { id: "offline_handling", label: "Offline handling" },
  { id: "user_installation", label: "User installation" },
  { id: "pilot_support", label: "Pilot support readiness" },
];

/** Map a test category to the coverage row(s) it contributes to. */
const CATEGORY_TO_ROWS: Record<TestCategory, string[]> = {
  visual_inspection: ["power_reliability"],
  power: ["power_reliability"],
  firmware_bringup: ["esp32_boot_debug"],
  sensor_temp_humidity: ["temp_accuracy", "humidity_recovery"],
  sensor_soil: ["soil_categories"],
  sensor_light: ["light_usefulness"],
  connectivity_wifi: ["wifi_connectivity"],
  telemetry_backend: ["telemetry_completeness"],
  enclosure_environment: ["enclosure_airflow"],
  condensation_humidity: ["condensation_resilience", "humidity_recovery"],
  sunlight_heat: ["temp_accuracy", "enclosure_airflow"],
  debug_testpoints: ["esp32_boot_debug"],
  button_led: ["esp32_boot_debug"],
  continuous_run: ["offline_handling", "telemetry_completeness"],
  greenhouse_field: ["offline_handling"],
  user_installation: ["user_installation"],
  pilot_readiness: ["pilot_support"],
};

/** Compute the coverage matrix from a plan's test cases + phases. */
export function computeCoverageMatrix(plan: TestPlan): TestCoverageMatrix {
  const stageByPhase = new Map(plan.testPhases.map((p) => [p.id, p.stage]));
  // rowId -> stage -> count
  const counts = new Map<string, Map<TestStage, number>>();
  for (const row of COVERAGE_ROWS) counts.set(row.id, new Map());

  for (const tc of plan.testCases) {
    const stage = stageByPhase.get(tc.phase);
    if (!stage) continue;
    const rows = CATEGORY_TO_ROWS[tc.category] ?? [];
    for (const rowId of rows) {
      const m = counts.get(rowId);
      if (!m) continue;
      m.set(stage, (m.get(stage) ?? 0) + 1);
    }
  }

  const rows: CoverageRow[] = COVERAGE_ROWS.map((row) => {
    const m = counts.get(row.id)!;
    const cells = COVERAGE_COLUMNS.map((column) => ({ column, count: m.get(column) ?? 0 }));
    return { id: row.id, label: row.label, cells, total: cells.reduce((a, c) => a + c.count, 0) };
  });

  return { rows, columns: COVERAGE_COLUMNS };
}

/** Coverage rows with zero total (capabilities with no test cases). */
export function coverageGaps(plan: TestPlan): CoverageRow[] {
  return computeCoverageMatrix(plan).rows.filter((r) => r.total === 0);
}

/** Project risks that no test case references. */
export function risksWithoutCoverage(project: Project, plan: TestPlan): { id: string; title: string }[] {
  const covered = new Set(plan.testCases.flatMap((tc) => tc.relatedRisks));
  return project.risks.filter((r) => !covered.has(r.id)).map((r) => ({ id: r.id, title: r.title }));
}
