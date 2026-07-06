import { useState } from "react";
import { Activity, X, Download, Bug, Gauge } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { downloadTextFile, makeFilename } from "@/lib/export";
import { exportIntelligenceSummaryMarkdown, selectTopNextAction } from "@/lib/intelligence";
import { useIntelligence } from "@/components/shared/useIntelligence";
import { IntelligenceDebugPanel } from "./IntelligenceDebugPanel";

export function IntelligenceStatusBar() {
  const project = useProjectStore((s) => s.project);
  const setSection = useProjectStore((s) => s.setSection);
  const { state, delta } = useIntelligence();
  const [open, setOpen] = useState(false);
  const [debug, setDebug] = useState(false);

  const blockerCount = state.topBlockers.length;
  const staleCount = state.staleArtifacts.length;
  const nextAction = selectTopNextAction(state);
  const tone = blockerCount > 0 ? "bg-red-100 text-red-700" : staleCount > 0 ? "bg-amber-100 text-amber-700" : "bg-greenhouse-100 text-greenhouse-700";

  const exportSummary = () => downloadTextFile(makeFilename(project, "hardware_intelligence_summary", "md"), exportIntelligenceSummaryMarkdown(state), "text/markdown");

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${tone}`} title="What changed?">
        <Activity size={13} /> {blockerCount} blocker(s) · {staleCount} stale
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-greenhouse-100 bg-white p-3 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">What changed?</span>
              <button onClick={() => setOpen(false)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100"><X size={14} /></button>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="text-[11px] text-slate-400">Intelligence rebuilt {state.lastUpdatedAt.slice(11, 19)} in {state.stats.evaluationMs} ms.</div>
              <div className="flex justify-between"><span className="text-slate-500">Graph</span><span className="font-medium text-slate-700">{state.stats.graphNodeCount} nodes · {state.stats.graphEdgeCount} edges</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Rules rerun</span><span className="font-medium text-slate-700">{state.ruleSummary.totalRules} ({state.ruleSummary.fail} fail)</span></div>
              <div>
                <span className="text-slate-500">New blockers</span>
                {delta.newBlockers.length === 0 ? <span className="ml-1 text-greenhouse-600">none</span> : (
                  <ul className="mt-0.5 space-y-0.5">{delta.newBlockers.slice(0, 4).map((b, i) => <li key={i} className="text-[11px] text-red-600">• {b}</li>)}</ul>
                )}
              </div>
              <div className="flex justify-between"><span className="text-slate-500">Stale artifacts</span><span className={`font-medium ${staleCount ? "text-amber-600" : "text-greenhouse-600"}`}>{staleCount}{delta.newStale.length ? ` (+${delta.newStale.length} new)` : ""}</span></div>
              {nextAction && <div className="rounded-lg bg-greenhouse-50 px-2 py-1.5 text-[11px] text-greenhouse-800"><span className="font-semibold">Next:</span> {nextAction}</div>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button onClick={exportSummary} className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 px-2 py-1 text-[11px] text-greenhouse-700 hover:bg-greenhouse-50"><Download size={12} /> Summary</button>
              <button onClick={() => { setSection("cockpit" as Section); setOpen(false); }} className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 px-2 py-1 text-[11px] text-greenhouse-700 hover:bg-greenhouse-50"><Gauge size={12} /> Cockpit</button>
              <button onClick={() => setDebug(true)} className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 px-2 py-1 text-[11px] text-violet-700 hover:bg-violet-50"><Bug size={12} /> Debug</button>
            </div>
          </div>
        </>
      )}

      {debug && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDebug(false)} />
          <div className="relative z-10 w-full max-w-sm">
            <div className="mb-2 flex justify-end"><button onClick={() => setDebug(false)} className="rounded-lg bg-white p-1 text-slate-400 shadow hover:text-slate-600"><X size={16} /></button></div>
            <IntelligenceDebugPanel state={state} />
          </div>
        </div>
      )}
    </div>
  );
}
