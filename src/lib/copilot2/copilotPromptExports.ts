import { exportExpertPrompt, exportPcbPrompt } from "@/lib/export";
import { criticalRuleFails, topFmeaRisks, traceSummary } from "./copilotGrounding";
import { renderAnswer } from "./copilotAnswerTemplates";
import type { CopilotAnswer, CopilotContext } from "./copilotTypes";
import { COPILOT_DISCLAIMER, INTENT_LABEL } from "./copilotTypes";

export function generateExpertReviewPrompt(ctx: CopilotContext): string {
  const base = exportExpertPrompt(ctx.input.project);
  const L: string[] = [base, "", "## Grounded engineering context (Copilot)", ""];
  L.push(`Current revision: ${ctx.currentRevision?.revisionCode ?? "none"} (${ctx.currentRevision?.status ?? "n/a"}).`);
  L.push(`Expert-review readiness: ${ctx.cockpit.overallExpertReview.status} (${ctx.cockpit.overallExpertReview.score}%).`);
  L.push("");
  L.push("### Unresolved top risks (FMEA)");
  for (const f of topFmeaRisks(ctx, 5)) L.push(`- ${f.fmeaCode}: ${f.failureMode} (RPN ${f.rpn}, ${f.criticality}, ${f.mitigationStatus})`);
  L.push("");
  L.push("### Critical/error design-rule failures");
  const fails = criticalRuleFails(ctx);
  if (fails.length === 0) L.push("- None.");
  for (const r of fails) L.push(`- ${r.ruleCode}: ${r.message}`);
  L.push("");
  const s = traceSummary(ctx);
  L.push(`### Traceability: ${s.mustCovered}/${s.mustTotal} must requirements covered, ${s.withoutTests} without tests.`);
  L.push("");
  L.push("### Specific review questions");
  for (const q of ctx.input.project.reviewQuestions) L.push(`- ${q.question}`);
  L.push("");
  L.push(`_${COPILOT_DISCLAIMER}_`);
  return L.join("\n");
}

export function generatePcbDesignerPrompt(ctx: CopilotContext): string {
  const base = exportPcbPrompt(ctx.input.project);
  const L: string[] = [base, "", "## Grounded PCB context (Copilot)", ""];
  L.push(`Current revision: ${ctx.currentRevision?.revisionCode ?? "none"}. PCB-prep readiness: ${ctx.cockpit.overallPcbPrep.status} (${ctx.cockpit.overallPcbPrep.score}%).`);
  L.push("");
  L.push("### PCB constraints captured");
  for (const c of ctx.input.pcbConstraints.slice(0, 20)) L.push(`- ${c.title} [${c.severity}] (${c.category})`);
  L.push("");
  L.push("### Pin map");
  for (const p of ctx.input.project.pinMap.slice(0, 30)) L.push(`- ${p.mcuPin}: ${p.function}${p.connectedToBlockId ? ` → ${p.connectedToBlockId}` : ""}`);
  L.push("");
  L.push("### Current blockers / TODOs (design rules)");
  const fails = criticalRuleFails(ctx).filter((r) => /PCB|ESP|PWR|SOIL|ANALOG|ADC|DBG/.test(r.ruleCode));
  if (fails.length === 0) L.push("- None flagged.");
  for (const r of fails) L.push(`- ${r.ruleCode}: ${r.message}`);
  L.push("");
  L.push("### Scope exclusions (do NOT add)");
  for (const x of ctx.input.project.hardExclusions) L.push(`- ${x}`);
  L.push("");
  L.push("### Deliverables requested");
  L.push("- Reviewed schematic, placement + routing, Gerbers, assembly notes, and a bring-up-friendly test-point plan.");
  L.push("");
  L.push(`_${COPILOT_DISCLAIMER} Not a manufacturing release._`);
  return L.join("\n");
}

export function exportCopilotAnswerMarkdown(answer: CopilotAnswer, questionText: string): string {
  const L: string[] = [];
  L.push(`# Bloomii Copilot Answer`);
  L.push("");
  L.push(`> ${COPILOT_DISCLAIMER}`);
  L.push("");
  L.push(`**Question:** ${questionText}  `);
  L.push(`**Intent:** ${INTENT_LABEL[answer.intent]} · **Confidence:** ${answer.confidence}`);
  L.push("");
  L.push(answer.answer);
  L.push("");
  if (answer.warnings.length) { L.push("## Warnings", ""); answer.warnings.forEach((w) => L.push(`- ${w}`)); L.push(""); }
  if (answer.nextActions.length) { L.push("## Next actions", ""); answer.nextActions.forEach((a) => L.push(`- ${a}`)); L.push(""); }
  if (answer.grounding.length) {
    L.push("## Based on", "");
    for (const gr of answer.grounding) L.push(`- [${gr.sourceType}] ${gr.label}: ${gr.summary}`);
  }
  return L.join("\n");
}

export function exportNextHardwareActionsMarkdown(ctx: CopilotContext): string {
  const L: string[] = ["# Bloomii — Next Hardware Actions", "", `> ${COPILOT_DISCLAIMER}`, ""];
  for (const a of ctx.cockpit.nextActions) L.push(`- [ ] (${a.priority} · ${a.estimatedStage.replace(/_/g, " ")}) **${a.title}** — ${a.whyItMatters} → ${a.suggestedOutput}`);
  return L.join("\n");
}

export function exportReadinessAnswerMarkdown(ctx: CopilotContext, kind: "pcb" | "expert"): string {
  const intent = kind === "pcb" ? "pcb_readiness" : "expert_review_readiness";
  const draft = renderAnswer(intent, { id: "q", text: "", selectedNodeIds: [], currentPageContext: "", intent, createdAt: "" }, ctx);
  const L: string[] = [`# Bloomii — ${kind === "pcb" ? "PCB-prep" : "Expert-review"} Readiness`, "", `> ${COPILOT_DISCLAIMER}`, "", draft.answer];
  return L.join("\n");
}
