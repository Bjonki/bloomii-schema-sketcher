import { toCsv } from "@/lib/export/exportTypes";
import {
  ACTION_PRIORITY_LABEL,
  ACTION_STATUS_LABEL,
  ACTION_TYPE_LABEL,
  CATEGORY_LABEL,
  DUE_STAGE_LABEL,
  EXPERT_REVIEW_DISCLAIMER,
  FEEDBACK_STATUS_LABEL,
  FEEDBACK_TYPE_LABEL,
  REVIEWED_ARTIFACT_TYPE_LABEL,
  REVIEWER_ROLE_LABEL,
  SEVERITY_LABEL,
  type ExpertAction,
  type ExpertFeedbackItem,
  type ExpertReviewSession,
} from "./expertReviewTypes";
import { feedbackForRevision, unresolvedCriticalFeedback } from "./expertReviewEngine";

/**
 * Expert review exports (deterministic Markdown + CSV).
 *
 * 1. expert_review_summary.md
 * 2. expert_feedback_action_register.csv
 * 3. expert_review_response_<reviewCode>.md
 * 4. unresolved_critical_feedback.md
 * 5. revision_feedback_trace.md
 */

function itemsOf(session: ExpertReviewSession, items: ExpertFeedbackItem[]): ExpertFeedbackItem[] {
  return items.filter((i) => i.sessionId === session.id);
}

// ---------- 1. expert_review_summary.md ----------

export function exportExpertReviewSummary(sessions: ExpertReviewSession[], items: ExpertFeedbackItem[]): string {
  const L: string[] = [];
  L.push("# Bloomii Expert Review Summary");
  L.push("");
  L.push(`> ${EXPERT_REVIEW_DISCLAIMER}`);
  L.push("");
  L.push(`Sessions: ${sessions.length} · Feedback items: ${items.length} · Unresolved critical: ${unresolvedCriticalFeedback(items).length}`);
  L.push("");
  for (const s of sessions) {
    const its = itemsOf(s, items);
    L.push(`## ${s.reviewCode} — ${s.title}`);
    L.push(`- **Reviewer:** ${s.reviewerName || "—"} (${REVIEWER_ROLE_LABEL[s.reviewerRole]})${s.organization ? `, ${s.organization}` : ""}`);
    L.push(`- **Date:** ${s.date} · **Items:** ${its.length}`);
    if (s.summary) L.push(`- **Summary:** ${s.summary}`);
    if (s.reviewedArtifacts.length) L.push(`- **Reviewed:** ${s.reviewedArtifacts.map((a) => `${REVIEWED_ARTIFACT_TYPE_LABEL[a.type]} (${a.name})`).join(", ")}`);
    L.push("");
    L.push("| Code | Severity | Category | Type | Status | Summary |");
    L.push("| --- | --- | --- | --- | --- | --- |");
    for (const i of its) {
      L.push(`| ${i.feedbackCode} | ${SEVERITY_LABEL[i.severity]} | ${CATEGORY_LABEL[i.category]} | ${FEEDBACK_TYPE_LABEL[i.feedbackType]} | ${FEEDBACK_STATUS_LABEL[i.status]} | ${i.summary} |`);
    }
    L.push("");
  }
  return L.join("\n");
}

// ---------- 2. expert_feedback_action_register.csv ----------

export function exportActionRegisterCsv(actions: ExpertAction[], items: ExpertFeedbackItem[]): string {
  const codeOf = (id: string) => items.find((i) => i.id === id)?.feedbackCode ?? "";
  const headers = ["Action code", "Feedback", "Title", "Type", "Priority", "Due stage", "Owner", "Status", "Linked change", "Notes"];
  const rows = actions.map((a) => [
    a.actionCode,
    codeOf(a.feedbackItemId),
    a.title,
    ACTION_TYPE_LABEL[a.actionType],
    ACTION_PRIORITY_LABEL[a.priority],
    DUE_STAGE_LABEL[a.dueStage],
    a.owner || "—",
    ACTION_STATUS_LABEL[a.status],
    a.linkedChangeId || "—",
    a.notes || "—",
  ]);
  return toCsv(headers, rows);
}

// ---------- 3. expert_review_response_<reviewCode>.md ----------

