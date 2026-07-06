import type { Project, ValidationResult } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { activeBlocks, makeAction, makeCard, numbered } from "./templates";

/** Build a polished, email-style expert-review prompt string. */
export function buildExpertReviewPrompt(project: Project, validation: ValidationResult[]): string {
  const active = activeBlocks(project);
  const counts = validation.reduce<Record<string, number>>((a, v) => ((a[v.severity] = (a[v.severity] ?? 0) + 1), a), {});
  const inScope = active.filter((b) => b.status === "required").map((b) => b.name);
  const optional = active.filter((b) => b.status !== "required").map((b) => `${b.name} (${b.status})`);

  return [
    `Subject: Hardware architecture review — ${project.projectName} (${project.revision})`,
    "",
    "Hi,",
    "",
    `I'm at the pre-schematic stage of ${project.productName}, a USB-powered ESP32 greenhouse monitor. I'd value a brutally honest review of the architecture before I commit to a schematic/PCB. This is an architecture sketch, not a manufacturing-ready design.`,
    "",
    "## Context",
    project.productContext,
    "",
    "## Operating environment",
    project.operatingEnvironment,
    "",
    "## Current architecture (active blocks)",
    ...active.map((b) => `- ${b.name} [${b.category}, ${b.status}, risk:${b.riskLevel}]`),
    "",
    "## In scope (required)",
    inScope.length ? inScope.map((s) => `- ${s}`).join("\n") : "- (none marked required)",
    "",
    "## Optional / deferred",
    optional.length ? optional.map((s) => `- ${s}`).join("\n") : "- (none)",
    "",
    "## Explicitly excluded (MVP scope discipline)",
    project.hardExclusions.map((x) => `- ${x}`).join("\n"),
    "",
    "## Artifacts I can share",
    "- Block diagram + schematic-style SVG sketch",
    "- Connection/netlist table (CSV)",
    "- BOM draft (CSV, candidate parts only)",
    "- Firmware pin map (CSV)",
    "- Test-point list",
    "- This review pack (Markdown)",
    "",
    `## Automated self-check: ${counts.critical ?? 0} critical, ${counts.error ?? 0} error, ${counts.warning ?? 0} warning findings.`,
    "",
    "## Specific questions",
    numbered(project.reviewQuestions.map((q) => q.question)),
    "",
    "## What I'm asking for",
    "- Please be blunt: what is wrong, risky, or naive here?",
    "- What is most likely to fail in a humid greenhouse?",
    "- What should I REMOVE or SIMPLIFY before spending money on a PCB?",
    "- What would block CE/RoHS or a small pilot run later?",
    "",
    "I'm optimising for a simple, trustworthy Rev 0.1 — not a feature-rich board. Thank you!",
    "",
    "— Founder, Bloomii",
  ].join("\n");
}

/** Wrap the expert prompt as a Copilot response with a copy card. */
export function generateExpertPrompt(project: Project, validation: ValidationResult[]): CopilotResponse {
  const text = buildExpertReviewPrompt(project, validation);
  return {
    intent: "expert_prompt",
    content: ["## Expert-review prompt", "", "Copy this and send it to an electronics engineer:", "", "```text", text, "```"].join("\n"),
    relatedBlockIds: [],
    relatedNetIds: [],
    actions: [
      makeCard({
        title: "Copy expert-review prompt",
        description: "Email-style prompt for an electronics engineer.",
        severity: "info",
        actionType: "copy_text",
        relatedBlockIds: [],
        copyText: text,
        action: makeAction({ actionType: "copy_text", copyText: text }),
      }),
    ],
  };
}
