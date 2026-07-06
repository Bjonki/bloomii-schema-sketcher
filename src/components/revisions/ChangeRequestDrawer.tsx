import { X, Trash2 } from "lucide-react";
import { Badge, Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import {
  AFFECTED_ARTIFACT_TYPES,
  ARTIFACT_TYPE_LABEL,
  CHANGE_REASONS,
  CHANGE_REASON_LABEL,
  CHANGE_STATUSES,
  CHANGE_STATUS_LABEL,
  CHANGE_TYPES,
  CHANGE_TYPE_LABEL,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_LABEL,
  type AffectedArtifactType,
  type HardwareChange,
} from "@/lib/revisions";

export function ChangeRequestDrawer({
  change,
  revisionCode,
  onUpdate,
  onRemove,
  onClose,
}: {
  change: HardwareChange;
  revisionCode: string;
  onUpdate: (patch: Partial<HardwareChange>) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const toggleArtifact = (a: AffectedArtifactType) => {
    const set = new Set(change.affectedArtifactTypes);
    set.has(a) ? set.delete(a) : set.add(a);
    onUpdate({ affectedArtifactTypes: [...set] });
  };

  const csv = (value: string) => value.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div>
            <div className="font-mono text-[11px] text-slate-400">{change.changeCode} · {revisionCode}</div>
            <h2 className="text-base font-bold text-greenhouse-800">Change request</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <Field label="Title">
            <TextInput value={change.title} onChange={(e) => onUpdate({ title: e.target.value })} />
          </Field>
          <Field label="Description">
            <TextArea rows={3} value={change.description} onChange={(e) => onUpdate({ description: e.target.value })} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Change type">
              <Select value={change.changeType} onChange={(v) => onUpdate({ changeType: v as HardwareChange["changeType"] })} options={CHANGE_TYPES.map((t) => ({ value: t, label: CHANGE_TYPE_LABEL[t] }))} />
            </Field>
            <Field label="Reason">
              <Select value={change.reason} onChange={(v) => onUpdate({ reason: v as HardwareChange["reason"] })} options={CHANGE_REASONS.map((r) => ({ value: r, label: CHANGE_REASON_LABEL[r] }))} />
            </Field>
            <Field label="Status">
              <Select value={change.status} onChange={(v) => onUpdate({ status: v as HardwareChange["status"] })} options={CHANGE_STATUSES.map((s) => ({ value: s, label: CHANGE_STATUS_LABEL[s] }))} />
            </Field>
            <Field label="Verification status">
              <Select value={change.verificationStatus} onChange={(v) => onUpdate({ verificationStatus: v as HardwareChange["verificationStatus"] })} options={VERIFICATION_STATUSES.map((s) => ({ value: s, label: VERIFICATION_STATUS_LABEL[s] }))} />
            </Field>
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">Affected artifacts</span>
            <div className="flex flex-wrap gap-1.5">
              {AFFECTED_ARTIFACT_TYPES.map((a) => (
                <button
                  key={a}
                  onClick={() => toggleArtifact(a)}
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    change.affectedArtifactTypes.includes(a) ? "border-greenhouse-500 bg-greenhouse-500 text-white" : "border-greenhouse-100 bg-white text-slate-500 hover:bg-greenhouse-50"
                  }`}
                >
                  {ARTIFACT_TYPE_LABEL[a]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Before">
              <TextArea rows={2} value={change.beforeSummary} onChange={(e) => onUpdate({ beforeSummary: e.target.value })} />
            </Field>
            <Field label="After">
              <TextArea rows={2} value={change.afterSummary} onChange={(e) => onUpdate({ afterSummary: e.target.value })} />
            </Field>
            <Field label="Risk reduced">
              <TextInput value={change.riskReduced} onChange={(e) => onUpdate({ riskReduced: e.target.value })} />
            </Field>
            <Field label="Risk introduced">
              <TextInput value={change.riskIntroduced} onChange={(e) => onUpdate({ riskIntroduced: e.target.value })} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Requirements affected (comma-separated)">
              <TextInput value={change.requirementsAffected.join(", ")} onChange={(e) => onUpdate({ requirementsAffected: csv(e.target.value) })} />
            </Field>
            <Field label="Tests affected (comma-separated)">
              <TextInput value={change.testsAffected.join(", ")} onChange={(e) => onUpdate({ testsAffected: csv(e.target.value) })} />
            </Field>
          </div>

          <Field label="Verification method">
            <TextInput value={change.verificationMethod} onChange={(e) => onUpdate({ verificationMethod: e.target.value })} placeholder="e.g. re-run tc_p_3v3 on the new regulator" />
          </Field>
          <Field label="Expert feedback ids (comma-separated)">
            <TextInput value={change.expertFeedbackIds.join(", ")} onChange={(e) => onUpdate({ expertFeedbackIds: csv(e.target.value) })} />
          </Field>
          <Field label="Notes">
            <TextArea rows={2} value={change.notes} onChange={(e) => onUpdate({ notes: e.target.value })} />
          </Field>

          {change.critical && <Badge tone="red">Flagged critical by the diff engine</Badge>}

          <div className="border-t border-greenhouse-100 pt-3">
            <Button variant="danger" onClick={onRemove}><Trash2 size={14} /> Delete change request</Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
