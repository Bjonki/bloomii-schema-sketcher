export * from "./traceabilityTypes";
export { buildDefaultBloomiiRequirements } from "./defaultBloomiiRequirements";
export {
  type TraceabilityContext,
  type ResolvedTargets,
  type CoverageSummaryResult,
  applicability,
  evaluateExclusion,
  resolveTargets,
  describeTarget,
  computeRequirementCoverage,
  suggestLinksForRequirement,
  suggestAllLinks,
  computeCoverageSummary,
  EXCLUSION_KEYWORDS,
} from "./traceabilityEngine";
export {
  type GapSummary,
  gapsForRequirement,
  orphanGaps,
  computeAllGaps,
  summarizeGaps,
} from "./traceabilityValidation";
export {
  exportTraceabilityMatrixMarkdown,
  exportTraceabilityMatrixCsv,
  exportTraceabilityGapsMarkdown,
  exportRequirementsListMarkdown,
  exportRequirementCoverageReportMarkdown,
  exportTraceabilityBundle,
} from "./exportTraceability";
