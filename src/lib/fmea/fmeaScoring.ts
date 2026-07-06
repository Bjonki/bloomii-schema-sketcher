import type { Criticality, FmeaItem, Score } from "./fmeaTypes";

/**
 * FMEA scoring — RPN, criticality banding, and 1–10 guidance scales.
 * Deterministic and pure.
 */

export function computeRpn(severity: Score, occurrence: Score, detection: Score): number {
  return severity * occurrence * detection;
}

/** Criticality from S/O/D per the Bloomii banding rules. */
export function computeCriticality(severity: Score, occurrence: Score, detection: Score): Criticality {
  const rpn = computeRpn(severity, occurrence, detection);
  if (rpn >= 200 || (severity >= 9 && detection >= 6)) return "critical";
  if (rpn >= 120) return "high";
  if (rpn >= 60) return "medium";
  return "low";
}

/** Recompute rpn + criticality onto an item (returns a new item). */
export function rescoreItem(item: FmeaItem): FmeaItem {
  return {
    ...item,
    rpn: computeRpn(item.severity, item.occurrence, item.detection),
    criticality: computeCriticality(item.severity, item.occurrence, item.detection),
  };
}

/** Clamp a raw number into the 1–10 FMEA range. */
export function clampScore(n: number): Score {
  return Math.max(1, Math.min(10, Math.round(n)));
}

// ---------- guidance scales ----------

export interface GuidanceRow {
  score: number;
  label: string;
}

export const SEVERITY_GUIDANCE: GuidanceRow[] = [
  { score: 2, label: "Negligible annoyance" },
  { score: 4, label: "Minor / degraded feature" },
  { score: 6, label: "Noticeable user-trust / support issue" },
  { score: 8, label: "Major loss of core function or pilot reliability" },
  { score: 10, label: "Safety / compliance / blocker or severe trust failure" },
];

export const OCCURRENCE_GUIDANCE: GuidanceRow[] = [
  { score: 1, label: "Rare" },
  { score: 3, label: "Unlikely" },
  { score: 5, label: "Plausible in pilot" },
  { score: 7, label: "Likely in greenhouse use" },
  { score: 10, label: "Expected / frequent" },
];

export const DETECTION_GUIDANCE: GuidanceRow[] = [
  { score: 1, label: "Easily detected before user impact" },
  { score: 3, label: "Likely caught by QA / test" },
  { score: 5, label: "May be caught in pilot" },
  { score: 7, label: "Hard to detect until field failure" },
  { score: 10, label: "Not detectable until serious failure" },
];

// ---------- colour helpers ----------

/** Background colour class for an RPN cell (heatmap / badges). */
export function rpnCellClass(rpn: number): string {
  if (rpn >= 200) return "bg-red-500 text-white";
  if (rpn >= 120) return "bg-orange-400 text-white";
  if (rpn >= 60) return "bg-amber-300 text-amber-900";
  if (rpn > 0) return "bg-greenhouse-200 text-greenhouse-900";
  return "bg-slate-50 text-slate-300";
}
