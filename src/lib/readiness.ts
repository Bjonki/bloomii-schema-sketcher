import type { Decision, DecisionStatus, Project } from "@/types/schema";
import { summarizeValidation, validateProject } from "@/lib/validation";

export interface ReadinessCategory {
  name: string;
  score: number; // 0..100
  note: string;
}

export interface ReadinessResult {
  categories: ReadinessCategory[];
  total: number; // 0..100
  label: string;
}

const STATUS_SCORE: Record<DecisionStatus, number> = {
  decided: 100,
  recommended_now: 82,
  defer: 82,
  avoid_for_now: 82,
  test_soon: 55,
  open: 25,
};

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function decision(project: Project, id: string): Decision | undefined {
  return project.decisions.find((d) => d.id === id);
}

function decisionScore(project: Project, id: string): number {
  const d = decision(project, id);
  return d ? STATUS_SCORE[d.status] : 40;
}

function avg(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

const REQUIRED_TP = [/5\s*v|vbus/i, /3\.?3|3v3/i, /gnd|ground/i, /soil|adc/i, /sda/i, /scl/i, /tx/i, /rx/i];

/**
 * Compute a Rev 0.1 REVIEW-readiness score (not manufacture readiness).
 * Blends validation, decision clarity, and coverage of the MVP essentials.
 */
export function computeReadiness(project: Project): ReadinessResult {
  const results = validateProject(project);
  const counts = summarizeValidation(results);
  const blocks = project.blocks.filter((b) => b.status !== "excluded");
  const has = (id: string) => blocks.some((b) => b.id === id);

  // 1. Architecture clarity
  const archScore = clamp(100 - counts.critical * 45 - counts.error * 18 - counts.warning * 4);

  // 2. MVP discipline
  const forbidden = results.filter((r) => r.id.startsWith("forbidden_")).length;
  const disciplineBase = 100 - forbidden * 40;
  const avoidAvg = avg([decisionScore(project, "automation_outputs"), decisionScore(project, "ph_ec_co2"), decisionScore(project, "wireless_pods")]);
  const disciplineScore = clamp((disciplineBase + avoidAvg) / 2);

  // 3. Power decision
  const powerScore = clamp(avg([decisionScore(project, "power_model"), decisionScore(project, "battery_charger")]));

  // 4. MCU decision
  const mcuScore = clamp(decisionScore(project, "mcu_choice"));

  // 5. Sensor decision
  const sensorScore = clamp(avg([decisionScore(project, "temp_rh_placement"), decisionScore(project, "light_sensor")]));

  // 6. Soil probe decision
  const soilScore = clamp(avg([decisionScore(project, "soil_probe"), decisionScore(project, "soil_connector")]));

  // 7. Debug / test readiness
  const tpCoverage = REQUIRED_TP.filter((re) => project.testPoints.some((t) => re.test(`${t.label} ${t.signal}`))).length;
  const debugScore = clamp((has("debug_header") ? 30 : 0) + (tpCoverage / REQUIRED_TP.length) * 70);

  // 8. Risk documentation
  const hasEnvRisk = project.risks.some((r) => /humid|condensation|greenhouse|sun|temperature|wi-?fi/i.test(`${r.title} ${r.description}`));
  const riskScore = clamp((hasEnvRisk ? 40 : 0) + Math.min(60, project.risks.length * 10));

  // 9. Expert-review readiness
  const reviewScore = clamp((counts.critical + counts.error === 0 ? 55 : 15) + Math.min(45, project.reviewQuestions.length * 4));

  const categories: ReadinessCategory[] = [
    { name: "Architecture clarity", score: archScore, note: `${counts.critical} critical · ${counts.error} error · ${counts.warning} warning` },
    { name: "MVP discipline", score: disciplineScore, note: forbidden ? `${forbidden} forbidden feature(s) present` : "No scope creep detected" },
    { name: "Power decision", score: powerScore, note: `${decision(project, "power_model")?.status ?? "open"} / ${decision(project, "battery_charger")?.status ?? "open"}` },
    { name: "MCU decision", score: mcuScore, note: decision(project, "mcu_choice")?.status ?? "open" },
    { name: "Sensor decision", score: sensorScore, note: `temp/RH ${decision(project, "temp_rh_placement")?.status ?? "open"} · light ${decision(project, "light_sensor")?.status ?? "open"}` },
    { name: "Soil probe decision", score: soilScore, note: `probe ${decision(project, "soil_probe")?.status ?? "open"} · connector ${decision(project, "soil_connector")?.status ?? "open"}` },
    { name: "Debug / test readiness", score: debugScore, note: `${tpCoverage}/${REQUIRED_TP.length} key test points${has("debug_header") ? " · debug header" : ""}` },
    { name: "Risk documentation", score: riskScore, note: `${project.risks.length} risks${hasEnvRisk ? " · env covered" : ""}` },
    { name: "Expert-review readiness", score: reviewScore, note: `${counts.critical + counts.error === 0 ? "no blockers" : "blockers present"} · ${project.reviewQuestions.length} questions` },
  ];

  const total = clamp(avg(categories.map((c) => c.score)));
  return { categories, total, label: "Review readiness, not manufacture readiness." };
}
