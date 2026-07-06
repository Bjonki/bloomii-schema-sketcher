import { toCsv } from "@/lib/export/exportTypes";
import {
  ARTIFACT_TYPE_LABEL,
  CHANGE_REASON_LABEL,
  CHANGE_STATUS_LABEL,
  CHANGE_TYPE_LABEL,
  REVISION_DISCLAIMER,
  REVISION_STATUS_LABEL,
  REVISION_TYPE_LABEL,
  VERIFICATION_STATUS_LABEL,
  type HardwareChange,
  type HardwareRevision,
  type ReadinessGateResult,
  type RevisionDiff,
} from "./revisionTypes";

/**
 * Revision + change-control exports (deterministic Markdown + CSV).
 *
 * 1. hardware_revision_history.md
 * 2. hardware_change_log.csv
 * 3. revision_release_notes_<revision>.md
 * 4. revision_diff_<A>_to_<B>.md
 * 5. expert_feedback_response_log.md
 * 6. manufacturing_revision_notes.md
 */

function changesOf(changes: HardwareChange[], revisionId: string): HardwareChange[] {
  return changes.filter((c) => c.revisionId === revisionId);
}

// ---------- release notes generator ----------

export function generateReleaseNotes(revision: HardwareRevision, changes: HardwareChange[], gates: ReadinessGateResult[]): string {
  const revChanges = changesOf(changes, revision.id);
  const L: string[] = [];
  L.push(`# Release notes — ${revision.revisionCode} ${revision.name}`);
  L.push("");
  L.push(`> ${REVISION_DISCLAIMER}`);
  L.push("");

  L.push("## Summary");
  L.push(`- **Type:** ${REVISION_TYPE_LABEL[revision.revisionType]}`);
  L.push(`- **Status:** ${REVISION_STATUS_LABEL[revision.status]}`);
  if (revision.description) L.push(`- ${revision.description}`);
  L.push("");

  const major = revChanges.filter((c) => c.critical || ["added", "removed", "component_changed", "pin_changed", "excluded"].includes(c.changeType));
  L.push("## Major changes");
  if (major.length === 0) L.push("_No major changes recorded._");
  else for (const c of major) L.push(`- **${c.changeCode}** ${c.title} (${CHANGE_TYPE_LABEL[c.changeType]})`);
  L.push("");

  const reductions = revChanges.filter((c) => c.riskReduced.trim());
  L.push("## Risk reductions");
  if (reductions.length === 0) L.push("_None recorded._");
  else for (const c of reductions) L.push(`- ${c.riskReduced} (${c.changeCode})`);
  L.push("");

  const newRisks = revChanges.filter((c) => c.riskIntroduced.trim());
  L.push("## New risks");
  if (newRisks.length === 0) L.push("_None recorded._");
  else for (const c of newRisks) L.push(`- ${c.riskIntroduced} (${c.changeCode})`);
  L.push("");

  const reqs = [...new Set(revChanges.flatMap((c) => c.requirementsAffected))];
  L.push("## Requirements affected");
  L.push(reqs.length ? reqs.map((r) => `- ${r}`).join("\n") : "_None recorded._");
  L.push("");

  const tests = [...new Set(revChanges.flatMap((c) => c.testsAffected))];
  L.push("## Tests required");
  L.push(tests.length ? tests.map((t) => `- ${t}`).join("\n") : "_None recorded._");
  L.push("");

  const feedback = revChanges.filter((c) => c.reason === "expert_feedback");
  L.push("## Expert feedback addressed");
  if (feedback.length === 0) L.push("_No expert-feedback changes recorded._");
  else for (const c of feedback) L.push(`- ${c.title} — ${CHANGE_STATUS_LABEL[c.status]} (${c.changeCode})`);
  L.push("");

  L.push("## Known issues");
  L.push(revision.knownIssues.length ? revision.knownIssues.map((k) => `- ${k}`).join("\n") : "_None documented._");
  L.push("");

  L.push("## Readiness status");
  for (const g of gates) L.push(`- ${g.label}: ${g.canApprove ? "✅ ready" : "⛔ not ready"}`);
  L.push("");

  L.push("## Next actions");
  const failing = gates.flatMap((g) => g.items.filter((i) => !i.passed).map((i) => `- [${g.label}] ${i.label} — ${i.detail}`));
  L.push(failing.length ? failing.join("\n") : "_All readiness gates satisfied for this revision's stage._");
  L.push("");

  return L.join("\n");
}

