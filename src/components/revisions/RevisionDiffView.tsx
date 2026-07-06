import { useMemo, useState } from "react";
import { ArrowRight, Download } from "lucide-react";
import type { Project } from "@/types/schema";
import { Badge, Button, Select, SeverityDot } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  ARTIFACT_TYPE_LABEL,
  diffSnapshots,
  exportRevisionDiffMarkdown,
  summarizeDiff,
  type DiffEntry,
  type HardwareRevision,
} from "@/lib/revisions";

function EntryGroup({ title, entries }: { title: string; entries: DiffEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div>
      <div className="mb-1 text-xs font-semibold text-slate-600">{title} ({entries.length})</div>
      <ul className="space-y-0.5">
        {entries.map((e) => (
          <li key={e.id} className="flex items-start gap-1.5 text-xs text-slate-600">
            <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500">{ARTIFACT_TYPE_LABEL[e.artifactType]}</span>
            <span>{e.label}{e.kind === "modified" && <span className="text-slate-400"> — {e.before} → {e.after}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RevisionDiffView({ revisions, project }: { revisions: HardwareRevision[]; project: Project }) {
  const withSnapshot = revisions.filter((r) => r.snapshot);
  const [aId, setAId] = useState(withSnapshot[0]?.id ?? "");
  const [bId, setBId] = useState(withSnapshot[withSnapshot.length - 1]?.id ?? "");

  const revA = revisions.find((r) => r.id === aId);
  const revB = revisions.find((r) => r.id === bId);

  const diff = useMemo(() => {
    if (!revA?.snapshot || !revB?.snapshot) return null;
    return diffSnapshots(revA.snapshot, revB.snapshot, { fromRevisionId: revA.id, toRevisionId: revB.id, fromCode: revA.revisionCode, toCode: revB.revisionCode });
  }, [revA, revB]);

  const options = withSnapshot.map((r) => ({ value: r.id, label: `${r.revisionCode} ${r.name}` }));

  if (withSnapshot.length < 2) {
    return <p className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-4 text-sm text-amber-800">Snapshot at least two revisions to compare them. Use "Snapshot current design" on the revisions you want to diff.</p>;
  }

  const summary = diff ? summarizeDiff(diff) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-600">From (A)</span>
          <Select value={aId} onChange={setAId} options={options} />
        </div>
        <ArrowRight size={18} className="mb-2 shrink-0 text-slate-400" />
        <div className="min-w-[200px] flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-600">To (B)</span>
          <Select value={bId} onChange={setBId} options={options} />
        </div>
        {diff && (
          <Button onClick={() => downloadTextFile(makeFilename(project, `revision_diff_${diff.fromCode}_to_${diff.toCode}`, "md"), exportRevisionDiffMarkdown(diff), "text/markdown")}>
            <Download size={14} /> Export diff
          </Button>
        )}
      </div>

      {!diff || !summary ? (
        <p className="text-sm text-slate-400">Select two snapshotted revisions.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="green">+{summary.addedCount} added</Badge>
            <Badge tone="red">−{summary.removedCount} removed</Badge>
            <Badge tone="blue">{summary.modifiedCount} modified</Badge>
            <Badge tone="amber">{summary.deferredCount} deferred</Badge>
            <Badge tone="slate">{summary.excludedCount} excluded</Badge>
            {summary.criticalCount > 0 && <Badge tone="red">{summary.criticalCount} critical</Badge>}
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className={`rounded-full px-2 py-0.5 ${diff.affectsTests ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"}`}>Tests</span>
            <span className={`rounded-full px-2 py-0.5 ${diff.affectsFirmware ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"}`}>Firmware</span>
            <span className={`rounded-full px-2 py-0.5 ${diff.affectsManufacturing ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"}`}>Manufacturing</span>
            <span className={`rounded-full px-2 py-0.5 ${diff.affectsPilotReadiness ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-400"}`}>Pilot readiness</span>
          </div>

          {diff.impactWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-100 bg-amber-50 p-3">
              <div className="mb-1 text-xs font-semibold text-amber-800">Impact warnings</div>
              <ul className="space-y-1">
                {diff.impactWarnings.map((w) => (
                  <li key={w.id} className="flex items-start gap-2 text-xs text-slate-700">
                    <span className="mt-0.5"><SeverityDot severity={w.severity} /></span>
                    <span><span className="font-medium">{w.title}</span> — {w.description} <span className="text-slate-400">({w.affects.join(", ")})</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <EntryGroup title="Added" entries={diff.added} />
            <EntryGroup title="Removed" entries={diff.removed} />
            <EntryGroup title="Modified" entries={diff.modified} />
            <EntryGroup title="Deferred" entries={diff.deferred} />
            <EntryGroup title="Excluded" entries={diff.excluded} />
          </div>
          {diff.added.length + diff.removed.length + diff.modified.length + diff.deferred.length + diff.excluded.length === 0 && (
            <p className="text-sm text-slate-400">No differences between these two snapshots.</p>
          )}
        </>
      )}
    </div>
  );
}
