import { useMemo, useState } from "react";
import { RotateCcw, Download, Sparkles, CheckCheck, Table2, LayoutGrid, Copy, Check } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button, PanelHeader, SectionCard } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import {
  TRACEABILITY_DISCLAIMER,
  computeAllGaps,
  computeCoverageSummary,
  computeRequirementCoverage,
  describeTarget,
  exportRequirementCoverageReportMarkdown,
  exportRequirementsListMarkdown,
  exportTraceabilityGapsMarkdown,
  exportTraceabilityMatrixCsv,
  exportTraceabilityMatrixMarkdown,
  resolveTargets,
  suggestAllLinks,
  suggestLinksForRequirement,
  summarizeGaps,
  type RequirementCategory,
  type TraceTargetType,
  type TraceabilityContext,
} from "@/lib/traceability";
import { CoverageSummary } from "./CoverageSummary";
import { TraceabilityMatrix } from "./TraceabilityMatrix";
import { RequirementCard } from "./RequirementCard";
import { TraceabilityGapList } from "./TraceabilityGapList";
import { RequirementDetailDrawer } from "./RequirementDetailDrawer";

type FilterKey = "must" | "should" | "unsatisfied" | "no_tests" | "no_implementation" | "exclusions" | "environmental" | "pilot_readiness";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "must", label: "Must" },
  { key: "should", label: "Should" },
  { key: "unsatisfied", label: "Unsatisfied" },
  { key: "no_tests", label: "No tests" },
  { key: "no_implementation", label: "No implementation" },
  { key: "exclusions", label: "Exclusions" },
  { key: "environmental", label: "Environmental" },
  { key: "pilot_readiness", label: "Pilot readiness" },
];

const ENV_CATS: RequirementCategory[] = ["enclosure_environment", "mechanical"];
const PILOT_CATS: RequirementCategory[] = ["pilot_readiness", "manufacturing"];