// ---------- 1. hardware_revision_history.md ----------

export function exportRevisionHistoryMarkdown(revisions: HardwareRevision[], changes: HardwareChange[]): string {
  const L: string[] = [];
  L.push("# Bloomii Hardware Revision History");
  L.push("");
  L.push(`> ${REVISION_DISCLAIMER}`);
  L.push("");
  L.push("| Revision | Name | Type | Status | Changes | Parent |");
  L.push("| --- | --- | --- | --- | --- | --- |");
  for (const r of revisions) {
    const parent = revisions.find((x) => x.id === r.parentRevisionId)?.revisionCode ?? "—";
    L.push(`| ${r.revisionCode} | ${r.name} | ${REVISION_TYPE_LABEL[r.revisionType]} | ${REVISION_STATUS_LABEL[r.status]} | ${changesOf(changes, r.id).length} | ${parent} |`);
  }
  L.push("");
  for (const r of revisions) {
    L.push(`## ${r.revisionCode} — ${r.name}`);
    L.push(`- **Type:** ${REVISION_TYPE_LABEL[r.revisionType]} · **Status:** ${REVISION_STATUS_LABEL[r.status]}`);
    if (r.description) L.push(`- ${r.description}`);
    if (r.knownIssues.length) {
      L.push("- **Known issues:**");
      for (const k of r.knownIssues) L.push(`  - ${k}`);
    }
    if (r.approvalNotes) L.push(`- **Approval notes:** ${r.approvalNotes}`);
    if (r.manufacturingNotes) L.push(`- **Manufacturing notes:** ${r.manufacturingNotes}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------- 2. hardware_change_log.csv ----------

export function exportChangeLogCsv(changes: HardwareChange[]): string {
  const headers = ["Change code", "Title", "Type", "Reason", "Affected artifacts", "Risk reduced", "Risk introduced", "Verification", "Status"];
  const rows = changes.map((c) => [
    c.changeCode,
    c.title,
    CHANGE_TYPE_LABEL[c.changeType],
    CHANGE_REASON_LABEL[c.reason],
    c.affectedArtifactTypes.map((a) => ARTIFACT_TYPE_LABEL[a]).join("; ") || "—",
    c.riskReduced || "—",
    c.riskIntroduced || "—",
    VERIFICATION_STATUS_LABEL[c.verificationStatus],
    CHANGE_STATUS_LABEL[c.status],
  ]);
  return toCsv(headers, rows);
}

// ---------- 3. revision_release_notes_<revision>.md ----------

export function exportReleaseNotesMarkdown(revision: HardwareRevision, changes: HardwareChange[], gates: ReadinessGateResult[]): string {
  return generateReleaseNotes(revision, changes, gates);
}

// ---------- 4. revision_diff_<A>_to_<B>.md ----------

export function exportRevisionDiffMarkdown(diff: RevisionDiff): string {
  const L: string[] = [];
  L.push(`# Revision diff — ${diff.fromCode} → ${diff.toCode}`);
  L.push("");
  L.push(`> ${REVISION_DISCLAIMER}`);
  L.push("");
  L.push("## Impact summary");
  L.push(`- Affects tests: ${diff.affectsTests ? "yes" : "no"}`);
  L.push(`- Affects firmware: ${diff.affectsFirmware ? "yes" : "no"}`);
  L.push(`- Affects manufacturing: ${diff.affectsManufacturing ? "yes" : "no"}`);
  L.push(`- Affects pilot readiness: ${diff.affectsPilotReadiness ? "yes" : "no"}`);
  L.push("");

  if (diff.criticalChanges.length) {
    L.push("## Critical changes");
    for (const w of diff.criticalChanges) L.push(`- **${w.title}** — ${w.description}`);
    L.push("");
  }

  const section = (title: string, entries: RevisionDiff["added"]) => {
    L.push(`## ${title} (${entries.length})`);
    if (entries.length === 0) L.push("_None._");
    else for (const e of entries) L.push(`- [${ARTIFACT_TYPE_LABEL[e.artifactType]}] ${e.label}${e.kind === "modified" ? ` — ${e.before} → ${e.after}` : ""}`);
    L.push("");
  };
  section("Added", diff.added);
  section("Removed", diff.removed);
  section("Modified", diff.modified);
  section("Deferred", diff.deferred);
  section("Excluded", diff.excluded);

  L.push("## Impact warnings");
  if (diff.impactWarnings.length === 0) L.push("_None._");
  else for (const w of diff.impactWarnings) L.push(`- **${w.severity.toUpperCase()}** ${w.title} — ${w.description} _(affects: ${w.affects.join(", ")})_`);
  L.push("");
  return L.join("\n");
}

// ---------- 5. expert_feedback_response_log.md ----------

export function exportExpertFeedbackResponseLog(revisions: HardwareRevision[], changes: HardwareChange[]): string {
  const L: string[] = [];
  L.push("# Expert Feedback Response Log");
  L.push("");
  L.push(`> ${REVISION_DISCLAIMER}`);
  L.push("");
  const feedbackChanges = changes.filter((c) => c.reason === "expert_feedback" || c.changeType === "expert_feedback_response");
  if (feedbackChanges.length === 0) {
    L.push("_No expert-feedback-driven changes recorded yet._");
    return L.join("\n");
  }
  for (const r of revisions) {
    const revFeedback = feedbackChanges.filter((c) => c.revisionId === r.id);
    if (revFeedback.length === 0) continue;
    L.push(`## ${r.revisionCode} — ${r.name}`);
    for (const c of revFeedback) {
      L.push(`- **${c.changeCode}** ${c.title} — ${CHANGE_STATUS_LABEL[c.status]}`);
      if (c.description) L.push(`  - Response: ${c.description}`);
      if (c.verificationMethod) L.push(`  - Verification: ${c.verificationMethod} (${VERIFICATION_STATUS_LABEL[c.verificationStatus]})`);
    }
    L.push("");
  }
  return L.join("\n");
}

// ---------- 6. manufacturing_revision_notes.md ----------

export function exportManufacturingRevisionNotes(revisions: HardwareRevision[], changes: HardwareChange[]): string {
  const L: string[] = [];
  L.push("# Manufacturing Revision Notes");
  L.push("");
  L.push(`> ${REVISION_DISCLAIMER}`);
  L.push("");
  const mfgTypes = new Set(["footprint", "bom", "pcb_constraint", "pilot_pack"]);
  for (const r of revisions) {
    const mfgChanges = changesOf(changes, r.id).filter((c) => c.affectedArtifactTypes.some((a) => mfgTypes.has(a)) || c.changeType === "footprint_changed" || c.changeType === "component_changed");
    if (!r.manufacturingNotes && mfgChanges.length === 0) continue;
    L.push(`## ${r.revisionCode} — ${r.name}`);
    if (r.manufacturingNotes) L.push(r.manufacturingNotes);
    if (mfgChanges.length) {
      L.push("**Manufacturing-affecting changes:**");
      for (const c of mfgChanges) L.push(`- ${c.changeCode} ${c.title} (${CHANGE_TYPE_LABEL[c.changeType]})`);
    }
    L.push("");
  }
  if (L.length <= 4) L.push("_No manufacturing-affecting revisions recorded yet._");
  return L.join("\n");
}
