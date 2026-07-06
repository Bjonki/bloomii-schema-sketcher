import { genId, nowIso } from "@/data/ids";
import { classifyFeedback, type ExpertReviewContext } from "./expertReviewClassifier";
import { parseFeedbackText } from "./expertReviewParser";
import type {
  ActionPriority,
  ActionType,
  DueStage,
  ExpertAction,
  ExpertFeedbackItem,
  ExpertReviewSession,
  FeedbackCategory,
  FeedbackSeverity,
  FeedbackStatus,
  FeedbackType,
  ReviewedArtifact,
  ReviewerRole,
} from "./expertReviewTypes";
import { BLOCKING_SEVERITIES, BOARD_COLUMNS } from "./expertReviewTypes";

/**
 * Expert review engine — imports pasted feedback into a classified session,
 * proposes (never auto-applies) actions, and summarises the feedback board.
 * Deterministic + local-first.
 */

// ---------- code helpers ----------

function nextNumericCode(prefix: string, existingCodes: string[]): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  const nums = existingCodes.map((c) => re.exec(c)?.[1]).filter((x): x is string => !!x).map((x) => parseInt(x, 10));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(next).padStart(3, "0")}`;
}

// ---------- action proposal ----------

const PRIORITY_BY_SEVERITY: Record<FeedbackSeverity, ActionPriority> = {
  critical: "critical",
  major: "high",
  warning: "medium",
  suggestion: "low",
  info: "low",
};

const DUE_BY_CATEGORY: Partial<Record<FeedbackCategory, DueStage>> = {
  scope: "before_expert_review",
  compliance: "before_expert_review",
  safety: "before_expert_review",
  power: "before_pcb_layout",
  esp32_mcu: "before_pcb_layout",
  rf_antenna: "before_pcb_layout",
  pcb_layout: "before_pcb_layout",
  sensor_soil: "before_pcb_layout",
  sensor_temp_humidity: "before_pcb_layout",
  sensor_light: "before_pcb_layout",
  connector: "before_pcb_layout",
  enclosure: "before_pcb_manufacture",
  manufacturability: "before_pcb_manufacture",
  bom_component: "before_pcb_manufacture",
  firmware: "before_bringup",
  telemetry: "before_bringup",
  debug_test: "before_bringup",
  documentation: "before_expert_review",
};

/** Which action types a feedback item suggests. Order matters (primary first). */
function proposedActionTypes(category: FeedbackCategory, feedbackType: FeedbackType): ActionType[] {
  if (feedbackType === "question") return ["ask_followup"];
  if (feedbackType === "removal_suggestion") return ["remove_feature", "update_requirement"];
  if (feedbackType === "defer_suggestion") return ["defer_feature", "update_requirement"];
  if (feedbackType === "documentation_note") return ["ask_followup"];
  if (feedbackType === "test_recommendation") return ["add_test"];

  const types: ActionType[] = [];
  switch (category) {
    case "power":
      types.push("update_schematic", "update_pcb_constraint");
      break;
    case "esp32_mcu":
      types.push("update_pin_map", "update_schematic");
      break;
    case "rf_antenna":
      types.push("update_pcb_constraint", "update_schematic");
      break;
    case "sensor_soil":
      types.push("update_schematic", "update_pcb_constraint", "add_test");
      break;
    case "sensor_temp_humidity":
    case "sensor_light":
      types.push("update_pcb_constraint", "add_test");
      break;
    case "connector":
    case "enclosure":
      types.push("update_pcb_constraint", "add_test");
      break;
    case "firmware":
      types.push("update_firmware");
      break;
    case "telemetry":
      types.push("update_telemetry");
      break;
    case "debug_test":
      types.push("update_schematic", "add_test");
      break;
    case "bom_component":
      types.push("update_component");
      break;
    case "pcb_layout":
      types.push("update_pcb_constraint");
      break;
    case "manufacturability":
      types.push("update_footprint", "update_pcb_constraint");
      break;
    case "compliance":
    case "scope":
    case "safety":
      types.push("document_risk", "update_requirement");
      break;
    default:
      types.push("update_schematic");
  }
  if (feedbackType === "risk" && !types.includes("document_risk")) types.unshift("document_risk");
  return types;
}

function buildActions(item: ExpertFeedbackItem, ctx: ExpertReviewContext, existingCodes: string[]): ExpertAction[] {
  const types = proposedActionTypes(item.category, item.feedbackType);
  const codes = [...existingCodes];
  return types.map((actionType) => {
    const code = nextNumericCode("ACT", codes);
    codes.push(code);
    return {
      id: genId("act"),
      actionCode: code,
      feedbackItemId: item.id,
      title: `${actionType.replace(/_/g, " ")} — ${item.title}`,
      description: "",
      actionType,
      priority: PRIORITY_BY_SEVERITY[item.severity],
      owner: "",
      targetRevisionId: ctx.currentRevisionId,
      status: "open",
      linkedChangeId: "",
      dueStage: DUE_BY_CATEGORY[item.category] ?? "before_pcb_layout",
      notes: "",
    };
  });
}

/** Regenerate proposed actions for a single feedback item (used from the UI). */
export function proposeActions(item: ExpertFeedbackItem, ctx: ExpertReviewContext, existingCodes: string[]): ExpertAction[] {
  return buildActions(item, ctx, existingCodes);
}

// ---------- import ----------

export interface ImportFeedbackInput {
  rawText: string;
  title?: string;
  reviewerName?: string;
  reviewerRole?: ReviewerRole;
  organization?: string;
  date?: string;
  summary?: string;
  reviewedArtifacts?: ReviewedArtifact[];
}

export interface ImportResult {
  session: ExpertReviewSession;
  items: ExpertFeedbackItem[];
  actions: ExpertAction[];
}

/** Parse + classify pasted feedback into a session with items and proposed actions. */
export function importFeedback(
  ctx: ExpertReviewContext,
  input: ImportFeedbackInput,
  existing: { sessions: ExpertReviewSession[]; items: ExpertFeedbackItem[]; actions: ExpertAction[] },
): ImportResult {
  const now = nowIso();
  const sessionId = genId("erv");
  const reviewCode = nextNumericCode("ERV", existing.sessions.map((s) => s.reviewCode));

  const blocks = parseFeedbackText(input.rawText);
  const items: ExpertFeedbackItem[] = [];
  const actions: ExpertAction[] = [];
  const feedbackCodes = existing.items.map((i) => i.feedbackCode);
  const actionCodes = existing.actions.map((a) => a.actionCode);

  for (const raw of blocks) {
    const cls = classifyFeedback(raw, ctx);
    const code = nextNumericCode("FB", feedbackCodes);
    feedbackCodes.push(code);
    const item: ExpertFeedbackItem = {
      id: genId("fb"),
      feedbackCode: code,
      sessionId,
      rawText: raw,
      title: cls.title,
      summary: cls.summary,
      category: cls.category,
      severity: cls.severity,
      feedbackType: cls.feedbackType,
      status: "new",
      relatedBlockIds: cls.relatedBlockIds,
      relatedComponentIds: cls.relatedComponentIds,
      relatedNetIds: cls.relatedNetIds,
      relatedRequirementIds: cls.relatedRequirementIds,
      relatedPcbConstraintIds: cls.relatedPcbConstraintIds,
      relatedFirmwareModuleIds: cls.relatedFirmwareModuleIds,
      relatedTelemetryFieldIds: cls.relatedTelemetryFieldIds,
      relatedTestCaseIds: cls.relatedTestCaseIds,
      relatedRiskIds: [],
      relatedFmeaItemIds: [],
      relatedRevisionIds: ctx.currentRevisionId ? [ctx.currentRevisionId] : [],
      proposedActionIds: [],
      founderDecision: "",
      resolutionNotes: "",
      verificationMethod: "",
      verificationStatus: "not_verified",
      createdAt: now,
      updatedAt: now,
    };
    const itemActions = buildActions(item, ctx, actionCodes);
    for (const a of itemActions) actionCodes.push(a.actionCode);
    item.proposedActionIds = itemActions.map((a) => a.id);
    items.push(item);
    actions.push(...itemActions);
  }

  const session: ExpertReviewSession = {
    id: sessionId,
    reviewCode,
    title: input.title?.trim() || `Expert review ${reviewCode}`,
    reviewerName: input.reviewerName?.trim() || "",
    reviewerRole: input.reviewerRole ?? "unknown",
    organization: input.organization?.trim() || "",
    date: input.date || now.slice(0, 10),
    revisionId: ctx.currentRevisionId,
    reviewedArtifacts: input.reviewedArtifacts ?? [],
    summary: input.summary?.trim() || "",
    feedbackItemIds: items.map((i) => i.id),
    status: "imported",
    notes: "",
  };

  return { session, items, actions };
}

// ---------- summaries ----------

export interface FeedbackSummary {
  total: number;
  critical: number;
  major: number;
  unresolvedCritical: number;
  unresolvedMajorOrCritical: number;
  bySeverity: Record<FeedbackSeverity, number>;
  byStatus: Record<FeedbackStatus, number>;
  openActions: number;
}

const RESOLVED_STATUSES: FeedbackStatus[] = ["accepted", "implemented", "verified", "rejected", "deferred"];

export function isUnresolved(item: ExpertFeedbackItem): boolean {
  return !RESOLVED_STATUSES.includes(item.status);
}

export function unresolvedCriticalFeedback(items: ExpertFeedbackItem[]): ExpertFeedbackItem[] {
  return items.filter((i) => i.severity === "critical" && isUnresolved(i));
}

export function unresolvedBlockingFeedback(items: ExpertFeedbackItem[]): ExpertFeedbackItem[] {
  return items.filter((i) => BLOCKING_SEVERITIES.includes(i.severity) && isUnresolved(i));
}

export function feedbackForRevision(items: ExpertFeedbackItem[], revisionId: string): ExpertFeedbackItem[] {
  return items.filter((i) => i.relatedRevisionIds.includes(revisionId));
}

export function summarizeFeedback(items: ExpertFeedbackItem[], actions: ExpertAction[]): FeedbackSummary {
  const bySeverity = { info: 0, suggestion: 0, warning: 0, major: 0, critical: 0 } as Record<FeedbackSeverity, number>;
  const byStatus = { new: 0, triaged: 0, accepted: 0, rejected: 0, deferred: 0, implemented: 0, verified: 0, needs_clarification: 0 } as Record<FeedbackStatus, number>;
  for (const i of items) {
    bySeverity[i.severity] += 1;
    byStatus[i.status] += 1;
  }
  return {
    total: items.length,
    critical: bySeverity.critical,
    major: bySeverity.major,
    unresolvedCritical: unresolvedCriticalFeedback(items).length,
    unresolvedMajorOrCritical: unresolvedBlockingFeedback(items).length,
    bySeverity,
    byStatus,
    openActions: actions.filter((a) => a.status === "open" || a.status === "in_progress").length,
  };
}

/** Group items into the kanban board columns. */
export function boardColumns(items: ExpertFeedbackItem[]): { status: FeedbackStatus; label: string; items: ExpertFeedbackItem[] }[] {
  return BOARD_COLUMNS.map((col) => ({ ...col, items: items.filter((i) => i.status === col.status) }));
}
