import { useEffect, useMemo, useState } from "react";
import {
  GitBranch,
  Plus,
  Camera,
  RotateCcw,
  Download,
  History,
  GitCompareArrows,
  FileText,
  ClipboardCheck,
  Ban,
  AlertOctagon,
  Check,
  X,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, PanelHeader, SectionCard, Select, TextInput } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  REVISION_DISCLAIMER,
  REVISION_STATUS_LABEL,
  REVISION_TYPES,
  REVISION_TYPE_LABEL,
  changesForRevision,
  currentRevision,
  evaluateAllGates,
  exportChangeLogCsv,
  exportExpertFeedbackResponseLog,
  exportManufacturingRevisionNotes,
  exportRevisionHistoryMarkdown,
  summarizeRevisions,
  type CreateRevisionInput,
  type ReadinessCheckItem,
  type ReadinessGateResult,
  type RevisionDeps,
  type RevisionType,
} from "@/lib/revisions";
import { RevisionTimeline } from "./RevisionTimeline";
import { REVISION_STATUS_TONE } from "./RevisionCard";
import { ChangeLogTable } from "./ChangeLogTable";
import { RevisionDiffView } from "./RevisionDiffView";
import { ReleaseNotesPanel } from "./ReleaseNotesPanel";
import { ChangeRequestDrawer } from "./ChangeRequestDrawer";

type Tab = "overview" | "changes" | "compare" | "release_notes";

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: "overview", label: "Timeline & readiness", icon: <History size={14} /> },
  { key: "changes", label: "Change log", icon: <ClipboardCheck size={14} /> },
  { key: "compare", label: "Compare", icon: <GitCompareArrows size={14} /> },
  { key: "release_notes", label: "Release notes", icon: <FileText size={14} /> },
];

function GateCheckItem({ item }: { item: ReadinessCheckItem }) {
  return (
    <li className="flex items-start gap-2 text-xs">
      <span className={`mt-0.5 ${item.passed ? "text-greenhouse-600" : "text-red-500"}`}>{item.passed ? <Check size={13} /> : <X size={13} />}</span>
      <span className="text-slate-700">{item.label} <span className="text-slate-400">— {item.detail}</span></span>
    </li>
  );
}

function GateCard({ gate, canSet, onApprove }: { gate: ReadinessGateResult; canSet: boolean; onApprove: () => void }) {
  return (
    <Card className="p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800">{gate.label}</span>
        <Badge tone={gate.canApprove ? "green" : "amber"}>{gate.canApprove ? "Ready" : "Not ready"}</Badge>
      </div>
      <ul className="space-y-1">
        {gate.items.map((i) => (
          <GateCheckItem key={i.id} item={i} />
        ))}
      </ul>
      {gate.canApprove && canSet && (
        <div className="mt-2.5">
          <Button variant="primary" onClick={onApprove}>Mark {REVISION_STATUS_LABEL[gate.gate]}</Button>
        </div>
      )}
    </Card>
  );
}

