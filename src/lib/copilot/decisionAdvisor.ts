import type { Decision, Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";

const LINE = "---\n_Copilot is a deterministic reviewer. Not manufacturing-ready; confirm with a qualified engineer._";

const STATUS_LABEL: Record<Decision["status"], string> = {
  open: "Open",
  recommended_now: "Recommended now",
  test_soon: "Test soon",
  defer: "Defer",
  avoid_for_now: "Avoid for now",
  decided: "Decided",
};

function decisions(project: Project): Decision[] {
  return project.decisions ?? [];
}

/** "What decisions are blocking PCB Rev 0.1?" */
export function generateDecisionsBlocking(project: Project): CopilotResponse {
  const blocking = decisions(project).filter((d) => d.status === "open" || d.status === "recommended_now");
  const content = [
    "## Decisions blocking PCB Rev 0.1",
    "",
    blocking.length === 0
      ? "Nothing is strictly blocking — but confirm the recommended-now decisions with an expert before committing."
      : "These are still open or awaiting confirmation and gate the schematic:",
    "",
    ...blocking.map((d) => `### ${d.title} — **${STATUS_LABEL[d.status]}**\n- Recommendation: ${d.currentRecommendation}\n- Unlocks: ${d.decisionUnlocked}\n- Smallest test: ${d.smallestTest}\n`),
    LINE,
  ].join("\n");
  return { intent: "decisions_blocking", content, relatedBlockIds: blocking.flatMap((d) => d.relatedBlocks), relatedNetIds: [], actions: [] };
}

/** "What can we safely defer?" */
export function generateDecisionsDefer(project: Project): CopilotResponse {
  const deferable = decisions(project).filter((d) => d.status === "defer" || d.status === "avoid_for_now");
  const content = [
    "## Safe to defer / avoid for the MVP",
    "",
    deferable.length === 0
      ? "No deferral decisions recorded yet."
      : bullets(deferable.map((d) => `**${d.title}** — ${STATUS_LABEL[d.status]}. ${d.whyItMatters} _Smaller step:_ ${d.smallestTest}`)),
    "",
    "Deferring keeps Rev 0.1 simple and reviewable — you can revisit these after the core value loop is proven.",
    "",
    LINE,
  ].join("\n");
  return { intent: "decisions_defer", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What should we test before schematic?" */
export function generateDecisionsTest(project: Project): CopilotResponse {
  const toTest = decisions(project).filter((d) => d.status === "test_soon" || d.status === "open");
  const content = [
    "## Test before you commit to a schematic",
    "",
    toTest.length === 0
      ? "No open/test-soon decisions — but still bench-prototype the sensors."
      : bullets(toTest.map((d) => `**${d.title}** (${STATUS_LABEL[d.status]}) — ${d.smallestTest}`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "decisions_test", content, relatedBlockIds: toTest.flatMap((d) => d.relatedBlocks), relatedNetIds: [], actions: [] };
}

/** "What is the smallest test for each open decision?" */
export function generateDecisionsSmallestTests(project: Project): CopilotResponse {
  const all = decisions(project).filter((d) => d.status !== "decided");
  const content = [
    "## Smallest test for each undecided item",
    "",
    all.length === 0 ? "Every decision is decided." : numbered(all.map((d) => `**${d.title}:** ${d.smallestTest}`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "decisions_smallest_tests", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What should we ask an electronics expert?" */
export function generateDecisionsExpert(project: Project): CopilotResponse {
  const risky = decisions(project).filter((d) => d.status === "open" || d.riskLevel === "high" || d.riskLevel === "critical");
  const content = [
    "## What to ask an electronics expert",
    "",
    risky.length === 0
      ? "Ask the expert to sanity-check the overall architecture and the ESP32 antenna keepout."
      : bullets(risky.map((d) => `**${d.title}** — ${d.currentRecommendation}. Ask: is this sensible, and what unlocks *"${d.decisionUnlocked}"*?${d.evidenceNeeded ? ` (Evidence: ${d.evidenceNeeded})` : ""}`)),
    "",
    "Also ask what to remove or simplify before spending money on a PCB.",
    "",
    LINE,
  ].join("\n");
  return { intent: "decisions_expert", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
