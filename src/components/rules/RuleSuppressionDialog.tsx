import { useState } from "react";
import { X } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import {
  SUPPRESSION_EXPIRY_STAGES,
  newSuppression,
  type RuleResult,
  type SuppressionExpiryStage,
} from "@/lib/rules";

const EXPIRY_LABEL: Record<SuppressionExpiryStage, string> = {
  expert_review: "Until expert review",
  pcb_prep: "Until PCB prep",
  pcb_manufacture: "Until PCB manufacture",
  bringup: "Until bring-up",
  greenhouse_test: "Until greenhouse test",
  pilot: "Until pilot",
  never: "Never expires",
};

export function RuleSuppressionDialog({ result, currentRevisionId, onClose }: { result: RuleResult; currentRevisionId: string; onClose: () => void }) {
  const addRuleSuppression = useProjectStore((s) => s.addRuleSuppression);
  const [reason, setReason] = useState("");
  const [acceptedBy, setAcceptedBy] = useState("");
  const [expiresAtStage, setExpiresAtStage] = useState<SuppressionExpiryStage>("pcb_prep");
  const [scopeToRevision, setScopeToRevision] = useState(true);
  const [notes, setNotes] = useState("");

  const submit = () => {
    if (!reason.trim()) return;
    addRuleSuppression(newSuppression({
      ruleId: result.ruleId,
      affectedNodeIds: result.affectedNodeIds,
      reason: reason.trim(),
      acceptedBy: acceptedBy.trim(),
      appliesToRevisionId: scopeToRevision ? currentRevisionId : "",
      expiresAtStage,
      notes: notes.trim(),
    }));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-greenhouse-100 bg-white p-5 shadow-xl">
        <div className="mb-2 flex items-start justify-between">
          <div>
            <h3 className="text-base font-bold text-greenhouse-800">Suppress rule</h3>
            <p className="text-xs text-slate-500">{result.ruleCode} — {result.title}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={16} /></button>
        </div>
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">Suppression records an accepted, time-boxed decision. It does not delete the issue and appears in exports.</p>
        <div className="space-y-2.5">
          <Field label="Reason (required)"><TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this acceptable for now?" /></Field>
          <Field label="Accepted by"><TextInput value={acceptedBy} onChange={(e) => setAcceptedBy(e.target.value)} placeholder="e.g. founder / lead engineer" /></Field>
          <Field label="Expires at stage"><Select value={expiresAtStage} onChange={(v) => setExpiresAtStage(v as SuppressionExpiryStage)} options={SUPPRESSION_EXPIRY_STAGES.map((s) => ({ value: s, label: EXPIRY_LABEL[s] }))} /></Field>
          <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="accent-greenhouse-600" checked={scopeToRevision} onChange={(e) => setScopeToRevision(e.target.checked)} /> Scope to the current revision only</label>
          <Field label="Notes"><TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!reason.trim()}>Suppress</Button>
        </div>
      </div>
    </div>
  );
}
