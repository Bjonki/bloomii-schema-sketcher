import { useState } from "react";
import { X, Check, Play } from "lucide-react";
import { Badge, Button, Field, Select, TextArea } from "@/components/ui";
import {
  ACTION_PRIORITY_LABEL,
  ACTION_STATUS_LABEL,
  ACTION_TYPE_LABEL,
  CATEGORY_LABEL,
  DUE_STAGE_LABEL,
  FEEDBACK_CATEGORIES,
  FEEDBACK_SEVERITIES,
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  FEEDBACK_TYPE_LABEL,
  SEVERITY_LABEL,
  VERIFICATION_STATUSES,
  type ExpertAction,
  type ExpertFeedbackItem,
} from "@/lib/expertReview";
import { SEVERITY_TONE } from "./FeedbackItemCard";

export function FeedbackClassificationPanel({
  item,
  actions,
  onUpdate,
  onApply,
  onSetStatus,
  onClose,
}: {
  item: ExpertFeedbackItem;
  actions: ExpertAction[];
  onUpdate: (patch: Partial<ExpertFeedbackItem>) => void;
  onApply: (actionId: string) => string;
  onSetStatus: (status: ExpertFeedbackItem["status"], decision?: string) => void;
  onClose: () => void;
}) {
  const [applyMsg, setApplyMsg] = useState("");

  const links: { label: string; ids: string[] }[] = [
    { label: "Blocks", ids: item.relatedBlockIds },
    { label: "Components", ids: item.relatedComponentIds },
    { label: "Requirements", ids: item.relatedRequirementIds },
    { label: "PCB constraints", ids: item.relatedPcbConstraintIds },
    { label: "Firmware", ids: item.relatedFirmwareModuleIds },
    { label: "Telemetry", ids: item.relatedTelemetryFieldIds },
    { label: "Tests", ids: item.relatedTestCaseIds },
    { label: "Risks", ids: item.relatedRiskIds },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-slate-400">{item.feedbackCode}</div>
            <h2 className="text-base font-bold text-greenhouse-800">{item.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge tone={SEVERITY_TONE[item.severity]}>{SEVERITY_LABEL[item.severity]}</Badge>
              <Badge tone="slate">{CATEGORY_LABEL[item.category]}</Badge>
              <Badge tone="slate">{FEEDBACK_TYPE_LABEL[item.feedbackType]}</Badge>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm">
          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Original comment</h3>
            <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">{item.rawText}</p>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <Select value={item.category} onChange={(v) => onUpdate({ category: v as ExpertFeedbackItem["category"] })} options={FEEDBACK_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
            </Field>
            <Field label="Severity">
              <Select value={item.severity} onChange={(v) => onUpdate({ severity: v as ExpertFeedbackItem["severity"] })} options={FEEDBACK_SEVERITIES.map((s) => ({ value: s, label: SEVERITY_LABEL[s] }))} />
            </Field>
            <Field label="Type">
              <Select value={item.feedbackType} onChange={(v) => onUpdate({ feedbackType: v as ExpertFeedbackItem["feedbackType"] })} options={FEEDBACK_TYPES.map((t) => ({ value: t, label: FEEDBACK_TYPE_LABEL[t] }))} />
            </Field>
            <Field label="Status">
              <Select value={item.status} onChange={(v) => onSetStatus(v as ExpertFeedbackItem["status"])} options={FEEDBACK_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, " ") }))} />
            </Field>
          </div>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Founder decision</h3>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <Button variant="primary" onClick={() => onSetStatus("accepted")}>Accept</Button>
              <Button variant="danger" onClick={() => onSetStatus("rejected", item.founderDecision)}>Reject</Button>
              <Button onClick={() => onSetStatus("deferred")}>Defer</Button>
              <Button onClick={() => onSetStatus("needs_clarification")}>Needs clarification</Button>
              <Button onClick={() => onSetStatus("implemented")}>Mark implemented</Button>
              <Button onClick={() => onSetStatus("verified")}>Mark verified</Button>
            </div>
            <TextArea rows={2} value={item.founderDecision} onChange={(e) => onUpdate({ founderDecision: e.target.value })} placeholder="Decision / rationale (required when rejecting)" />
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Proposed actions</h3>
            <p className="mb-2 text-[11px] text-slate-400">Applying an action creates the linked artifact + a change request on the current revision. You confirm each one.</p>
            {actions.length === 0 ? (
              <p className="text-xs text-slate-400">No proposed actions.</p>
            ) : (
              <ul className="space-y-1.5">
                {actions.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-greenhouse-100 px-2.5 py-1.5">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-700">{ACTION_TYPE_LABEL[a.actionType]}</div>
                      <div className="text-[10px] text-slate-400">{ACTION_PRIORITY_LABEL[a.priority]} · {DUE_STAGE_LABEL[a.dueStage]} · {ACTION_STATUS_LABEL[a.status]}{a.linkedChangeId ? " · change linked" : ""}</div>
                    </div>
                    {a.status === "done" ? (
                      <span className="flex items-center gap-1 text-[11px] text-greenhouse-600"><Check size={13} /> Done</span>
                    ) : (
                      <Button variant="primary" onClick={() => setApplyMsg(onApply(a.id))}><Play size={12} /> Apply</Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {applyMsg && <p className="mt-1.5 text-[11px] text-greenhouse-700">{applyMsg}</p>}
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Linked artifacts</h3>
            <div className="space-y-1.5">
              {links.filter((l) => l.ids.length > 0).map((l) => (
                <div key={l.label}>
                  <div className="text-[11px] font-medium text-slate-500">{l.label}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {l.ids.map((id) => (
                      <span key={id} className="rounded-md border border-greenhouse-100 bg-greenhouse-50 px-1.5 py-0.5 text-[10px] text-greenhouse-800">{id}</span>
                    ))}
                  </div>
                </div>
              ))}
              {links.every((l) => l.ids.length === 0) && <p className="text-xs text-slate-400">No links suggested.</p>}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Verification method">
              <TextArea rows={2} value={item.verificationMethod} onChange={(e) => onUpdate({ verificationMethod: e.target.value })} />
            </Field>
            <Field label="Verification status">
              <Select value={item.verificationStatus} onChange={(v) => onUpdate({ verificationStatus: v as ExpertFeedbackItem["verificationStatus"] })} options={VERIFICATION_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, " ") }))} />
            </Field>
          </div>

          <Field label="Resolution notes">
            <TextArea rows={2} value={item.resolutionNotes} onChange={(e) => onUpdate({ resolutionNotes: e.target.value })} />
          </Field>
        </div>
      </aside>
    </div>
  );
}
