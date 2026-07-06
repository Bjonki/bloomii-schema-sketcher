/**
 * Platform integration layer — full cloud execution pack.
 *
 * Assembles ONE portable bundle that combines the local (deterministic)
 * execution pack with everything the cloud layer adds: knowledge/artifact
 * manifests, agent + datasheet + feedback + test-intelligence reports,
 * AI-enhanced FMEA suggestions, an MCP audit summary, and a cloud
 * readiness + cost/security summary.
 *
 * Pure function: the caller passes whatever data it has (much may be empty
 * when offline) and always gets a coherent document + manifest back.
 *
 * IMPORTANT: This is an engineering-review bundle. It is NOT a
 * manufacturing-ready release and makes NO certification claims. Every AI
 * contribution is a PROPOSAL that a qualified engineer must review.
 */

import type { CloudStatus } from "@/lib/cloud";
import type { McpAuditEvent, McpInvocation } from "@/lib/mcp";
import {
  PLATFORM_MODE_LABELS,
  READINESS_STATE_LABELS,
  SUGGESTION_SOURCE_LABELS,
  SUGGESTION_TARGET_LABELS,
  summarizeMcpAudit,
  type AiSuggestion,
  type PlatformReadiness,
  type UnifiedArtifact,
  type UnifiedJob,
} from "./platformTypes";

export interface FullCloudExecutionPackInput {
  projectName: string;
  revision: string;
  generatedAt: string;
  localExecutionPack: string;
  readiness: PlatformReadiness;
  cloudStatus: CloudStatus | null;
  artifacts: UnifiedArtifact[];
  jobs: UnifiedJob[];
  invocations: McpInvocation[];
  auditEvents: McpAuditEvent[];
  aiSuggestions: AiSuggestion[];
}

export interface FullCloudExecutionPackManifest {
  kind: "bloomii_full_cloud_execution_pack";
  schemaVersion: 1;
  generatedAt: string;
  project: string;
  revision: string;
  mode: string;
  cloudEnabled: boolean;
  backendReachable: boolean;
  readinessScore: number;
  sections: { id: string; title: string; available: boolean; itemCount: number }[];
  disclaimers: string[];
}

export interface FullCloudExecutionPack {
  manifest: FullCloudExecutionPackManifest;
  document: string;
}

const DISCLAIMERS = [
  "Architecture + engineering-review bundle — NOT a manufacturing-ready release.",
  "Every electronics design must be reviewed by a qualified engineer before manufacture.",
  "AI contributions are proposals only; deterministic rules remain the source of hard blockers.",
  "No certification or compliance claims are made by this document.",
];

function h(title: string): string {
  return `\n\n## ${title}\n`;
}

