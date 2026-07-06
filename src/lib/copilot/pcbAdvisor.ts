import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets } from "./templates";
import type { PcbConstraint } from "@/lib/pcb";
import { CATEGORY_LABEL, STATUS_LABEL, buildPcbConstraints } from "@/lib/pcb";

const LINE = "---\n_Copilot is a deterministic reviewer. Not an autorouter; a PCB designer must apply judgement and review._";

function resolve(project: Project, constraints?: PcbConstraint[]): PcbConstraint[] {
  return constraints ?? buildPcbConstraints(project);
}

function line(c: PcbConstraint): string {
  return `**${c.title}** (${CATEGORY_LABEL[c.category]}) — ${c.implementationGuidance[0] ?? c.description}`;
}

/** "What layout constraints are most critical?" */
export function generatePcbCritical(project: Project, constraints?: PcbConstraint[]): CopilotResponse {
  const cs = resolve(project, constraints);
  const critical = cs.filter((c) => c.severity === "critical");
  const content = [
    "## Most critical PCB layout constraints",
    "",
    critical.length === 0 ? "No constraints flagged critical." : bullets(critical.map(line)),
    "",
    "Get these wrong and the board's core functions (Wi-Fi, soil sensing) fail.",
    "",
    LINE,
  ].join("\n");
  return { intent: "pcb_critical", content, relatedBlockIds: critical.flatMap((c) => c.appliesToBlockIds), relatedNetIds: [], actions: [] };
}

/** "What should a PCB designer know first?" */
export function generatePcbDesignerFirst(project: Project, constraints?: PcbConstraint[]): CopilotResponse {
  const cs = resolve(project, constraints);
  const musts = cs.filter((c) => c.priority === "must");
  const content = [
    "## What the PCB designer should know first",
    "",
    bullets(musts.map(line)),
    "",
    "Zone the board (USB/power, MCU/antenna, sensor exposure, soil/analog, debug/test, mechanical), then honour the antenna keepout and the soil analog chain.",
    "",
    LINE,
  ].join("\n");
  return { intent: "pcb_designer_first", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What is most likely to cause bad sensor readings?" */
export function generatePcbBadSensor(project: Project, constraints?: PcbConstraint[]): CopilotResponse {
  const cs = resolve(project, constraints);
  const relevant = cs.filter(
    (c) => c.category === "sensor_placement" || (c.category === "analog") || (c.category === "environmental" && c.appliesToBlockIds.some((b) => /temp|light|soil/.test(b))),
  );
  const content = [
    "## Most likely causes of bad sensor readings",
    "",
    bullets(relevant.map(line)),
    "",
    "Heat bias on temp/RH, a fouled optical path, and an unprotected/noisy soil analog line are the usual culprits.",
    "",
    LINE,
  ].join("\n");
  return { intent: "pcb_bad_sensor", content, relatedBlockIds: relevant.flatMap((c) => c.appliesToBlockIds), relatedNetIds: [], actions: [] };
}

/** "What could make Wi-Fi fail?" */
export function generatePcbWifiFail(project: Project, constraints?: PcbConstraint[]): CopilotResponse {
  const cs = resolve(project, constraints);
  const relevant = cs.filter((c) => c.category === "rf_antenna" || (c.category === "power" && c.appliesToBlockIds.includes("esp32")) || (c.category === "analog" && c.title.toLowerCase().includes("wi-fi")));
  const content = [
    "## What could make Wi-Fi fail",
    "",
    bullets(relevant.map(line)),
    "",
    "Antenna keepout violations and an under-supplied 3.3V rail during transmit bursts are the top two failure modes.",
    "",
    LINE,
  ].join("\n");
  return { intent: "pcb_wifi_fail", content, relatedBlockIds: ["esp32"], relatedNetIds: [], actions: [] };
}

/** "What constraints are still open?" */
export function generatePcbOpen(project: Project, constraints?: PcbConstraint[]): CopilotResponse {
  const cs = resolve(project, constraints);
  const open = cs.filter((c) => c.status === "open" || c.status === "needs_expert_review");
  const content = [
    "## Open PCB constraints",
    "",
    open.length === 0 ? "Every constraint is accepted or rejected." : bullets(open.map((c) => `${line(c)} _(${STATUS_LABEL[c.status]})_`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "pcb_open", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
