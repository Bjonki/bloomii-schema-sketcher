import { GitBranch } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import type { RevisionStatusView } from "@/lib/cockpit";

export function RevisionStatusCard({ revision, onOpen }: { revision: RevisionStatusView; onOpen?: () => void }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            <GitBranch size={13} /> Current revision
          </div>
          <h3 className="mt-0.5 text-lg font-bold text-greenhouse-800">{revision.revisionCode} — {revision.name}</h3>
        </div>
        <Badge tone={revision.status === "blocked" ? "red" : revision.status === "deprecated" ? "slate" : "green"}>{revision.status}</Badge>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
        <Badge tone={revision.hasSnapshot ? "green" : "amber"}>Snapshot: {revision.hasSnapshot ? "yes" : "no"}</Badge>
        <Badge tone={revision.hasReleaseNotes ? "green" : "amber"}>Release notes: {revision.hasReleaseNotes ? "yes" : "no"}</Badge>
        <Badge tone={revision.openChanges ? "amber" : "slate"}>Open changes: {revision.openChanges}</Badge>
        <Badge tone={revision.unverifiedChanges ? "orange" : "slate"}>Unverified: {revision.unverifiedChanges}</Badge>
      </div>
      {onOpen && (
        <button onClick={onOpen} className="mt-2 text-xs font-medium text-greenhouse-700 hover:underline">Open Revision Manager →</button>
      )}
    </Card>
  );
}