export function RevisionsPage() {
  const project = useProjectStore((s) => s.project);
  const componentLibrary = useProjectStore((s) => s.componentLibrary);
  const componentMappings = useProjectStore((s) => s.componentMappings);
  const pcbConstraints = useProjectStore((s) => s.pcbConstraints);
  const pcbBoard = useProjectStore((s) => s.pcbBoard);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const testPlan = useProjectStore((s) => s.testPlan);
  const pilotPack = useProjectStore((s) => s.pilotPack);
  const requirements = useProjectStore((s) => s.traceabilityRequirements);
  const traceabilityLinks = useProjectStore((s) => s.traceabilityLinks);

  const revisions = useProjectStore((s) => s.revisions);
  const hardwareChanges = useProjectStore((s) => s.hardwareChanges);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);

  const createRevision = useProjectStore((s) => s.createRevision);
  const snapshotCurrentRevision = useProjectStore((s) => s.snapshotCurrentRevision);
  const setRevisionStatus = useProjectStore((s) => s.setRevisionStatus);
  const updateRevision = useProjectStore((s) => s.updateRevision);
  const setCurrentRevision = useProjectStore((s) => s.setCurrentRevision);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const updateChange = useProjectStore((s) => s.updateChange);
  const removeChange = useProjectStore((s) => s.removeChange);
  const restoreRevisionSnapshot = useProjectStore((s) => s.restoreRevisionSnapshot);
  const resetRevisions = useProjectStore((s) => s.resetRevisions);

  const [tab, setTab] = useState<Tab>("overview");
  const [selectedId, setSelectedId] = useState<string>(currentRevisionId);
  const [openChangeId, setOpenChangeId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState<{ revisionCode: string; name: string; revisionType: RevisionType }>({ revisionCode: "", name: "", revisionType: "pcb_revision" });

  const deps: RevisionDeps = useMemo(
    () => ({ project, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig, telemetryContract, testPlan, pilotPack, requirements, traceabilityLinks }),
    [project, componentLibrary, componentMappings, pcbConstraints, pcbBoard, firmwareConfig, telemetryContract, testPlan, pilotPack, requirements, traceabilityLinks],
  );

  const current = currentRevision(revisions, currentRevisionId);

  // Snapshot the current revision once, so timeline/diff/gates work out of the box.
  useEffect(() => {
    if (current && !current.snapshot) snapshotCurrentRevision();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = revisions.find((r) => r.id === selectedId) ?? current;
  const summary = useMemo(() => summarizeRevisions(revisions, hardwareChanges), [revisions, hardwareChanges]);
  const gates = useMemo(() => (selected ? evaluateAllGates(deps, selected, hardwareChanges) : []), [deps, selected, hardwareChanges]);

  const selectedChanges = selected ? changesForRevision(hardwareChanges, selected.id) : [];
  const openChange = openChangeId ? hardwareChanges.find((c) => c.id === openChangeId) ?? null : null;
  const openChanges = hardwareChanges.filter((c) => c.status === "proposed" || c.status === "accepted");
  const unverified = hardwareChanges.filter((c) => c.status === "implemented" && (c.verificationStatus === "not_verified" || c.verificationStatus === "failed"));

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatus(`Downloaded ${base}.${ext}`);
  };

  const submitCreate = () => {
    if (!draft.revisionCode.trim() || !draft.name.trim()) {
      setStatus("Enter a revision code and name.");
      return;
    }
    const input: CreateRevisionInput = { revisionCode: draft.revisionCode.trim(), name: draft.name.trim(), revisionType: draft.revisionType, parentRevisionId: currentRevisionId };
    createRevision(input);
    setShowCreate(false);
    setDraft({ revisionCode: "", name: "", revisionType: "pcb_revision" });
    setStatus(`Created ${input.revisionCode}.`);
  };

  const restore = (id: string) => {
    const rev = revisions.find((r) => r.id === id);
    if (!rev?.snapshot) {
      setStatus("That revision has no snapshot to restore.");
      return;
    }
    if (window.confirm(`Restore the snapshot from ${rev.revisionCode} into the current project? This overwrites the live design (subsystems that are summary-only are not restored).`)) {
      restoreRevisionSnapshot(id);
      setStatus(`Restored ${rev.revisionCode} into the live project.`);
    }
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Revisions"
        description="Track hardware revisions, design changes, rationale and release readiness from module prototype to pilot candidate."
        actions={
          <>
            <Button variant="primary" onClick={() => setShowCreate((v) => !v)}><Plus size={14} /> New revision</Button>
            <Button onClick={() => { snapshotCurrentRevision(); setStatus("Snapshotted the current design."); }}><Camera size={14} /> Snapshot current</Button>
            <Button onClick={resetRevisions} variant="amber"><RotateCcw size={14} /> Reset</Button>
          </>
        }
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <GitBranch size={14} className="mt-0.5 shrink-0" />
        <span>{REVISION_DISCLAIMER}</span>
      </div>

      {showCreate && (
        <SectionCard title="Create revision from current design">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-32">
              <span className="mb-1 block text-xs font-medium text-slate-600">Code</span>
              <TextInput value={draft.revisionCode} onChange={(e) => setDraft({ ...draft, revisionCode: e.target.value })} placeholder="REV-0.3" />
            </div>
            <div className="min-w-[180px] flex-1">
              <span className="mb-1 block text-xs font-medium text-slate-600">Name</span>
              <TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="First PCB Bring-Up" />
            </div>
            <div className="w-56">
              <span className="mb-1 block text-xs font-medium text-slate-600">Type</span>
              <Select value={draft.revisionType} onChange={(v) => setDraft({ ...draft, revisionType: v as RevisionType })} options={REVISION_TYPES.map((t) => ({ value: t, label: REVISION_TYPE_LABEL[t] }))} />
            </div>
            <Button variant="primary" onClick={submitCreate}>Create</Button>
          </div>
        </SectionCard>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Card className="p-3">
          <div className="text-[11px] text-slate-500">Current revision</div>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="font-mono text-sm font-bold text-slate-800">{current?.revisionCode ?? "—"}</span>
            {current && <Badge tone={REVISION_STATUS_TONE[current.status]}>{REVISION_STATUS_LABEL[current.status]}</Badge>}
          </div>
        </Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Revisions</div><div className="mt-0.5 text-lg font-bold text-slate-800">{summary.total}</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Open changes</div><div className={`mt-0.5 text-lg font-bold ${summary.openChanges ? "text-amber-600" : "text-slate-800"}`}>{summary.openChanges}</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Unverified changes</div><div className={`mt-0.5 text-lg font-bold ${summary.unverifiedChanges ? "text-red-600" : "text-slate-800"}`}>{summary.unverifiedChanges}</div></Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <SectionCard title="Revision timeline" description="Planned ladder — current highlighted.">
            <RevisionTimeline revisions={revisions} changes={hardwareChanges} currentRevisionId={currentRevisionId} onSelect={setSelectedId} />
          </SectionCard>

          <div className="space-y-4">
            {selected && (
              <SectionCard
                title={`${selected.revisionCode} — ${selected.name}`}
                description={REVISION_TYPE_LABEL[selected.revisionType]}
                actions={
                  <div className="flex flex-wrap gap-1.5">
                    <Select
                      value={selected.status}
                      onChange={(v) => setRevisionStatus(selected.id, v as ReadinessGateResult["gate"])}
                      options={Object.entries(REVISION_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
                    />
                    {selected.id !== currentRevisionId && <Button onClick={() => setCurrentRevision(selected.id)}>Set current</Button>}
                  </div>
                }
              >
                <div className="mb-3 flex flex-wrap gap-1.5">
                  <Button onClick={() => setRevisionStatus(selected.id, "deprecated")} variant="amber"><Ban size={13} /> Deprecate</Button>
                  <Button onClick={() => setRevisionStatus(selected.id, "blocked")} variant="danger"><AlertOctagon size={13} /> Block</Button>
                  <Button onClick={() => restore(selected.id)}><RotateCcw size={13} /> Restore snapshot</Button>
                  <Button onClick={() => addChangeRequest(selected.id)}><Plus size={13} /> Add change</Button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {gates.map((g) => (
                    <GateCard key={g.gate} gate={g} canSet={selected.id === currentRevisionId} onApprove={() => setRevisionStatus(selected.id, g.gate)} />
                  ))}
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      )}

      {tab === "changes" && (
        <div className="space-y-4">
          <SectionCard
            title={`Change log — ${selected?.revisionCode ?? ""}`}
            description={`${selectedChanges.length} change(s) on this revision`}
            actions={<Button variant="primary" onClick={() => selected && addChangeRequest(selected.id)}><Plus size={13} /> Add change</Button>}
          >
            <ChangeLogTable changes={selectedChanges} onSelect={setOpenChangeId} />
          </SectionCard>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <SectionCard title="Open change requests" description={`${openChanges.length} proposed/accepted`}>
              {openChanges.length === 0 ? <p className="text-sm text-slate-400">No open change requests.</p> : (
                <ul className="space-y-1">
                  {openChanges.map((c) => (
                    <li key={c.id}><button onClick={() => setOpenChangeId(c.id)} className="text-sm text-greenhouse-700 hover:underline">{c.changeCode} — {c.title}</button></li>
                  ))}
                </ul>
              )}
            </SectionCard>
            <SectionCard title="Unverified changes" description={`${unverified.length} implemented but not verified`}>
              {unverified.length === 0 ? <p className="text-sm text-slate-400">No unverified changes.</p> : (
                <ul className="space-y-1">
                  {unverified.map((c) => (
                    <li key={c.id}><button onClick={() => setOpenChangeId(c.id)} className="text-sm text-red-600 hover:underline">{c.changeCode} — {c.title}</button></li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {tab === "compare" && (
        <SectionCard title="Compare revisions" description="Diff two snapshotted revisions and review the impact.">
          <RevisionDiffView revisions={revisions} project={project} />
        </SectionCard>
      )}

      {tab === "release_notes" && selected && (
        <SectionCard title={`Release notes — ${selected.revisionCode}`} description="Auto-generated from this revision's changes + readiness gates.">
          <ReleaseNotesPanel revision={selected} changes={hardwareChanges} gates={gates} project={project} onUpdateRevision={(patch) => updateRevision(selected.id, patch)} />
        </SectionCard>
      )}

      {/* Exports */}
      <SectionCard title="Exports" description="Deterministic revision + change-control artifacts.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("hardware_revision_history", "md", exportRevisionHistoryMarkdown(revisions, hardwareChanges), "text/markdown")}><Download size={14} /> hardware_revision_history.md</Button>
          <Button onClick={() => download("hardware_change_log", "csv", exportChangeLogCsv(hardwareChanges), "text/csv")}><Download size={14} /> hardware_change_log.csv</Button>
          <Button onClick={() => download("expert_feedback_response_log", "md", exportExpertFeedbackResponseLog(revisions, hardwareChanges), "text/markdown")}><Download size={14} /> expert_feedback_response_log.md</Button>
          <Button onClick={() => download("manufacturing_revision_notes", "md", exportManufacturingRevisionNotes(revisions, hardwareChanges), "text/markdown")}><Download size={14} /> manufacturing_revision_notes.md</Button>
        </div>
        {status && <p className="mt-2 text-xs text-greenhouse-700">{status}</p>}
      </SectionCard>

      {openChange && selected && (
        <ChangeRequestDrawer
          change={openChange}
          revisionCode={revisions.find((r) => r.id === openChange.revisionId)?.revisionCode ?? ""}
          onUpdate={(patch) => updateChange(openChange.id, patch)}
          onRemove={() => { removeChange(openChange.id); setOpenChangeId(null); }}
          onClose={() => setOpenChangeId(null)}
        />
      )}
    </div>
  );
}