export function generateReviewResponse(
  session: ExpertReviewSession,
  items: ExpertFeedbackItem[],
  actions: ExpertAction[],
  revisionCode: string,
): string {
  const its = itemsOf(session, items);
  const L: string[] = [];
  L.push(`# Bloomii Expert Review Response — ${revisionCode}`);
  L.push("");
  L.push(`> ${EXPERT_REVIEW_DISCLAIMER}`);
  L.push("");

  L.push("## Review session");
  L.push(`- **Code:** ${session.reviewCode} · **Title:** ${session.title}`);
  L.push(`- **Date:** ${session.date} · **Status:** ${session.status}`);
  L.push("");

  L.push("## Reviewer");
  L.push(`- ${session.reviewerName || "—"} — ${REVIEWER_ROLE_LABEL[session.reviewerRole]}${session.organization ? `, ${session.organization}` : ""}`);
  L.push("");

  L.push("## Reviewed artifacts");
  if (session.reviewedArtifacts.length === 0) L.push("_None recorded._");
  else for (const a of session.reviewedArtifacts) L.push(`- ${REVIEWED_ARTIFACT_TYPE_LABEL[a.type]} — ${a.name}${a.revision ? ` (${a.revision})` : ""}`);
  L.push("");

  L.push("## Summary");
  L.push(session.summary || "_No summary provided._");
  L.push("");

  const bucket = (title: string, filtered: ExpertFeedbackItem[], withRationale = false) => {
    L.push(`## ${title}`);
    if (filtered.length === 0) L.push("_None._");
    else for (const i of filtered) {
      L.push(`- **${i.feedbackCode}** ${i.title}${withRationale && i.founderDecision ? ` — ${i.founderDecision}` : ""}`);
    }
    L.push("");
  };

  bucket("Critical issues", its.filter((i) => i.severity === "critical"));
  bucket("Accepted changes", its.filter((i) => i.status === "accepted" || i.status === "implemented" || i.status === "verified"));
  bucket("Deferred items", its.filter((i) => i.status === "deferred"));
  bucket("Rejected items (with rationale)", its.filter((i) => i.status === "rejected"), true);
  bucket("Open questions", its.filter((i) => i.feedbackType === "question" || i.status === "needs_clarification"));

  L.push("## Changes planned for next revision");
  const planned = actions.filter((a) => its.some((i) => i.id === a.feedbackItemId) && (a.status === "open" || a.status === "in_progress"));
  if (planned.length === 0) L.push("_No planned changes recorded._");
  else for (const a of planned) L.push(`- ${a.actionCode} ${a.title} (${ACTION_TYPE_LABEL[a.actionType]}, ${DUE_STAGE_LABEL[a.dueStage]})`);
  L.push("");

  L.push("## Verification plan");
  const verifiable = its.filter((i) => i.verificationMethod.trim() || i.relatedTestCaseIds.length);
  if (verifiable.length === 0) L.push("_No verification methods recorded yet._");
  else for (const i of verifiable) L.push(`- **${i.feedbackCode}** — ${i.verificationMethod || `verify via ${i.relatedTestCaseIds.join(", ")}`}`);
  L.push("");

  return L.join("\n");
}

// ---------- 4. unresolved_critical_feedback.md ----------

export function exportUnresolvedCriticalFeedback(items: ExpertFeedbackItem[], sessions: ExpertReviewSession[]): string {
  const L: string[] = [];
  L.push("# Unresolved Critical Feedback");
  L.push("");
  L.push(`> ${EXPERT_REVIEW_DISCLAIMER}`);
  L.push("");
  const critical = unresolvedCriticalFeedback(items);
  if (critical.length === 0) {
    L.push("_No unresolved critical feedback. (This does not by itself certify the design — it means no critical expert comments remain open.)_");
    return L.join("\n");
  }
  L.push(`**${critical.length} unresolved critical item(s) — these should block PCB manufacture / pilot until addressed.**`);
  L.push("");
  for (const i of critical) {
    const session = sessions.find((s) => s.id === i.sessionId);
    L.push(`## ${i.feedbackCode} — ${i.title}`);
    L.push(`- **Category:** ${CATEGORY_LABEL[i.category]} · **Status:** ${FEEDBACK_STATUS_LABEL[i.status]}`);
    if (session) L.push(`- **From:** ${session.reviewCode} (${session.reviewerName || REVIEWER_ROLE_LABEL[session.reviewerRole]})`);
    L.push(`- ${i.summary}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 5. revision_feedback_trace.md ----------

export function exportRevisionFeedbackTrace(items: ExpertFeedbackItem[], revisions: { id: string; revisionCode: string; name: string }[]): string {
  const L: string[] = [];
  L.push("# Revision Feedback Trace");
  L.push("");
  L.push(`> ${EXPERT_REVIEW_DISCLAIMER}`);
  L.push("");
  for (const rev of revisions) {
    const linked = feedbackForRevision(items, rev.id);
    if (linked.length === 0) continue;
    L.push(`## ${rev.revisionCode} — ${rev.name}`);
    for (const i of linked) {
      L.push(`- **${i.feedbackCode}** [${SEVERITY_LABEL[i.severity]}] ${i.title} — ${FEEDBACK_STATUS_LABEL[i.status]}`);
    }
    L.push("");
  }
  if (L.length <= 4) L.push("_No feedback linked to any revision yet._");
  return L.join("\n");
}
