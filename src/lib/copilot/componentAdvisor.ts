import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import {
  DEFAULT_COMPONENT_LIBRARY,
  buildComponentMappings,
  entryById,
  evaluateComponentReadiness,
  generateComponentReviewQuestions,
} from "@/lib/components";

const LINE = "---\n_Copilot is a deterministic reviewer. Not manufacturing-ready; confirm exact parts with a qualified engineer._";

/** Resolve library + mappings, defaulting to project-derived candidates. */
function resolve(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): { library: ComponentLibraryEntry[]; mappings: ComponentMapping[] } {
  const lib = library ?? DEFAULT_COMPONENT_LIBRARY;
  return { library: lib, mappings: mappings ?? buildComponentMappings(project, lib) };
}

function blockName(project: Project, id: string): string {
  return project.blocks.find((b) => b.id === id)?.name ?? id;
}

/** "Which components are blocking PCB Rev 0.1?" */
export function generateComponentsBlocking(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): CopilotResponse {
  const ctx = resolve(project, library, mappings);
  const blocking = evaluateComponentReadiness(project, ctx.library, ctx.mappings).filter(
    (i) => i.severity === "error" || i.severity === "critical",
  );
  const content = [
    "## Components blocking PCB Rev 0.1",
    "",
    blocking.length === 0
      ? "Nothing hard-blocks the layout right now — but confirm every exact part with an engineer before committing."
      : bullets(blocking.map((i) => `**${i.role}** (${blockName(project, i.blockId)}) — ${i.message} _${i.recommendation}_ (gates: ${i.stage})`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "components_blocking", content, relatedBlockIds: blocking.map((i) => i.blockId), relatedNetIds: [], actions: [] };
}

/** "Which mappings are too vague?" */
export function generateComponentsVague(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): CopilotResponse {
  const ctx = resolve(project, library, mappings);
  const vague = ctx.mappings.filter((m) => {
    const selected = entryById(ctx.library, m.selectedEntryId);
    const hasSelection = !!selected || !!m.manualOverride?.trim();
    return !hasSelection || m.mappingConfidence === "unmapped" || m.mappingConfidence === "low";
  });
  const content = [
    "## Mappings that are still too vague",
    "",
    vague.length === 0
      ? "Every mapping has at least a medium-confidence candidate. Good."
      : bullets(vague.map((m) => `**${m.componentRole}** (${blockName(project, m.blockId)}) — confidence: ${m.mappingConfidence}. ${m.warnings.join(" ") || "Pick a concrete candidate."}`)),
    "",
    "Tighten these to a specific candidate + package before schematic capture.",
    "",
    LINE,
  ].join("\n");
  return { intent: "components_vague", content, relatedBlockIds: vague.map((m) => m.blockId), relatedNetIds: [], actions: [] };
}

/** "Which prototype parts are risky for pilot?" */
export function generateComponentsPrototypeRisk(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): CopilotResponse {
  const ctx = resolve(project, library, mappings);
  const risky = ctx.mappings
    .map((m) => ({ m, e: entryById(ctx.library, m.selectedEntryId) }))
    .filter(({ e }) => e && (e.maturity === "prototype_only" || ((e.maturity === "pilot_candidate") && (e.riskLevel === "high" || e.riskLevel === "critical"))));
  const content = [
    "## Prototype parts risky for a pilot",
    "",
    risky.length === 0
      ? "No prototype-only or high-risk pilot parts selected. Still validate the pilot candidates in a real greenhouse."
      : bullets(risky.map(({ m, e }) => `**${e!.displayName}** (${blockName(project, m.blockId)}) — ${e!.maturity.replace(/_/g, " ")}, ${e!.riskLevel} risk. ${e!.cons.join("; ")}`)),
    "",
    "Swap prototype-only parts for pilot/commercial candidates and characterise the rest before a 10–20 unit run.",
    "",
    LINE,
  ].join("\n");
  return { intent: "components_prototype_risk", content, relatedBlockIds: risky.map(({ m }) => m.blockId), relatedNetIds: [], actions: [] };
}

/** "What exact parts must be chosen before KiCad?" */
export function generateComponentsExactParts(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): CopilotResponse {
  const ctx = resolve(project, library, mappings);
  const need = ctx.mappings.filter((m) => {
    const requiresExact = m.candidateEntryIds.some((id) => entryById(ctx.library, id)?.exactPartRequiredBeforePcb);
    const selected = entryById(ctx.library, m.selectedEntryId);
    const footprintConcrete = !!selected && selected.kicadFootprintCandidates.some((f) => !/todo|tbd|select|placeholder|varies/i.test(f));
    return requiresExact && (!selected || !footprintConcrete);
  });
  const content = [
    "## Exact parts to choose before KiCad",
    "",
    need.length === 0
      ? "Every exact-part-required component has a concrete part + footprint. Ready to draw the schematic."
      : numbered(need.map((m) => `**${m.componentRole}** (${blockName(project, m.blockId)}) — pick the exact part + confirm the KiCad footprint.`)),
    "",
    "KiCad readiness needs a real symbol + footprint for each of these.",
    "",
    LINE,
  ].join("\n");
  return { intent: "components_exact_parts", content, relatedBlockIds: need.map((m) => m.blockId), relatedNetIds: [], actions: [] };
}

/** "What should be asked of an electronics engineer?" */
export function generateComponentsExpertQuestions(
  project: Project,
  library?: ComponentLibraryEntry[],
  mappings?: ComponentMapping[],
): CopilotResponse {
  const ctx = resolve(project, library, mappings);
  const groups = generateComponentReviewQuestions(project, ctx.library, ctx.mappings);
  const content = [
    "## Questions for the electronics engineer",
    "",
    groups.length === 0
      ? "No high-risk mappings — but still ask for a full schematic + footprint review."
      : groups
          .map((g) => `### ${g.role} (${blockName(project, g.blockId)})\n${g.questions.map((q) => `- ${q}`).join("\n")}`)
          .join("\n\n"),
    "",
    LINE,
  ].join("\n");
  return { intent: "components_expert_questions", content, relatedBlockIds: groups.map((g) => g.blockId), relatedNetIds: [], actions: [] };
}
