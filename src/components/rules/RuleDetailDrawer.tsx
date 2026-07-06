import { X, ExternalLink, Copy, BellOff, FileDown, Crosshair } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { Badge, Button } from "@/components/ui";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { NODE_TYPE_LABEL, nodeTypeTone, type GraphIndex } from "@/lib/graph";
import {
  BLOCKING_STAGE_LABEL,
  CATEGORY_LABEL,
  CATEGORY_SECTION,
  SEVERITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  type DesignRule,
  type RuleResult,
} from "@/lib/rules";

export function RuleDetailDrawer({
  result,
  rule,
  index,
  onClose,
  onSuppress,
}: {
  result: RuleResult;
  rule: DesignRule | undefined;
  index: GraphIndex;
  onClose: () => void;
  onSuppress: (r: RuleResult) => void;
}) {
  const project = useProjectStore((s) => s.project);
  const setSection = useProjectStore((s) => s.setSection);

  const affected = result.affectedNodeIds.map((id) => index.nodesById.get(id)).filter((n) => !!n);
  const issueMd = [
    `# ${result.ruleCode} — ${result.title}`,
    ``,
    `Status: ${STATUS_LABEL[result.status]} (${result.severity}) · ${BLOCKING_STAGE_LABEL[result.blockingStage]}`,
    ``,
    `${result.message} ${result.explanation}`,
    ``,
    rule ? `Rationale: ${rule.rationale}` : "",
    result.suggestedFixes.length ? `\nFixes:\n${result.suggestedFixes.map((f) => `- ${f}`).join("\n")}` : "",
  ].join("\n");

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] text-slate-400">{result.ruleCode}</span>
              <Badge tone={SEVERITY_TONE[result.severity]}>{result.severity}</Badge>
              <Badge tone={STATUS_TONE[result.status]}>{STATUS_LABEL[result.status]}</Badge>
            </div>
            <h2 className="mt-0.5 text-base font-bold text-greenhouse-800">{result.title}</h2>
            <div className="text-[11px] text-slate-400">{CATEGORY_LABEL[result.category]} · {BLOCKING_STAGE_LABEL[result.blockingStage]}</div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Result</h4>
            <p className="text-xs text-slate-700">{result.message}</p>
            {result.explanation && <p className="mt-0.5 text-xs text-slate-500">{result.explanation}</p>}
          </div>
          {rule && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rationale</h4>
              <p className="text-xs text-slate-600">{rule.rationale}</p>
            </div>
          )}
          {result.suggestedFixes.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suggested fixes</h4>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-600">{result.suggestedFixes.map((f, i) => <li key={i}>{f}</li>)}</ul>
            </div>
          )}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Graph evidence ({affected.length})</h4>
            {affected.length === 0 ? <p className="text-xs text-slate-400">No specific nodes — this is a project-level check.</p> : (
              <div className="flex flex-wrap gap-1">
                {affected.map((n) => n && <span key={n.id} className="inline-flex items-center gap-1 rounded-full border border-greenhouse-100 px-1.5 py-0.5 text-[10px]"><Badge tone={nodeTypeTone(n.nodeType)}>{NODE_TYPE_LABEL[n.nodeType]}</Badge>{n.label}</span>)}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={() => setSection(CATEGORY_SECTION[result.category] as Section)}><ExternalLink size={13} /> Open module</Button>
            <Button onClick={() => setSection("graph")}><Crosshair size={13} /> Impact analysis</Button>
            <Button onClick={() => copyToClipboard(result.suggestedFixes[0] ?? result.message)}><Copy size={13} /> Copy fix suggestion</Button>
            <Button onClick={() => downloadTextFile(makeFilename(project, `rule_${result.ruleCode}`, "md"), issueMd, "text/markdown")}><FileDown size={13} /> Export issue</Button>
            {(result.status === "fail" || result.status === "warning") && (
              <Button variant="amber" onClick={() => onSuppress(result)}><BellOff size={13} /> Suppress with rationale</Button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
