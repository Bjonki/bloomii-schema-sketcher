/**
 * Agent Home pulse model.
 *
 * Pure, testable derivation of the project "pulse" shown on Agent Home from the
 * existing Execution Cockpit readiness aggregate. Also defines the quick-prompt
 * catalog and the live-agent availability state machine.
 */

import type { AgentType, GroundingScope } from "@/lib/agents";
import type { EngineeringCockpit, BlockerSeverity, EngineeringReadinessStatus } from "@/lib/cockpit/cockpitTypes";
import { STATUS_LABEL } from "@/lib/cockpit";
import type { Tone } from "@/components/ui";

export interface PulseBlocker {
  id: string;
  title: string;
  message: string;
  severity: BlockerSeverity;
  section: string;
  recommendation: string;
}

export interface PulseAction {
  id: string;
  title: string;
  whyItMatters: string;
  section: string;
  priority: "high" | "medium" | "low";
}

export interface ProjectPulse {
  projectName: string;
  revisionLabel: string;
  revisionCode: string;
  stageLabel: string;
  readinessScore: number;
  readinessStatus: EngineeringReadinessStatus;
  readinessLabel: string;
  blockerCount: number;
  topBlockers: PulseBlocker[];
  suggestedActions: PulseAction[];
}

const SEVERITY_RANK: Record<BlockerSeverity, number> = { critical: 0, high: 1, medium: 2 };
const PRIORITY_RANK: Record<PulseAction["priority"], number> = { high: 0, medium: 1, low: 2 };

export const BLOCKER_SEVERITY_TONE: Record<BlockerSeverity, Tone> = {
  critical: "red",
  high: "orange",
  medium: "amber",
};

export const ACTION_PRIORITY_TONE: Record<PulseAction["priority"], Tone> = {
  high: "orange",
  medium: "amber",
  low: "slate",
};

export const READINESS_TONE: Record<EngineeringReadinessStatus, Tone> = {
  not_started: "slate",
  weak: "orange",
  developing: "amber",
  review_ready: "green",
  blocked: "red",
  not_applicable: "slate",
};

export function buildProjectPulse(args: {
  projectName: string;
  revision: string;
  stageLabel: string;
  cockpit: EngineeringCockpit;
  maxBlockers?: number;
  maxActions?: number;
}): ProjectPulse {
  const { cockpit } = args;
  const hero = cockpit.overallExpertReview;
  const maxBlockers = args.maxBlockers ?? 5;
  const maxActions = args.maxActions ?? 4;

  const topBlockers: PulseBlocker[] = [...cockpit.blockers]
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
    .slice(0, maxBlockers)
    .map((b) => ({
      id: b.id,
      title: b.title,
      message: b.message,
      severity: b.severity,
      section: b.section,
      recommendation: b.recommendation,
    }));

  const suggestedActions: PulseAction[] = [...cockpit.nextActions]
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, maxActions)
    .map((a) => ({
      id: a.id,
      title: a.title,
      whyItMatters: a.whyItMatters,
      section: a.section,
      priority: a.priority,
    }));

  return {
    projectName: args.projectName,
    revisionLabel: `Rev ${args.revision}`,
    revisionCode: cockpit.revision.revisionCode,
    stageLabel: args.stageLabel,
    readinessScore: hero.score,
    readinessStatus: hero.status,
    readinessLabel: STATUS_LABEL[hero.status],
    blockerCount: cockpit.blockers.length,
    topBlockers,
    suggestedActions,
  };
}

// ---------------------------------------------------------------------------
// Live-agent availability
// ---------------------------------------------------------------------------

export type AgentAvailability = "ready" | "needs_sync" | "cloud_off";

export function deriveAgentAvailability(
  cloudEnabled: boolean,
  backendUrl: string,
  cloudProjectId: string | null,
): AgentAvailability {
  if (!cloudEnabled || backendUrl.trim().length === 0) return "cloud_off";
  if (!cloudProjectId) return "needs_sync";
  return "ready";
}

// ---------------------------------------------------------------------------
// Quick prompts — one-tap intents that run the live Hardware AI Agent
// ---------------------------------------------------------------------------

export interface QuickPrompt {
  id: string;
  label: string;
  prompt: string;
  agentType: AgentType;
  scope: GroundingScope;
}

export const QUICK_PROMPTS: QuickPrompt[] = [
  {
    id: "next",
    label: "What should I do next?",
    prompt: "What should I do next on this hardware design? Give the single safest next step and why.",
    agentType: "engineering_copilot_cloud",
    scope: "current_revision",
  },
  {
    id: "expert_ready",
    label: "Are we ready for expert review?",
    prompt: "Are we ready for expert review? List the gate criteria, what passes, and what still blocks us.",
    agentType: "hardware_design_reviewer",
    scope: "current_revision",
  },
  {
    id: "blockers",
    label: "Explain the top blockers",
    prompt: "Explain the current top blockers, why each matters, and the safe fix for each.",
    agentType: "engineering_copilot_cloud",
    scope: "current_revision",
  },
  {
    id: "pcb_pack",
    label: "Generate PCB designer pack",
    prompt: "Assess readiness for a PCB designer handoff pack: list what it should contain and any gaps to fix first.",
    agentType: "pcb_constraint_reviewer",
    scope: "current_revision",
  },
  {
    id: "risk",
    label: "What is risky about this design?",
    prompt: "What is risky about this design? Highlight the highest-impact hardware risks with supporting evidence.",
    agentType: "fmea_risk_analyst",
    scope: "current_revision",
  },
];
