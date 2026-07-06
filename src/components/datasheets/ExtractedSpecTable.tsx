import { Check, X, FileText } from "lucide-react";
import { Badge, Button, Select, type Tone } from "@/components/ui";
import {
  VERIFICATION_LABELS,
  type Confidence,
  type ExtractedField,
  type VerificationStatus,
} from "@/lib/datasheets";

const CONFIDENCE_TONE: Record<Confidence, Tone> = { low: "amber", medium: "blue", high: "green" };
const VERIFY_TONE: Record<VerificationStatus, Tone> = {
  extracted_unverified: "amber",
  user_verified: "green",
  expert_verified: "green",
  rejected: "slate",
};

const VERIFY_OPTIONS: { value: VerificationStatus; label: string }[] = (
  Object.keys(VERIFICATION_LABELS) as VerificationStatus[]
).map((v) => ({ value: v, label: VERIFICATION_LABELS[v] }));

/**
 * Editable table of extracted fields. Each field cites a source page and starts
 * unverified. The user verifies/rejects per field; only verified fields apply.
 */
export function ExtractedSpecTable({
  fields,
  onSetStatus,
}: {
  fields: ExtractedField[];
  onSetStatus: (fieldId: string, status: VerificationStatus) => void;
}) {
  if (fields.length === 0) {
    return <p className="text-sm text-slate-500">No fields extracted. Try re-running extraction or check the document.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-greenhouse-100 text-slate-500">
            <th className="py-1.5 pr-3">Field</th>
            <th className="py-1.5 pr-3">Value</th>
            <th className="py-1.5 pr-3">Category</th>
            <th className="py-1.5 pr-3">Source</th>
            <th className="py-1.5 pr-3">Conf.</th>
            <th className="py-1.5 pr-3">Verification</th>
            <th className="py-1.5 pr-3"></th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.id} className="border-b border-greenhouse-50 align-top">
              <td className="py-2 pr-3 font-medium text-slate-700">{f.name}</td>
              <td className="py-2 pr-3 text-slate-700">
                {f.value}
                {f.unit ? <span className="text-slate-400"> {f.unit}</span> : null}
                {f.notes && <span className="mt-0.5 block text-[10px] text-amber-600">{f.notes}</span>}
              </td>
              <td className="py-2 pr-3 text-slate-500">{f.category}</td>
              <td className="py-2 pr-3 text-slate-400">
                <span className="flex items-center gap-1">
                  <FileText size={11} />
                  {f.sourcePage != null ? `p.${f.sourcePage}` : "—"}
                </span>
                {f.sourceText && <span title={f.sourceText} className="mt-0.5 block max-w-[220px] truncate text-[10px] text-slate-400">“{f.sourceText}”</span>}
              </td>
              <td className="py-2 pr-3"><Badge tone={CONFIDENCE_TONE[f.confidence]}>{f.confidence}</Badge></td>
              <td className="py-2 pr-3">
                <div className="flex flex-col gap-1">
                  <Badge tone={VERIFY_TONE[f.verificationStatus]}>{VERIFICATION_LABELS[f.verificationStatus]}</Badge>
                  <Select value={f.verificationStatus} onChange={(v) => onSetStatus(f.id, v as VerificationStatus)} options={VERIFY_OPTIONS} className="text-[11px]" />
                </div>
              </td>
              <td className="py-2 pr-3">
                <div className="flex items-center gap-1">
                  <Button variant="primary" onClick={() => onSetStatus(f.id, "user_verified")} title="Verify" disabled={f.verificationStatus === "user_verified"}>
                    <Check size={12} />
                  </Button>
                  <Button variant="danger" onClick={() => onSetStatus(f.id, "rejected")} title="Reject" disabled={f.verificationStatus === "rejected"}>
                    <X size={12} />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
