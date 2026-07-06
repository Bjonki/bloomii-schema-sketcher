import { z } from "zod";

/**
 * Bloomii Schematic Sketcher — canonical data model.
 *
 * Zod schemas are the single source of truth; TypeScript types are inferred from
 * them. Everything described here is an architecture sketch for expert review —
 * never a manufacturing-ready design.
 */

export const SCHEMA_VERSION = 1;

// ---------- enums ----------

export const zoneSchema = z.enum([
  "power",
  "mcu",
  "sensor",
  "soil",
  "debug",
  "mechanical",
]);
export type Zone = z.infer<typeof zoneSchema>;

export const blockCategorySchema = z.enum([
  "power",
  "protection",
  "regulation",
  "mcu",
  "passives",
  "sensor",
  "connector",
  "analog_frontend",
  "user_output",
  "user_input",
  "debug",
  "test",
  "optional_future",
  "note",
]);
export type BlockCategory = z.infer<typeof blockCategorySchema>;

export const blockStatusSchema = z.enum([
  "required",
  "optional",
  "deferred",
  "excluded",
]);
export type BlockStatus = z.infer<typeof blockStatusSchema>;

export const prioritySchema = z.enum(["must", "should", "could", "future"]);
export type Priority = z.infer<typeof prioritySchema>;

export const riskLevelSchema = z.enum(["low", "medium", "high", "critical"]);
export type RiskLevel = z.infer<typeof riskLevelSchema>;

export const portDirectionSchema = z.enum([
  "input",
  "output",
  "bidirectional",
  "passive",
  "power",
]);
export type PortDirection = z.infer<typeof portDirectionSchema>;

export const electricalTypeSchema = z.enum([
  "power",
  "ground",
  "digital",
  "analog",
  "i2c",
  "uart",
  "gpio",
  "reset",
  "boot",
  "mechanical",
  "note",
]);
export type ElectricalType = z.infer<typeof electricalTypeSchema>;

export const signalClassSchema = z.enum([
  "power",
  "ground",
  "i2c",
  "analog",
  "gpio",
  "uart",
  "reset",
  "boot",
  "debug",
  "note",
]);
export type SignalClass = z.infer<typeof signalClassSchema>;

export const portSideSchema = z.enum(["left", "right", "top", "bottom"]);
export type PortSide = z.infer<typeof portSideSchema>;

export const validationSeveritySchema = z.enum([
  "info",
  "warning",
  "error",
  "critical",
]);
export type ValidationSeverity = z.infer<typeof validationSeveritySchema>;

// ---------- entities ----------

export const portSchema = z.object({
  id: z.string(),
  name: z.string(),
  label: z.string(),
  direction: portDirectionSchema,
  electricalType: electricalTypeSchema,
  voltage: z.string().optional(),
  protocol: z.string().optional(),
  notes: z.string().optional(),
  /** Layout hint: which block edge to draw the port on. */
  side: portSideSchema.optional(),
  /** Layout hint: 0..1 position along the side. */
  offset: z.number().optional(),
});
export type Port = z.infer<typeof portSchema>;

export const blockSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: blockCategorySchema,
  description: z.string().optional(),
  status: blockStatusSchema,
  priority: prioritySchema,
  zone: zoneSchema,
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  ports: z.array(portSchema),
  candidateComponents: z.array(z.string()).default([]),
  notes: z.string().optional(),
  riskLevel: riskLevelSchema,
  layoutHints: z.array(z.string()).default([]),
  schematicHints: z.array(z.string()).default([]),
  validationTags: z.array(z.string()).default([]),
});
export type Block = z.infer<typeof blockSchema>;

export const netSchema = z.object({
  id: z.string(),
  name: z.string(),
  signalClass: signalClassSchema,
  voltage: z.string().optional(),
  sourceBlockId: z.string(),
  sourcePortId: z.string(),
  targetBlockIds: z.array(z.string()).default([]),
  targetPortIds: z.array(z.string()).default([]),
  protocol: z.string().optional(),
  notes: z.string().optional(),
  riskFlags: z.array(z.string()).default([]),
});
export type Net = z.infer<typeof netSchema>;

export const componentSchema = z.object({
  id: z.string(),
  blockId: z.string(),
  reference: z.string(),
  category: z.string(),
  candidatePart: z.string(),
  alternativePart: z.string().optional(),
  required: z.boolean(),
  quantity: z.number(),
  notes: z.string().optional(),
  risk: riskLevelSchema,
});
export type Component = z.infer<typeof componentSchema>;

