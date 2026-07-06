import { ExternalLink } from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { Badge, Card, Th } from "@/components/ui";
import { NODE_TYPE_LABEL, nodeTypeTone } from "@/lib/graph";
import {
  ARTIFACT_SECTION,
  IMPACT_TYPE_LABEL,
  SEVERITY_TONE,
  type AffectedArtifact,
} from "@/lib/impact";

export function AffectedArtifactTable({ artifacts, onOpenGraph }: { artifacts: AffectedArtifact[]; onOpenGraph?: (nodeId: string) => void }) {
  const setSection = useProjectStore((s) => s.setSection);
  if (artifacts.length === 0) return <Card className="p-6"><p className="text-center text-sm text-greenhouse-600">No affected artifacts found in the captured relationships.</p></Card>;
  return (
    <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
      <table className="w-full min-w-[860px] border-collapse text-sm">
        <thead><tr className="border-b border-greenhouse-100"><Th>Artifact</Th><Th>Type</Th><Th>Impact</Th><Th>Severity</Th><Th>Reason</Th><Th>Suggested action</Th><Th></Th></tr></thead>
        <tbody>
          {artifacts.map((a) => (
            <tr key={a.nodeId} className="border-b border-greenhouse-50 align-top">
              <td className="py-2 pl-3 pr-3 text-xs font-medium text-slate-700">{a.title}</td>
              <td className="py-2 pr-3"><Badge tone={nodeTypeTone(a.artifactType)}>{NODE_TYPE_LABEL[a.artifactType]}</Badge></td>
              <td className="py-2 pr-3 text-[11px] text-slate-600">{IMPACT_TYPE_LABEL[a.impactType]}</td>
              <td className="py-2 pr-3"><Badge tone={SEVERITY_TONE[a.severity]}>{a.severity}</Badge></td>
              <td className="py-2 pr-3 text-[11px] text-slate-500">{a.reason}</td>
              <td className="py-2 pr-3 text-[11px] text-slate-500">{a.suggestedAction}</td>
              <td className="py-2 pr-3">
                <div className="flex gap-1">
                  <button onClick={() => setSection(ARTIFACT_SECTION[a.artifactType] as Section)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-greenhouse-700" title="Open module"><ExternalLink size={13} /></button>
                  {onOpenGraph && <button onClick={() => onOpenGraph(a.nodeId)} className="rounded p-1 text-[10px] text-greenhouse-700 hover:underline" title="Open in graph">graph</button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
