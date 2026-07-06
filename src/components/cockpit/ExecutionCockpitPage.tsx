import { useEffect, useMemo, useState } from "react";
import { Gauge, ShieldOff, Waypoints, FileWarning, Download, Cloud } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { useCockpitInput } from "@/components/shared/useCockpitInput";
import { useIntelligence } from "@/components/shared/useIntelligence";
import { Badge, Button, Card, PanelHeader } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { exportIntelligenceSummaryMarkdown } from "@/lib/intelligence";
import {
  COCKPIT_DISCLAIMER,
  OVERALL_CATEGORY_IDS,
  STATUS_LABEL,
  STATUS_TONE,
  type EngineeringReadinessStatus,
} from "@/lib/cockpit";
import { HEALTH_SEVERITY_TONE } from "@/lib/graph";
import { CloudClient, type CloudStatus } from "@/lib/cloud";
import type { CockpitInput } from "@/lib/cockpit";
import {
  computePlatformReadiness,
  deriveLocalSignals,
  PLATFORM_MODE_LABELS,
  PLATFORM_MODE_TONE,
  READINESS_STATE_LABELS,
  READINESS_STATE_TONE,
} from "@/lib/platform";
import { StaleArtifactPanel } from "@/components/impact/StaleArtifactPanel";
import { RevisionStatusCard } from "./RevisionStatusCard";
import { ReadinessRail } from "./ReadinessRail";
import { EngineeringBlockersPanel } from "./EngineeringBlockersPanel";
import { TopRisksPanel } from "./TopRisksPanel";
import { NextHardwareActionsPanel } from "./NextHardwareActionsPanel";
import { ExportExecutionPackPanel } from "./ExportExecutionPackPanel";

const HERO_BG: Record<EngineeringReadinessStatus, string> = {
  not_started: "from-slate-600 to-slate-700",
  weak: "from-orange-600 to-orange-700",
  developing: "from-amber-500 to-amber-600",
  review_ready: "from-greenhouse-600 to-greenhouse-700",
  blocked: "from-red-600 to-red-700",
  not_applicable: "from-slate-600 to-slate-700",
};

export function ExecutionCockpitPage() {
  const input = useCockpitInput();
  const setSection = useProjectStore((s) => s.setSection);
  const { state: intel } = useIntelligence();
  const cockpit = intel.readiness;

  const overalls = OVERALL_CATEGORY_IDS.map((id) => cockpit.byId[id]);
  const hero = cockpit.overallExpertReview;
  const moduleCats = cockpit.categories.filter((c) => !OVERALL_CATEGORY_IDS.includes(c.id));
  const compliance = cockpit.byId.compliance_precheck;
  const exportSummary = () => downloadTextFile(makeFilename(input.project, "hardware_intelligence_summary", "md"), exportIntelligenceSummaryMarkdown(intel), "text/markdown");

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Hardware Execution Cockpit"
        description="One engineering-grade view: revision status, expert-review / PCB-prep / prototype-prep / pilot-prep readiness, blockers, top risks, and the next hardware actions."
      />

      <div className={`rounded-2xl bg-gradient-to-br ${HERO_BG[hero.status]} p-5 text-white shadow-card`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-white/70">Current hardware revision {cockpit.revision.revisionCode}</div>
            <h2 className="mt-0.5 text-xl font-bold">Bloomii {input.project.revision} — {STATUS_LABEL[hero.status]} for expert review</h2>
            <p className="mt-1 max-w-2xl text-sm text-white/90">{hero.explanation}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{hero.score}%</div>
            <div className="text-[11px] text-white/70">expert-review readiness</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {overalls.map((c) => (
            <span key={c.id} className="rounded-full bg-white/15 px-2.5 py-1">{c.title.replace("Overall ", "")}: <strong>{STATUS_LABEL[c.status]}</strong></span>
          ))}
          <span className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-1"><ShieldOff size={12} /> Not manufacturing-ready</span>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Gauge size={14} className="mt-0.5 shrink-0" />
        <span>{COCKPIT_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <RevisionStatusCard revision={cockpit.revision} onOpen={() => setSection("revisions")} />
        {overalls.slice(0, 2).map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-700">{c.title}</h3>
              <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full ${c.status === "blocked" ? "bg-red-500" : c.status === "review_ready" ? "bg-greenhouse-500" : "bg-amber-400"}`} style={{ width: `${c.score}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">{c.explanation}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {overalls.slice(2).map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-700">{c.title}</h3>
              <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]} · {c.score}%</Badge>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">{c.explanation}</p>
            {c.warnings.length > 0 && <ul className="mt-1 space-y-0.5">{c.warnings.slice(0, 4).map((w, i) => <li key={i} className="text-[11px] text-amber-700">• {w}</li>)}</ul>}
          </Card>
        ))}
      </div>

      <ReadinessRail categories={moduleCats} onOpen={setSection} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <EngineeringBlockersPanel blockers={cockpit.blockers} onOpen={setSection} />
        <NextHardwareActionsPanel actions={cockpit.nextActions} onOpen={setSection} />
        <TopRisksPanel risks={cockpit.topRisks} />
        <Card className="p-4">
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-700"><ShieldOff size={15} className="text-violet-600" /> Compliance awareness</h3>
          <p className="text-xs text-slate-600">{compliance.explanation}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={STATUS_TONE[compliance.status]}>{STATUS_LABEL[compliance.status]}</Badge>
            {compliance.blockers.map((b, i) => <Badge key={i} tone="red">{b}</Badge>)}
          </div>
          <button onClick={() => setSection("compliance")} className="mt-2 text-xs font-medium text-greenhouse-700 hover:underline">Open Compliance Pre-Check →</button>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Waypoints size={15} className="text-greenhouse-600" /> Graph health</h3>
            <button onClick={() => setSection("graph")} className="text-xs font-medium text-greenhouse-700 hover:underline">Open graph →</button>
          </div>
          <div className="mb-2 text-xs text-slate-500">{intel.graphSummary.totalNodes} nodes · {intel.graphSummary.totalEdges} edges · {intel.graphSummary.orphanCount} orphan(s)</div>
          {intel.graphHealthIssues.length === 0 ? (
            <p className="text-xs text-greenhouse-600">No graph health issues.</p>
          ) : (
            <ul className="space-y-1">
              {intel.graphHealthIssues.slice(0, 6).map((i) => (
                <li key={i.id} className="flex items-center gap-1.5 text-xs text-slate-600"><Badge tone={HEALTH_SEVERITY_TONE[i.severity]}>{i.severity}</Badge>{i.title}</li>
              ))}
              {intel.graphHealthIssues.length > 6 && <li className="text-[11px] text-slate-400">+{intel.graphHealthIssues.length - 6} more…</li>}
            </ul>
          )}
        </Card>
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><FileWarning size={15} className="text-amber-600" /> Stale artifacts ({intel.staleArtifacts.length})</h3>
            <Button onClick={exportSummary}><Download size={13} /> Intelligence summary</Button>
          </div>
          {intel.staleArtifacts.length === 0 ? (
            <p className="text-xs text-greenhouse-600">No stale artifacts — generated files reflect the current state.</p>
          ) : (
            <StaleArtifactPanel stale={intel.staleArtifacts} />
          )}
        </Card>
      </div>

      <CockpitCloudIntelligenceCard input={input} />

      <ExportExecutionPackPanel input={input} />
    </div>
  );
}

