import { useState } from "react";
import { X, FlaskConical, Ruler, GitBranch, ShieldCheck, Check, Link2 } from "lucide-react";
import { Badge, Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import {
  CRITICALITY_LABEL,
  CRITICALITY_TONE,
  DETECTION_GUIDANCE,
  FMEA_DUE_STAGES,
  FMEA_DUE_STAGE_LABEL,
  FMEA_SUBSYSTEMS,
  MITIGATION_STATUSES,
  MITIGATION_STATUS_LABEL,
  OCCURRENCE_GUIDANCE,
  SEVERITY_GUIDANCE,
  SUBSYSTEM_LABEL,
  rpnCellClass,
  type FmeaItem,
  type GuidanceRow,
} from "@/lib/fmea";

const SCORE_OPTIONS = Array.from({ length: 10 }, (_, n) => ({ value: String(n + 1), label: String(n + 1) }));

function guidanceFor(rows: GuidanceRow[], score: number): string {
  return rows.reduce((best, r) => (score >= r.score ? r.label : best), rows[0].label);
}

function LinesEditor({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  return (
    <Field label={`${label} (one per line)`}>
      <TextArea rows={3} value={values.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} />
    </Field>
  );
}

export function FmeaItemDrawer({
  item,
  requirementOptions,
  onUpdate,
  onCreateTest,
  onCreatePcb,
  onCreateChange,
  onLinkRequirement,
  onSetStatus,
  onClose,
}: {
  item: FmeaItem;
  requirementOptions: { value: string; label: string }[];
  onUpdate: (patch: Partial<FmeaItem>) => void;
  onCreateTest: () => string;
  onCreatePcb: () => string;
  onCreateChange: () => string;
  onLinkRequirement: (requirementId: string) => void;
  onSetStatus: (status: FmeaItem["mitigationStatus"]) => void;
  onClose: () => void;
}) {
  const [msg, setMsg] = useState("");
  const [reqToLink, setReqToLink] = useState("");

  const score = (label: "severity" | "occurrence" | "detection") => (
    <Field label={label[0].toUpperCase() + label.slice(1)}>
      <Select value={String(item[label])} onChange={(v) => onUpdate({ [label]: parseInt(v, 10) } as Partial<FmeaItem>)} options={SCORE_OPTIONS} />
    </Field>
  );

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-greenhouse-100 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-greenhouse-100 bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="font-mono text-[11px] text-slate-400">{item.fmeaCode}</div>
            <h2 className="text-base font-bold text-greenhouse-800">{item.failureMode}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${rpnCellClass(item.rpn)}`}>RPN {item.rpn}</span>
              <Badge tone={CRITICALITY_TONE[item.criticality]}>{CRITICALITY_LABEL[item.criticality]}</Badge>
              <Badge tone="slate">{SUBSYSTEM_LABEL[item.subsystem]}</Badge>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="space-y-4 px-5 py-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Subsystem">
              <Select value={item.subsystem} onChange={(v) => onUpdate({ subsystem: v as FmeaItem["subsystem"] })} options={FMEA_SUBSYSTEMS.map((s) => ({ value: s, label: SUBSYSTEM_LABEL[s] }))} />
            </Field>
            <Field label="Due stage">
              <Select value={item.dueStage} onChange={(v) => onUpdate({ dueStage: v as FmeaItem["dueStage"] })} options={FMEA_DUE_STAGES.map((s) => ({ value: s, label: FMEA_DUE_STAGE_LABEL[s] }))} />
            </Field>
          </div>

          <Field label="Function"><TextInput value={item.function} onChange={(e) => onUpdate({ function: e.target.value })} /></Field>
          <Field label="Failure mode"><TextInput value={item.failureMode} onChange={(e) => onUpdate({ failureMode: e.target.value })} /></Field>
          <Field label="Effect"><TextArea rows={2} value={item.effect} onChange={(e) => onUpdate({ effect: e.target.value })} /></Field>

          <section className="rounded-lg border border-greenhouse-100 p-3">
            <div className="grid grid-cols-3 gap-3">
              {score("severity")}
              {score("occurrence")}
              {score("detection")}
            </div>
            <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
              <div>S {item.severity}: {guidanceFor(SEVERITY_GUIDANCE, item.severity)}</div>
              <div>O {item.occurrence}: {guidanceFor(OCCURRENCE_GUIDANCE, item.occurrence)}</div>
              <div>D {item.detection}: {guidanceFor(DETECTION_GUIDANCE, item.detection)}</div>
            </div>
            <div className="mt-2 text-xs font-semibold text-slate-700">RPN = S × O × D = {item.rpn} → {CRITICALITY_LABEL[item.criticality]}</div>
          </section>

          <LinesEditor label="Potential causes" values={item.potentialCauses} onChange={(v) => onUpdate({ potentialCauses: v })} />
          <Field label="Current controls"><TextArea rows={2} value={item.currentControls} onChange={(e) => onUpdate({ currentControls: e.target.value })} /></Field>
          <LinesEditor label="Recommended mitigations" values={item.recommendedMitigations} onChange={(v) => onUpdate({ recommendedMitigations: v })} />

          <Field label="Mitigation status">
            <Select value={item.mitigationStatus} onChange={(v) => onSetStatus(v as FmeaItem["mitigationStatus"])} options={MITIGATION_STATUSES.map((s) => ({ value: s, label: MITIGATION_STATUS_LABEL[s] }))} />
          </Field>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</h3>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="primary" onClick={() => setMsg(onCreateTest() ? "Created + linked a risk-based test case." : "Could not create test.")}><FlaskConical size={13} /> Create test case</Button>
              <Button onClick={() => setMsg(onCreatePcb() ? "Created + linked a PCB constraint." : "Could not create constraint.")}><Ruler size={13} /> Create PCB constraint</Button>
              <Button onClick={() => setMsg(onCreateChange() ? "Created + linked a revision change." : "Could not create change.")}><GitBranch size={13} /> Create revision change</Button>
              <Button onClick={() => onSetStatus("implemented")}><Check size={13} /> Mark implemented</Button>
              <Button onClick={() => onSetStatus("verified")}><ShieldCheck size={13} /> Mark verified</Button>
              <Button variant="amber" onClick={() => onSetStatus("accepted_risk")}>Accept risk</Button>
            </div>
            <div className="mt-2 flex items-end gap-2">
              <div className="flex-1">
                <Field label="Link a requirement">
                  <Select value={reqToLink} onChange={setReqToLink} options={[{ value: "", label: "Select requirement…" }, ...requirementOptions]} />
                </Field>
              </div>
              <Button onClick={() => { if (reqToLink) { onLinkRequirement(reqToLink); setMsg("Linked requirement."); setReqToLink(""); } }}><Link2 size={13} /> Link</Button>
            </div>
            {msg && <p className="mt-1.5 text-[11px] text-greenhouse-700">{msg}</p>}
          </section>

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Linked artifacts</h3>
            <div className="space-y-1.5">
              {[
                { label: "Requirements", ids: item.linkedRequirementIds },
                { label: "Blocks", ids: item.linkedBlockIds },
                { label: "Components", ids: item.linkedComponentIds },
                { label: "PCB constraints", ids: item.linkedPcbConstraintIds },
                { label: "Tests", ids: item.linkedTestCaseIds },
                { label: "Revisions", ids: item.linkedRevisionIds },
                { label: "Expert feedback", ids: item.linkedExpertFeedbackIds },
              ].filter((l) => l.ids.length > 0).map((l) => (
                <div key={l.label}>
                  <div className="text-[11px] font-medium text-slate-500">{l.label}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {l.ids.map((id) => <span key={id} className="rounded-md border border-greenhouse-100 bg-greenhouse-50 px-1.5 py-0.5 text-[10px] text-greenhouse-800">{id}</span>)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <Field label="Verification evidence"><TextArea rows={2} value={item.verificationEvidence} onChange={(e) => onUpdate({ verificationEvidence: e.target.value })} /></Field>
          <Field label="Notes"><TextArea rows={2} value={item.notes} onChange={(e) => onUpdate({ notes: e.target.value })} /></Field>
        </div>
      </aside>
    </div>
  );
}