export const powerRailSchema = z.object({
  id: z.string(),
  name: z.string(),
  voltage: z.string(),
  sourceBlockId: z.string(),
  consumers: z.array(z.string()).default([]),
  notes: z.string().optional(),
});
export type PowerRail = z.infer<typeof powerRailSchema>;

export const pinMapItemSchema = z.object({
  id: z.string(),
  mcuPin: z.string(),
  function: z.string(),
  connectedToBlockId: z.string().optional(),
  connectedToPortId: z.string().optional(),
  required: z.boolean(),
  constraints: z.string().optional(),
  notes: z.string().optional(),
});
export type PinMapItem = z.infer<typeof pinMapItemSchema>;

export const testPointSchema = z.object({
  id: z.string(),
  label: z.string(),
  signal: z.string(),
  connectedNetId: z.string().optional(),
  locationBlockId: z.string().optional(),
  reason: z.string(),
  required: z.boolean(),
});
export type TestPoint = z.infer<typeof testPointSchema>;

export const riskSchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: riskLevelSchema,
  affectedBlockIds: z.array(z.string()).default([]),
  description: z.string(),
  mitigation: z.string().optional(),
  status: z.enum(["open", "mitigated", "accepted"]).default("open"),
});
export type Risk = z.infer<typeof riskSchema>;

export const reviewQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  category: z.string().optional(),
  priority: prioritySchema.optional(),
  relatedBlockIds: z.array(z.string()).default([]),
});
export type ReviewQuestion = z.infer<typeof reviewQuestionSchema>;

export const layoutConstraintSchema = z.object({
  id: z.string(),
  scope: z.enum(["board", "net", "block", "placement", "thermal", "rf"]),
  text: z.string(),
  blockId: z.string().optional(),
});
export type LayoutConstraint = z.infer<typeof layoutConstraintSchema>;

/** Product/hardware strategy decision status. */
export const decisionStatusSchema = z.enum([
  "open",
  "recommended_now",
  "test_soon",
  "defer",
  "avoid_for_now",
  "decided",
]);
export type DecisionStatus = z.infer<typeof decisionStatusSchema>;

/** A Bloomii Decision Engine entry — what belongs in Rev 0.1, what to defer, etc. */
export const decisionSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  currentRecommendation: z.string(),
  status: decisionStatusSchema,
  whyItMatters: z.string(),
  riskLevel: riskLevelSchema,
  evidenceNeeded: z.string().optional(),
  smallestTest: z.string(),
  decisionUnlocked: z.string(),
  relatedBlocks: z.array(z.string()).default([]),
  relatedRisks: z.array(z.string()).default([]),
  notes: z.string().default(""),
});
export type Decision = z.infer<typeof decisionSchema>;

export const projectSchema = z.object({
  id: z.string(),
  schemaVersion: z.number().default(SCHEMA_VERSION),
  projectName: z.string(),
  revision: z.string(),
  productName: z.string(),
  description: z.string(),
  productContext: z.string(),
  operatingEnvironment: z.string(),
  designGoals: z.array(z.string()).default([]),
  lifecycleStage: z.string(),
  hardExclusions: z.array(z.string()).default([]),
  blocks: z.array(blockSchema),
  nets: z.array(netSchema),
  components: z.array(componentSchema),
  powerRails: z.array(powerRailSchema),
  connectors: z.array(z.string()).default([]),
  pinMap: z.array(pinMapItemSchema),
  testPoints: z.array(testPointSchema),
  bom: z.array(componentSchema),
  risks: z.array(riskSchema),
  reviewQuestions: z.array(reviewQuestionSchema),
  layoutConstraints: z.array(layoutConstraintSchema).default([]),
  decisions: z.array(decisionSchema).default([]),
  notes: z.string().default(""),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof projectSchema>;

// ---------- validation output ----------

export interface ValidationResult {
  id: string;
  severity: ValidationSeverity;
  title: string;
  message: string;
  relatedBlockIds: string[];
  relatedNetIds: string[];
  recommendation: string;
}

/** The always-visible disclaimer shown across the app + every export. */
export const OUTPUT_DISCLAIMER =
  "Architecture sketch, not a manufacturing-ready schematic. Every electronics design must be reviewed by a qualified engineer before manufacture.";

/** Safe-parse a project from unknown JSON, returning a typed result. */
export function parseProject(
  input: unknown,
): { ok: true; project: Project } | { ok: false; error: string } {
  const source =
    input && typeof input === "object" && "project" in input
      ? (input as { project: unknown }).project
      : input;
  const result = projectSchema.safeParse(source);
  if (result.success) return { ok: true, project: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "Invalid project." };
}