/**
 * Compact Cloud Intelligence Status for the cockpit. Reflects the live cloud
 * status when connected and an honest local-first indicator when offline.
 * Read-only: it fetches status once and links to the full Cloud Platform hub.
 */
function CockpitCloudIntelligenceCard({ input }: { input: CockpitInput }) {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const setSection = useProjectStore((s) => s.setSection);
  const cloudEnabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;
  const client = useMemo(() => new CloudClient({ config: cloudConfig }), [cloudConfig]);
  const [status, setStatus] = useState<CloudStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!cloudEnabled) {
      setStatus(null);
      return;
    }
    void client.status().then((res) => {
      if (!cancelled && res.ok) setStatus(res.value);
    });
    return () => {
      cancelled = true;
    };
  }, [client, cloudEnabled]);

  const now = new Date().toISOString();
  const readiness = useMemo(
    () =>
      computePlatformReadiness({
        cloudEnabled,
        backendUrl: cloudConfig.backendUrl,
        status,
        signals: deriveLocalSignals(input),
        now,
      }),
    [cloudEnabled, cloudConfig.backendUrl, status, input, now],
  );

  return (
    <Card className="p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <Cloud size={15} className="text-sky-600" /> Cloud intelligence status
          <Badge tone={PLATFORM_MODE_TONE[readiness.mode]}>{PLATFORM_MODE_LABELS[readiness.mode]}</Badge>
        </h3>
        <button onClick={() => setSection("platform")} className="text-xs font-medium text-greenhouse-700 hover:underline">
          Open Cloud Platform →
        </button>
      </div>
      {!cloudEnabled && (
        <p className="mb-2 text-[11px] text-slate-500">
          Local-first — deterministic engineering works offline. Connect Azure in the Cloud Platform to add cloud intelligence (it never becomes a hard blocker).
        </p>
      )}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {readiness.headline.map((h) => (
          <div key={h.key} className="flex items-center justify-between gap-1 rounded-lg border border-greenhouse-50 px-2 py-1.5">
            <span className="truncate text-[11px] text-slate-600">{h.label}</span>
            <Badge tone={READINESS_STATE_TONE[h.state]}>{READINESS_STATE_LABELS[h.state]}</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}
