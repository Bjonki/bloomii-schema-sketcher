import type { Project } from "@/types/schema";
import type { PilotPack } from "./pilotTypes";
import { buildDefaultPilotPack } from "./defaultPilotPack";

/**
 * Reconcile a stored pilot pack with the project + defaults: keep the user's
 * checklist/gate/notes edits, refresh structure from defaults.
 */
export function reconcilePilotPack(project: Project, existing: PilotPack): PilotPack {
  const defaults = buildDefaultPilotPack(project);
  const mfById = new Map(existing.manufacturingFiles.map((m) => [m.id, m]));
  const riById = new Map(existing.requiredInputs.map((r) => [r.id, r]));
  const gateById = new Map(existing.riskGates.map((g) => [g.id, g]));
  return {
    ...defaults,
    revision: project.revision,
    batchPurpose: existing.batchPurpose,
    intendedBatchSize: existing.intendedBatchSize,
    notes: existing.notes,
    openIssues: existing.openIssues,
    manufacturingFiles: defaults.manufacturingFiles.map((m) => ({ ...m, provided: mfById.get(m.id)?.provided ?? m.provided, notes: mfById.get(m.id)?.notes ?? m.notes })),
    requiredInputs: defaults.requiredInputs.map((r) => ({ ...r, provided: riById.get(r.id)?.provided ?? r.provided })),
    riskGates: defaults.riskGates.map((g) => {
      const prev = gateById.get(g.id);
      return prev ? { ...g, status: prev.status, notes: prev.notes } : g;
    }),
  };
}

export { buildDefaultPilotPack };
