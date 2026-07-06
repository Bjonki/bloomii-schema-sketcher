import { Badge, Th, type Tone } from "@/components/ui";
import {
  ARTIFACT_TYPE_LABEL,
  CHANGE_REASON_LABEL,
  CHANGE_STATUS_LABEL,
  CHANGE_TYPE_LABEL,
  VERIFICATION_STATUS_LABEL,
  type ChangeStatus,
  type HardwareChange,
  type VerificationStatus,
} from "@/lib/revisions";

const STATUS_TONE: Record<ChangeStatus, Tone> = {
  proposed: "amber",
  accepted: "blue",
  implemented: "violet",
  verified: "green",
  rejected: "slate",
  deferred: "slate",
};

const VERIFY_TONE: Record<VerificationStatus, Tone> = {
  not_verified: "amber",
  reviewed: "blue",
  tested: "blue",
  passed: "green",
  failed: "red",
  not_required: "slate",
};

export function ChangeLogTable({ changes, onSelect }: { changes: HardwareChange[]; onSelect: (id: string) => void }) {
  if (changes.length === 0) {
    return <p className="rounded-lg border border-greenhouse-100 bg-greenhouse-50 px-3 py-6 text-center text-sm text-slate-500">No change requests logged yet. Add one to start tracking design changes.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
      <table className="w-full min-w-[900px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-greenhouse-100">
            <Th>Code</Th>
            <Th>Title</Th>
            <Th>Type</Th>
            <Th>Reason</Th>
            <Th>Affected</Th>
            <Th>Risk reduced</Th>
            <Th>Risk introduced</Th>
            <Th>Verification</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c) => (
            <tr key={c.id} onClick={() => onSelect(c.id)} className="cursor-pointer border-b border-greenhouse-50 transition-colors hover:bg-greenhouse-50">
              <td className="whitespace-nowrap py-2 pl-3 pr-3 font-mono text-[11px] text-slate-500">{c.changeCode}</td>
              <td className="max-w-[220px] truncate py-2 pr-3 text-slate-700" title={c.title}>{c.title}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{CHANGE_TYPE_LABEL[c.changeType]}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500">{CHANGE_REASON_LABEL[c.reason]}</td>
              <td className="max-w-[160px] truncate py-2 pr-3 text-xs text-slate-500">{c.affectedArtifactTypes.map((a) => ARTIFACT_TYPE_LABEL[a]).join(", ") || "—"}</td>
              <td className="max-w-[140px] truncate py-2 pr-3 text-xs text-greenhouse-700" title={c.riskReduced}>{c.riskReduced || "—"}</td>
              <td className="max-w-[140px] truncate py-2 pr-3 text-xs text-red-600" title={c.riskIntroduced}>{c.riskIntroduced || "—"}</td>
              <td className="py-2 pr-3"><Badge tone={VERIFY_TONE[c.verificationStatus]}>{VERIFICATION_STATUS_LABEL[c.verificationStatus]}</Badge></td>
              <td className="py-2 pr-3"><Badge tone={STATUS_TONE[c.status]}>{CHANGE_STATUS_LABEL[c.status]}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