export function TraceabilityPage() {
  const project = useProjectStore((s) => s.project);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const requirements = useProjectStore((s) => s.traceabilityRequirements);
  const links = useProjectStore((s) => s.traceabilityLinks);
  const acceptSuggestedLink = useProjectStore((s) => s.acceptSuggestedLink);
  const acceptSuggestedLinks = useProjectStore((s) => s.acceptSuggestedLinks);
  const updateRequirement = useProjectStore((s) => s.updateRequirement);
  const resetTraceability = useProjectStore((s) => s.resetTraceability);

  const [active, setActive] = useState<Set<FilterKey>>(new Set());
  const [view, setView] = useState<"matrix" | "cards">("matrix");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");

  const ctx: TraceabilityContext = useMemo(
    () => ({ project, telemetryContract, testPlan, pcbConstraints }),
    [project, telemetryContract, testPlan, pcbConstraints],
  );

  const coverageMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof computeRequirementCoverage>>();
    for (const r of requirements) m.set(r.id, computeRequirementCoverage(r, ctx, links));
    return m;
  }, [requirements, ctx, links]);

  const targetsMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof resolveTargets>>();
    for (const r of requirements) m.set(r.id, resolveTargets(r, links));
    return m;
  }, [requirements, links]);

  const allGaps = useMemo(() => computeAllGaps(requirements, ctx, links), [requirements, ctx, links]);
  const gapSummary = useMemo(() => summarizeGaps(allGaps), [allGaps]);
  const gapsByReq = useMemo(() => {
    const m = new Map<string, typeof allGaps>();
    for (const g of allGaps) {
      if (!g.requirementId) continue;
      const arr = m.get(g.requirementId) ?? [];
      arr.push(g);
      m.set(g.requirementId, arr);
    }
    return m;
  }, [allGaps]);

  const summary = useMemo(() => computeCoverageSummary(requirements, ctx, links), [requirements, ctx, links]);
  const suggestions = useMemo(() => suggestAllLinks(requirements, ctx, links), [requirements, ctx, links]);

  const matches = (id: string): boolean => {
    if (active.size === 0) return true;
    const req = requirements.find((r) => r.id === id)!;
    const cov = coverageMap.get(id)!;
    for (const key of active) {
      if (key === "must" && req.priority !== "must") return false;
      if (key === "should" && req.priority !== "should") return false;
      if (key === "unsatisfied" && cov.overallCoverageScore >= 70) return false;
      if (key === "no_tests" && !(cov.testCoverage === "none" && !cov.isExclusion)) return false;
      if (key === "no_implementation" && !(cov.implementationCoverage === "none" && !cov.isExclusion)) return false;
      if (key === "exclusions" && req.category !== "scope_exclusion") return false;
      if (key === "environmental" && !ENV_CATS.includes(req.category)) return false;
      if (key === "pilot_readiness" && !PILOT_CATS.includes(req.category)) return false;
    }
    return true;
  };

  const filtered = requirements.filter((r) => matches(r.id));

  const toggle = (key: FilterKey) => {
    const next = new Set(active);
    next.has(key) ? next.delete(key) : next.add(key);
    setActive(next);
  };

  const describe = (type: TraceTargetType, id: string) => describeTarget(type, id, ctx);

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatus(`Downloaded ${base}.${ext}`);
  };

  const copyMatrix = async () => {
    const ok = await copyToClipboard(exportTraceabilityMatrixMarkdown(ctx, requirements, links));
    setCopied(ok);
    setTimeout(() => setCopied(false), 1500);
  };

  const openReq = openId ? requirements.find((r) => r.id === openId) ?? null : null;

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Traceability"
        description="Prove where every Bloomii hardware requirement is implemented, tested, constrained and risk-managed."
        actions={
          <>
            <Button onClick={() => acceptSuggestedLinks(suggestions)} disabled={suggestions.length === 0} variant="primary" title="Accept every suggested link">
              <CheckCheck size={14} /> Accept all suggestions{suggestions.length ? ` (${suggestions.length})` : ""}
            </Button>
            <Button onClick={copyMatrix}>{copied ? <Check size={14} /> : <Copy size={14} />} Copy matrix</Button>
            <Button onClick={resetTraceability} variant="amber" title="Reset requirements and links to defaults">
              <RotateCcw size={14} /> Reset
            </Button>
          </>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Sparkles size={14} className="mt-0.5 shrink-0" />
        <span>{TRACEABILITY_DISCLAIMER}</span>
      </div>

      <CoverageSummary summary={summary} gaps={gapSummary} />

      <SectionCard
        title="Requirements"
        description={`${filtered.length} of ${requirements.length} shown`}
        actions={
          <div className="flex items-center gap-1">
            <Button onClick={() => setView("matrix")} variant={view === "matrix" ? "primary" : "ghost"}>
              <Table2 size={13} /> Matrix
            </Button>
            <Button onClick={() => setView("cards")} variant={view === "cards" ? "primary" : "ghost"}>
              <LayoutGrid size={13} /> Cards
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => toggle(f.key)}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                active.has(f.key) ? "border-greenhouse-500 bg-greenhouse-500 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
              }`}
            >
              {f.key === "must" ? <span>{f.label}</span> : f.label}
            </button>
          ))}
          {active.size > 0 && (
            <button onClick={() => setActive(new Set())} className="rounded-full px-2.5 py-1 text-xs text-slate-400 hover:text-slate-600">
              Clear
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No requirements match the current filters.</p>
        ) : view === "matrix" ? (
          <TraceabilityMatrix
            requirements={filtered}
            coverageFor={(id) => coverageMap.get(id)!}
            targetsFor={(id) => targetsMap.get(id)!}
            gapCountFor={(id) => gapsByReq.get(id)?.length ?? 0}
            onSelect={setOpenId}
            selectedId={openId}
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((req) => (
              <RequirementCard
                key={req.id}
                req={req}
                coverage={coverageMap.get(req.id)!}
                gapCount={gapsByReq.get(req.id)?.length ?? 0}
                onOpen={() => setOpenId(req.id)}
              />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Traceability gaps" description={`${gapSummary.total} gap(s): ${gapSummary.critical} critical, ${gapSummary.error} error, ${gapSummary.warning} warning, ${gapSummary.info} info`}>
        <TraceabilityGapList gaps={allGaps} requirements={requirements} onSelectRequirement={setOpenId} />
      </SectionCard>

      <SectionCard title="Exports" description="Deterministic Markdown + CSV traceability artifacts.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("traceability_matrix", "md", exportTraceabilityMatrixMarkdown(ctx, requirements, links), "text/markdown")}>
            <Download size={14} /> traceability_matrix.md
          </Button>
          <Button onClick={() => download("traceability_matrix", "csv", exportTraceabilityMatrixCsv(ctx, requirements, links), "text/csv")}>
            <Download size={14} /> traceability_matrix.csv
          </Button>
          <Button onClick={() => download("traceability_gaps", "md", exportTraceabilityGapsMarkdown(ctx, requirements, links), "text/markdown")}>
            <Download size={14} /> traceability_gaps.md
          </Button>
          <Button onClick={() => download("requirements_list", "md", exportRequirementsListMarkdown(ctx, requirements), "text/markdown")}>
            <Download size={14} /> requirements_list.md
          </Button>
          <Button onClick={() => download("requirement_coverage_report", "md", exportRequirementCoverageReportMarkdown(ctx, requirements, links), "text/markdown")}>
            <Download size={14} /> requirement_coverage_report.md
          </Button>
        </div>
        {status && <p className="mt-2 text-xs text-greenhouse-700">{status}</p>}
      </SectionCard>

      {openReq && (
        <RequirementDetailDrawer
          req={openReq}
          coverage={coverageMap.get(openReq.id)!}
          gaps={gapsByReq.get(openReq.id) ?? []}
          targets={targetsMap.get(openReq.id)!}
          suggestions={suggestLinksForRequirement(openReq, ctx, links)}
          describe={describe}
          onAcceptLink={acceptSuggestedLink}
          onAcceptAll={acceptSuggestedLinks}
          onUpdateStatus={(s) => updateRequirement(openReq.id, { status: s })}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