export function buildFullCloudExecutionPack(input: FullCloudExecutionPackInput): FullCloudExecutionPack {
  const { readiness, artifacts, aiSuggestions, invocations, auditEvents } = input;

  const cloudArtifacts = artifacts.filter((a) => a.origin === "cloud");
  const indexed = artifacts.filter((a) => a.status === "indexed" || a.status === "used_by_agent");
  const agentJobs = input.jobs.filter((j) => j.kind === "agent_run" || j.kind === "mcp_invocation");
  const bySource = (s: AiSuggestion["source"]) => aiSuggestions.filter((x) => x.source === s);
  const datasheetSug = bySource("datasheet_extraction");
  const feedbackSug = bySource("expert_feedback_classifier");
  const fmeaSug = bySource("fmea_enricher");
  const testSug = bySource("test_gap_analyzer");
  const audit = summarizeMcpAudit(auditEvents);

  const lines: string[] = [];
  lines.push(`# Bloomii Full Cloud Execution Pack`);
  lines.push(`\n**Project:** ${input.projectName}  `);
  lines.push(`**Revision:** ${input.revision}  `);
  lines.push(`**Generated:** ${input.generatedAt}  `);
  lines.push(`**Platform mode:** ${PLATFORM_MODE_LABELS[readiness.mode]} (${readiness.score}% capability)`);
  lines.push(`\n> ${DISCLAIMERS.join("\n> ")}`);

  // 1. Cloud readiness summary
  lines.push(h("1. Cloud readiness summary"));
  lines.push(`Environment: ${readiness.environment} · auth: ${readiness.authMode}${readiness.signedInUser ? ` · ${readiness.signedInUser}` : ""}`);
  lines.push("");
  lines.push("| Capability | Mode | State | Detail |");
  lines.push("| --- | --- | --- | --- |");
  for (const c of readiness.categories) {
    lines.push(`| ${c.label} | ${c.mode} | ${READINESS_STATE_LABELS[c.state]} | ${c.detail} |`);
  }

  // 2. Cost / security summary
  lines.push(h("2. Cost + security summary"));
  const cg = readiness.costGuardrail;
  lines.push(`- Cost guardrail: ${cg ? (cg.enabled ? `enabled${cg.dailyUsdLimit != null ? ` ($${cg.dailyUsdLimit}/day)` : ""}${cg.warningOnly ? ", warn-only" : ", enforced"}` : "not set") : "unknown (offline)"}`);
  lines.push(`- Auth mode: ${readiness.authMode}${readiness.authMode === "anonymous" ? " ⚠️ no user authentication" : ""}`);
  const security = readiness.categories.find((c) => c.id === "security");
  lines.push(`- Secret management: ${security ? `${READINESS_STATE_LABELS[security.state]} — ${security.detail}` : "unknown"}`);
  const obs = readiness.categories.find((c) => c.id === "observability");
  lines.push(`- Observability: ${obs ? `${READINESS_STATE_LABELS[obs.state]} — ${obs.detail}` : "unknown"}`);

  // 3. Local execution pack (embedded)
  lines.push(h("3. Local execution pack (deterministic)"));
  lines.push(input.localExecutionPack.trim() || "_No local execution pack content provided._");

  // 4. Cloud knowledge manifest
  lines.push(h("4. Cloud knowledge manifest"));
  if (cloudArtifacts.length === 0) {
    lines.push("_No cloud artifacts. Running local-first; nothing has been uploaded/indexed._");
  } else {
    lines.push("| Artifact | Kind | Status | Detail |");
    lines.push("| --- | --- | --- | --- |");
    for (const a of cloudArtifacts) lines.push(`| ${a.name} | ${a.kind} | ${a.status} | ${a.detail} |`);
  }

  // 5. Indexed artifact manifest
  lines.push(h("5. Indexed artifact manifest"));
  lines.push(indexed.length ? indexed.map((a) => `- ${a.name} — ${a.status}`).join("\n") : "_No indexed artifacts._");

  // 6. Agent review reports
  lines.push(h("6. Agent review reports"));
  if (agentJobs.length === 0) {
    lines.push("_No agent runs recorded._");
  } else {
    for (const j of agentJobs) {
      lines.push(`### ${j.title} — ${j.status}`);
      lines.push(j.detail);
      if (j.logs.length) lines.push(j.logs.map((l) => `- ${l}`).join("\n"));
    }
  }

  // 7. Datasheet extraction reports
  lines.push(h("7. Datasheet extraction reports"));
  lines.push(sectionFromSuggestions(datasheetSug, "No datasheet extractions."));

  // 8. Expert feedback intelligence reports
  lines.push(h("8. Expert-feedback intelligence reports"));
  lines.push(sectionFromSuggestions(feedbackSug, "No classified expert-feedback documents."));

  // 9. AI-enhanced FMEA suggestions
  lines.push(h("9. AI-enhanced FMEA suggestions"));
  lines.push(sectionFromSuggestions(fmeaSug, "No AI FMEA enrichments."));

  // 10. Test intelligence reports
  lines.push(h("10. Test intelligence reports"));
  lines.push(sectionFromSuggestions(testSug, "No test-intelligence analyses."));

  // 11. MCP audit summary
  lines.push(h("11. MCP gateway audit summary"));
  lines.push(`- Total gated invocations: ${audit.total}`);
  lines.push(`- High/critical-risk invocations: ${audit.highRisk}`);
  if (Object.keys(audit.byStatus).length) {
    lines.push("- By status:");
    for (const [k, v] of Object.entries(audit.byStatus)) lines.push(`  - ${k}: ${v}`);
  }
  if (invocations.length) {
    const pending = invocations.filter((i) => i.approvalStatus === "pending").length;
    lines.push(`- Pending approvals: ${pending}`);
  }

  lines.push("\n\n---\n");
  lines.push("_All hardware outputs require expert review. AI proposes; humans approve. Hardware-only scope._");

  const sections = [
    { id: "readiness", title: "Cloud readiness summary", available: true, itemCount: readiness.categories.length },
    { id: "cost_security", title: "Cost + security summary", available: true, itemCount: 4 },
    { id: "local_pack", title: "Local execution pack", available: input.localExecutionPack.trim().length > 0, itemCount: 1 },
    { id: "knowledge_manifest", title: "Cloud knowledge manifest", available: cloudArtifacts.length > 0, itemCount: cloudArtifacts.length },
    { id: "indexed_manifest", title: "Indexed artifact manifest", available: indexed.length > 0, itemCount: indexed.length },
    { id: "agent_reports", title: "Agent review reports", available: agentJobs.length > 0, itemCount: agentJobs.length },
    { id: "datasheet_reports", title: "Datasheet extraction reports", available: datasheetSug.length > 0, itemCount: datasheetSug.length },
    { id: "feedback_reports", title: "Expert-feedback intelligence reports", available: feedbackSug.length > 0, itemCount: feedbackSug.length },
    { id: "fmea_suggestions", title: "AI-enhanced FMEA suggestions", available: fmeaSug.length > 0, itemCount: fmeaSug.length },
    { id: "test_reports", title: "Test intelligence reports", available: testSug.length > 0, itemCount: testSug.length },
    { id: "mcp_audit", title: "MCP gateway audit summary", available: auditEvents.length > 0, itemCount: audit.total },
  ];

  const manifest: FullCloudExecutionPackManifest = {
    kind: "bloomii_full_cloud_execution_pack",
    schemaVersion: 1,
    generatedAt: input.generatedAt,
    project: input.projectName,
    revision: input.revision,
    mode: readiness.mode,
    cloudEnabled: readiness.cloudEnabled,
    backendReachable: readiness.backendReachable,
    readinessScore: readiness.score,
    sections,
    disclaimers: DISCLAIMERS,
  };

  return { manifest, document: lines.join("\n") };
}

function sectionFromSuggestions(suggestions: AiSuggestion[], emptyMsg: string): string {
  if (suggestions.length === 0) return `_${emptyMsg}_`;
  return suggestions
    .map(
      (s) =>
        `- **${s.title}** _(→ ${SUGGESTION_TARGET_LABELS[s.suggestedTarget]}, via ${SUGGESTION_SOURCE_LABELS[s.source]}${
          s.confidence != null ? `, ${Math.round(s.confidence * 100)}% conf.` : ""
        })_\n  ${s.body}`,
    )
    .join("\n");
}
