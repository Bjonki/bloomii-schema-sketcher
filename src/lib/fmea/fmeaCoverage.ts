import type { FmeaItem, Score } from "./fmeaTypes";
import { itemsWithoutPcbConstraints, itemsWithoutRequirements, itemsWithoutTests } from "./fmeaEngine";

/**
 * FMEA coverage + heatmap builders. Pure + deterministic.
 */

export interface ItemCoverage {
  hasTest: boolean;
  hasPcb: boolean;
  hasRequirement: boolean;
  hasMitigationPlan: boolean;
  mitigated: boolean;
}

export function itemCoverage(item: FmeaItem): ItemCoverage {
  return {
    hasTest: item.linkedTestCaseIds.length > 0,
    hasPcb: item.linkedPcbConstraintIds.length > 0,
    hasRequirement: item.linkedRequirementIds.length > 0,
    hasMitigationPlan: item.recommendedMitigations.length > 0 && item.mitigationStatus !== "not_started",
    mitigated: ["implemented", "verified", "accepted_risk"].includes(item.mitigationStatus),
  };
}

export interface CoverageSummary {
  total: number;
  withTests: number;
  withPcb: number;
  withRequirements: number;
  mitigated: number;
  testCoveragePct: number;
  requirementCoveragePct: number;
  mitigatedPct: number;
}

export function coverageSummary(items: FmeaItem[]): CoverageSummary {
  const n = items.length || 1;
  const withTests = items.length - itemsWithoutTests(items).length;
  const withPcb = items.length - itemsWithoutPcbConstraints(items).length;
  const withRequirements = items.length - itemsWithoutRequirements(items).length;
  const mitigated = items.filter((i) => itemCoverage(i).mitigated).length;
  return {
    total: items.length,
    withTests,
    withPcb,
    withRequirements,
    mitigated,
    testCoveragePct: Math.round((withTests / n) * 100),
    requirementCoveragePct: Math.round((withRequirements / n) * 100),
    mitigatedPct: Math.round((mitigated / n) * 100),
  };
}

/** High/critical items with no linked test — the risk-based test gaps. */
export function testCoverageGaps(items: FmeaItem[]): FmeaItem[] {
  return itemsWithoutTests(items).filter((i) => i.criticality === "critical" || i.criticality === "high");
}

// ---------- heatmap (severity × occurrence) ----------

export interface HeatCell {
  severity: Score;
  occurrence: Score;
  count: number;
  maxRpn: number;
  itemIds: string[];
}

export interface Heatmap {
  /** Severity rows, high → low (10 → 1). */
  severities: Score[];
  /** Occurrence columns, low → high (1 → 10). */
  occurrences: Score[];
  cell: (severity: Score, occurrence: Score) => HeatCell;
  cells: HeatCell[];
}

export function buildHeatmap(items: FmeaItem[]): Heatmap {
  const severities: Score[] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  const occurrences: Score[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const map = new Map<string, HeatCell>();
  const key = (s: number, o: number) => `${s}:${o}`;
  for (const s of severities) for (const o of occurrences) map.set(key(s, o), { severity: s, occurrence: o, count: 0, maxRpn: 0, itemIds: [] });
  for (const i of items) {
    const c = map.get(key(i.severity, i.occurrence));
    if (c) {
      c.count += 1;
      c.maxRpn = Math.max(c.maxRpn, i.rpn);
      c.itemIds.push(i.id);
    }
  }
  return {
    severities,
    occurrences,
    cell: (s, o) => map.get(key(s, o)) ?? { severity: s, occurrence: o, count: 0, maxRpn: 0, itemIds: [] },
    cells: [...map.values()],
  };
}
