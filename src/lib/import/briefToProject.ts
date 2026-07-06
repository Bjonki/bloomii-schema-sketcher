import type { Block, Decision, Project, Risk } from "@/types/schema";
import { SCHEMA_VERSION } from "@/types/schema";
import { genId, nowIso } from "@/data/ids";
import type { ParsedBlock, ParsedBrief } from "./briefParser";

/**
 * Brief Importer — apply a ParsedBrief to a project.
 *
 * Pure functions: merge preserves user edits and never duplicates equivalent
 * blocks; replace builds a fresh (schema-valid) project from the brief. Both
 * produce architecture sketches for expert review, not manufacturing designs.
 */

export interface MergeDiff {
  addedBlocks: string[];
  updatedBlocks: string[];
  skippedBlocks: string[];
  addedRisks: string[];
  addedExclusions: string[];
  addedDecisions: string[];
}

export interface MergeResult {
  project: Project;
  diff: MergeDiff;
}

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** Two blocks are equivalent if they share an id or a normalized name. */
function findEquivalent(blocks: Block[], pb: ParsedBlock): Block | undefined {
  const targetName = normalizeName(pb.name);
  return blocks.find((b) => b.id === pb.id || normalizeName(b.name) === targetName);
}

let placeCounter = 0;
function toSchemaBlock(pb: ParsedBlock): Block {
  const index = placeCounter++;
  const col = index % 4;
  const row = Math.floor(index / 4);
  return {
    id: pb.id,
    name: pb.name,
    category: pb.category,
    status: pb.status,
    priority: pb.priority,
    zone: pb.zone,
    x: 80 + col * 250,
    y: 80 + row * 170,
    width: 190,
    height: 120,
    ports: [],
    candidateComponents: [...pb.candidateComponents],
    notes: pb.notes || undefined,
    riskLevel: pb.riskLevel,
    layoutHints: [],
    schematicHints: [],
    validationTags: [],
  };
}

function appendNote(existing: string | undefined, addition: string): string | undefined {
  if (!addition) return existing;
  const base = existing ?? "";
  if (base.includes(addition)) return existing;
  return `${base}${base ? " " : ""}${addition}`.trim();
}

/**
 * Merge a parsed brief into an existing project. Preserves existing block
 * status/priority; only appends notes and adds missing items.
 */
export function mergeBriefIntoProject(project: Project, parsed: ParsedBrief): MergeResult {
  placeCounter = 0;
  const diff: MergeDiff = {
    addedBlocks: [],
    updatedBlocks: [],
    skippedBlocks: [],
    addedRisks: [],
    addedExclusions: [],
    addedDecisions: [],
  };

  // ----- blocks -----
  let blocks = [...project.blocks];
  const newBlocks: Block[] = [];
  for (const pb of parsed.blocks) {
    const existing = findEquivalent(blocks, pb);
    if (existing) {
      const merged = appendNote(existing.notes, pb.notes);
      if (merged !== existing.notes) {
        blocks = blocks.map((b) => (b.id === existing.id ? { ...b, notes: merged } : b));
        diff.updatedBlocks.push(existing.name);
      } else {
        diff.skippedBlocks.push(existing.name);
      }
    } else {
      newBlocks.push(toSchemaBlock(pb));
      diff.addedBlocks.push(pb.name);
    }
  }
  blocks = [...blocks, ...newBlocks];

  // ----- risks -----
  const risks: Risk[] = [...project.risks];
  for (const pr of parsed.risks) {
    if (risks.some((r) => r.title.toLowerCase() === pr.title.toLowerCase())) continue;
    risks.push({
      id: genId("risk"),
      title: pr.title,
      severity: pr.severity,
      affectedBlockIds: [],
      description: pr.description,
      mitigation: pr.mitigation,
      status: "open",
    });
    diff.addedRisks.push(pr.title);
  }

  // ----- exclusions -----
  const hardExclusions = [...project.hardExclusions];
  for (const ex of parsed.exclusions) {
    if (hardExclusions.some((h) => normalizeName(h) === normalizeName(ex.label))) continue;
    hardExclusions.push(ex.label);
    diff.addedExclusions.push(ex.label);
  }

  // ----- decisions -----
  const decisions: Decision[] = [...project.decisions];
  for (const pd of parsed.decisions) {
    if (decisions.some((d) => d.id === pd.id || d.title.toLowerCase() === pd.title.toLowerCase())) continue;
    decisions.push({
      id: pd.id,
      title: pd.title,
      category: pd.category,
      currentRecommendation: pd.currentRecommendation,
      status: pd.status,
      whyItMatters: pd.whyItMatters,
      riskLevel: pd.riskLevel,
      smallestTest: pd.smallestTest,
      decisionUnlocked: "Imported from brief — review before committing.",
      relatedBlocks: [],
      relatedRisks: [],
      notes: "",
    });
    diff.addedDecisions.push(pd.title);
  }

  const next: Project = {
    ...project,
    blocks,
    risks,
    hardExclusions,
    decisions,
    notes: appendNote(project.notes, "Merged content from an imported brief — review before committing.") ?? project.notes,
    updatedAt: nowIso(),
  };

  return { project: next, diff };
}

/** Build a fresh, schema-valid project from a parsed brief. */
export function replaceProjectFromBrief(parsed: ParsedBrief, now = nowIso()): Project {
  placeCounter = 0;
  const blocks = parsed.blocks.map((pb) => toSchemaBlock(pb));

  const risks: Risk[] = parsed.risks.map((pr) => ({
    id: genId("risk"),
    title: pr.title,
    severity: pr.severity,
    affectedBlockIds: [],
    description: pr.description,
    mitigation: pr.mitigation,
    status: "open" as const,
  }));

  const decisions: Decision[] = parsed.decisions.map((pd) => ({
    id: pd.id,
    title: pd.title,
    category: pd.category,
    currentRecommendation: pd.currentRecommendation,
    status: pd.status,
    whyItMatters: pd.whyItMatters,
    riskLevel: pd.riskLevel,
    smallestTest: pd.smallestTest,
    decisionUnlocked: "Imported from brief — review before committing.",
    relatedBlocks: [],
    relatedRisks: [],
    notes: "",
  }));

  const environment = parsed.detections
    .filter((d) => d.kind === "environment")
    .map((d) => d.label)
    .join(", ");

  return {
    id: genId("brief"),
    schemaVersion: SCHEMA_VERSION,
    projectName: "Imported Brief — Architecture Sketch",
    revision: "Rev 0.1 (imported architecture sketch)",
    productName: "Imported Hardware Brief",
    description: "Structured architecture sketch generated from a pasted hardware brief.",
    productContext: parsed.sourceText.replace(/\s+/g, " ").trim().slice(0, 600),
    operatingEnvironment: environment || "Not specified in the brief.",
    designGoals: [],
    lifecycleStage: "Imported brief (pre-PCB architecture sketch)",
    hardExclusions: parsed.exclusions.map((e) => e.label),
    blocks,
    nets: [],
    components: [],
    powerRails: [],
    connectors: [],
    pinMap: [],
    testPoints: [],
    bom: [],
    risks,
    reviewQuestions: [],
    layoutConstraints: [],
    decisions,
    notes: "Generated by the Brief Importer from a pasted brief. Architecture sketch for expert review — not manufacturing-ready.",
    createdAt: now,
    updatedAt: now,
  };
}
