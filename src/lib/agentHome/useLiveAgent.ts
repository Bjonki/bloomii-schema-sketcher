/**
 * useLiveAgent — Agent Home hook that runs the live Hardware AI Agent.
 *
 * Reuses the existing AgentClient + CloudClient. Like the Hardware AI Agents
 * page, it ensures the project is synced to the cloud (idempotent) and uses the
 * returned CLOUD project id (cp_…) for the agent call — the backend keys projects
 * and per-project search indexes to the cloud id, not the local id.
 *
 * Invariant preserved: the agent only PROPOSES. Nothing here commits or mutates
 * project state; approvals/commits are a later epic (R5).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { AgentClient, type AgentRun, type AgentType, type AskResponse, type GroundingScope } from "@/lib/agents";
import { buildAgentProjectContext } from "@/lib/agents/projectContext";
import { CloudClient } from "@/lib/cloud";

export interface LiveAgentRunResult {
  ok: boolean;
  run?: AgentRun;
  error?: string;
}

export interface LiveAgentAskResult {
  ok: boolean;
  response?: AskResponse;
  error?: string;
}

export interface UseLiveAgent {
  /** Cloud is enabled AND a backend URL is configured. */
  enabled: boolean;
  /** Raw cloud-enabled flag (independent of backend URL). */
  cloudEnabled: boolean;
  /** Cached cloud project id (cp_…) once synced this session. */
  cloudProjectId: string | null;
  loading: boolean;
  /** Last few runs performed on Agent Home this session (newest first). */
  history: AgentRun[];
  /** Idempotently sync the project to the cloud; returns the cloud id or null. */
  ensureSynced: () => Promise<string | null>;
  /** Run the live agent with a free-text intent. */
  run: (input: string, agentType: AgentType, scope?: GroundingScope) => Promise<LiveAgentRunResult>;
  /** Ask the primary conversational assistant (intent-routed). */
  ask: (message: string) => Promise<LiveAgentAskResult>;
}

export function useLiveAgent(): UseLiveAgent {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);

  // Context slices (mirror the Hardware AI Agents grounding snapshot).
  const revisions = useProjectStore((s) => s.revisions);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const expertFeedbackItems = useProjectStore((s) => s.expertFeedbackItems);
  const pilotPack = useProjectStore((s) => s.pilotPack);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);
  const testPlan = useProjectStore((s) => s.testPlan);

  const client = useMemo(() => new AgentClient({ config: cloudConfig }), [cloudConfig]);
  const cloudClient = useMemo(() => new CloudClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [cloudProjectId, setCloudProjectId] = useState<string | null>(null);
  const [history, setHistory] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(false);

  // Drop cached cloud id + history when the active project changes.
  useEffect(() => {
    setCloudProjectId(null);
    setHistory([]);
  }, [project.id]);

  const ensureSynced = useCallback(async (): Promise<string | null> => {
    if (cloudProjectId) return cloudProjectId;
    if (!enabled) return null;
    const res = await cloudClient.syncProject({
      localProjectId: project.id,
      name: project.projectName,
      revision: project.revision,
      ownerId: cloudConfig.ownerId,
      schemaVersion: project.schemaVersion,
      localUpdatedAt: project.updatedAt,
      metadata: { lifecycleStage: project.lifecycleStage },
    });
    if (!res.ok) return null;
    setCloudProjectId(res.value.id);
    return res.value.id;
  }, [cloudProjectId, enabled, cloudClient, project, cloudConfig.ownerId]);

  const run = useCallback(
    async (input: string, agentType: AgentType, scope: GroundingScope = "current_revision"): Promise<LiveAgentRunResult> => {
      if (!enabled) {
        return { ok: false, error: "Cloud is off — enable cloud in Settings to use the live Hardware AI Agent." };
      }
      setLoading(true);
      try {
        const cid = await ensureSynced();
        if (!cid) return { ok: false, error: "Could not sync this project to the cloud backend." };
        const res = await client.run({
          projectId: cid,
          revisionId: project.revision,
          agentType,
          input,
          groundingScope: scope,
          projectContext: buildAgentProjectContext({
            revisions,
            currentRevisionId,
            fmeaItems,
            pcbConstraints,
            componentMappings,
            expertFeedbackItems,
            pilotPack,
            traceabilityRequirements,
            testPlan,
          }),
          requireLiveAi: cloudConfig.requireLiveAi,
          options: {},
        });
        if (!res.ok) return { ok: false, error: res.error.message };
        setHistory((h) => [res.value, ...h].slice(0, 8));
        return { ok: true, run: res.value };
      } finally {
        setLoading(false);
      }
    },
    [
      enabled,
      ensureSynced,
      client,
      project.revision,
      cloudConfig.requireLiveAi,
      revisions,
      currentRevisionId,
      fmeaItems,
      pcbConstraints,
      componentMappings,
      expertFeedbackItems,
      pilotPack,
      traceabilityRequirements,
      testPlan,
    ],
  );

  const ask = useCallback(
    async (message: string): Promise<LiveAgentAskResult> => {
      if (!enabled) {
        return { ok: false, error: "Cloud is off — enable cloud in Settings to ask the live Bloomii agent." };
      }
      setLoading(true);
      try {
        const cid = await ensureSynced();
        if (!cid) return { ok: false, error: "Could not sync this project to the cloud backend." };
        const res = await client.ask({
          projectId: cid,
          revisionId: project.revision,
          message,
          requireLiveAi: cloudConfig.requireLiveAi,
          mode: "auto",
          projectContext: buildAgentProjectContext({
            revisions,
            currentRevisionId,
            fmeaItems,
            pcbConstraints,
            componentMappings,
            expertFeedbackItems,
            pilotPack,
            traceabilityRequirements,
            testPlan,
          }),
        });
        if (!res.ok) return { ok: false, error: res.error.message };
        return { ok: true, response: res.value };
      } finally {
        setLoading(false);
      }
    },
    [
      enabled,
      ensureSynced,
      client,
      project.revision,
      cloudConfig.requireLiveAi,
      revisions,
      currentRevisionId,
      fmeaItems,
      pcbConstraints,
      componentMappings,
      expertFeedbackItems,
      pilotPack,
      traceabilityRequirements,
      testPlan,
    ],
  );

  return {
    enabled,
    cloudEnabled: cloudConfig.enabled,
    cloudProjectId,
    loading,
    history,
    ensureSynced,
    run,
    ask,
  };
}
