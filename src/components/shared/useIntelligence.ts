import { useEffect, useMemo, useRef } from "react";
import { useProjectStore } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { diffIntelligence, getIntelligenceState, type IntelligenceDelta, type IntelligenceState } from "@/lib/intelligence";
import type { RuleStage } from "@/lib/rules";

/**
 * Shared intelligence hook: rebuilds (memoised) the unified intelligence state
 * whenever project data changes, and computes a "what changed" delta vs the
 * previously committed state.
 */
export function useIntelligence(stage: RuleStage = "expert_review"): { state: IntelligenceState; delta: IntelligenceDelta } {
  const input = useCockpitInput();
  const suppressions = useProjectStore((s) => s.ruleSuppressions);

  const state = useMemo(() => getIntelligenceState(input, stage, suppressions), [input, stage, suppressions]);
  const prevRef = useRef<IntelligenceState | null>(null);
  const delta = useMemo(() => diffIntelligence(prevRef.current, state), [state]);
  useEffect(() => { prevRef.current = state; }, [state]);

  return { state, delta };
}
