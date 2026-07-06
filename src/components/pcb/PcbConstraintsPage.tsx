import { useMemo, useState } from "react";
import {
  ListChecks,
  AlertOctagon,
  UserCheck,
  Link2Off,
  RotateCcw,
  Download,
  Copy,
  Check,
  X,
  TriangleAlert,
  Ruler,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  CATEGORY_LABEL,
  ENCLOSURE_LABEL,
  PRIORITY_LABEL,
  SIDE_LABEL,
  STATUS_LABEL,
  constraintsLinkedToUnmapped,
  exportPcbConstraintsCsv,
  exportPcbConstraintsMarkdown,
  summarizePcbConstraints,
  validatePcbConstraints,
  type EnclosureConcept,
  type PcbConstraint,
  type PcbConstraintCategory,
  type PcbConstraintStatus,
  type PcbSide,
} from "@/lib/pcb";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, Card, Field, PanelHeader, Select, TextArea, TextInput } from "@/components/ui";
import { PcbConstraintCard } from "./PcbConstraintCard";
import { PcbZoneMap } from "./PcbZoneMap";
import { PcbConstraintChecklist } from "./PcbConstraintChecklist";

type Tab = "constraints" | "board" | "checklist";

const SIDE_OPTIONS = (["top", "bottom", "left", "right", "unknown"] as PcbSide[]).map((s) => ({ value: s, label: SIDE_LABEL[s] }));
const ENCLOSURE_OPTIONS = (["hanging", "shelf", "wall_frame", "unknown"] as EnclosureConcept[]).map((s) => ({ value: s, label: ENCLOSURE_LABEL[s] }));
const STATUS_OPTIONS = (["open", "accepted", "rejected", "needs_expert_review"] as PcbConstraintStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }));

function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-none text-slate-800">{value}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{label}</div>
        </div>
      </div>
    </Card>
  );
}

function ConstraintDrawer({ constraint, onClose }: { constraint: PcbConstraint; onClose: () => void }) {
  const project = useProjectStore((s) => s.project);
  const update = useProjectStore((s) => s.updatePcbConstraint);
  const blocks = constraint.appliesToBlockIds.map((id) => project.blocks.find((b) => b.id === id)?.name ?? id);
  const applies = [...blocks, ...constraint.appliesToNets];

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-l border-greenhouse-100 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-greenhouse-100 p-4">
        <div>
          <h2 className="text-base font-bold text-greenhouse-800">{constraint.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge tone="slate">{CATEGORY_LABEL[constraint.category]}</Badge>
            <Badge tone="blue">{PRIORITY_LABEL[constraint.priority]}</Badge>
            <Badge tone="orange">{constraint.severity}</Badge>
          </div>
        </div>
        <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm text-slate-600">
        <p>{constraint.description}</p>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Applies to</div>
          <div className="text-xs">{applies.length ? applies.join(", ") : "Whole board"}</div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Why it matters</div>
          <p className="text-xs">{constraint.rationale}</p>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Implementation guidance</div>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs">
            {constraint.implementationGuidance.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Verification</div>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs">
            {constraint.verificationMethod.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </div>
        <Field label="Status">
          <Select value={constraint.status} onChange={(v) => update(constraint.id, { status: v as PcbConstraintStatus })} options={STATUS_OPTIONS} />
        </Field>
        <Field label="Notes">
          <TextArea rows={3} value={constraint.notes} onChange={(e) => update(constraint.id, { notes: e.target.value })} />
        </Field>
      </div>
      <div className="border-t border-greenhouse-100 p-3">
        <Button onClick={onClose} variant="primary">
          Done
        </Button>
      </div>
    </aside>
  );
}

export function PcbConstraintsPage() {
  const project = useProjectStore((s) => s.project);
  const constraints = useProjectStore((s) => s.pcbConstraints);
  const board = useProjectStore((s) => s.pcbBoard);
  const library = useProjectStore((s) => s.componentLibrary);
  const mappings = useProjectStore((s) => s.componentMappings);
  const updateBoard = useProjectStore((s) => s.updatePcbBoard);
  const reset = useProjectStore((s) => s.resetPcbConstraints);

  const [tab, setTab] = useState<Tab>("constraints");
  const [openId, setOpenId] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<string>("all");
  const [prioFilter, setPrioFilter] = useState<Set<PcbConstraint["priority"]>>(new Set());
  const [statusFilter, setStatusFilter] = useState<Set<PcbConstraintStatus>>(new Set());
  const [copied, setCopied] = useState("");
  const [status, setStatus] = useState("");

  const summary = useMemo(() => summarizePcbConstraints(constraints, library, mappings), [constraints, library, mappings]);
  const issues = useMemo(() => validatePcbConstraints(constraints, board), [constraints, board]);
  const unmappedIds = useMemo(
    () => new Set(constraintsLinkedToUnmapped(constraints, library, mappings).map((c) => c.id)),
    [constraints, library, mappings],
  );

  const categories = useMemo(() => {
    const set = new Set(constraints.map((c) => c.category));
    return [...set].sort();
  }, [constraints]);

  const filtered = constraints.filter((c) => {
    if (catFilter !== "all" && c.category !== catFilter) return false;
    if (prioFilter.size && !prioFilter.has(c.priority)) return false;
    if (statusFilter.size && !statusFilter.has(c.status)) return false;
    return true;
  });

  const openConstraint = constraints.find((c) => c.id === openId) ?? null;

  const download = (kind: "md" | "csv") => {
    const content = kind === "md" ? exportPcbConstraintsMarkdown(project, constraints, board) : exportPcbConstraintsCsv(project, constraints);
    const file = makeFilename(project, kind === "md" ? "bloomii_pcb_layout_constraints" : "bloomii_pcb_constraints", kind === "md" ? "md" : "csv");
    downloadTextFile(file, content, kind === "md" ? "text/markdown" : "text/csv");
    setStatus(`Downloaded ${file}.`);
  };
  const copy = async (kind: "md" | "csv") => {
    const content = kind === "md" ? exportPcbConstraintsMarkdown(project, constraints, board) : exportPcbConstraintsCsv(project, constraints);
    if (await copyToClipboard(content)) {
      setCopied(kind);
      setTimeout(() => setCopied(""), 1500);
    }
  };

  const togglePrio = (p: PcbConstraint["priority"]) => {
    const next = new Set(prioFilter);
    next.has(p) ? next.delete(p) : next.add(p);
    setPrioFilter(next);
  };
  const toggleStatus = (s: PcbConstraintStatus) => {
    const next = new Set(statusFilter);
    next.has(s) ? next.delete(s) : next.add(s);
    setStatusFilter(next);
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "constraints", label: "Constraints" },
    { id: "board", label: "Board & Zone Map" },
    { id: "checklist", label: "Review Checklist" },
  ];

  return (
    <div>
      <PanelHeader
        title="PCB Constraints"
        description="Generate clear PCB layout constraints + a visual zone guide for a PCB designer. Not an autorouter and not a substitute for PCB expertise."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => download("md")}>
              <Download size={13} /> Constraints .md
            </Button>
            <Button onClick={() => copy("md")}>
              {copied === "md" ? <Check size={13} /> : <Copy size={13} />} Copy .md
            </Button>
            <Button onClick={() => download("csv")}>
              <Download size={13} /> CSV
            </Button>
            <Button onClick={reset} title="Restore default constraints + board">
              <RotateCcw size={13} /> Reset
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <SummaryCard icon={<ListChecks size={17} className="text-red-600" />} tone="bg-red-100" label="Must constraints open" value={String(summary.mustOpen)} />
        <SummaryCard icon={<AlertOctagon size={17} className="text-orange-600" />} tone="bg-orange-100" label="Critical constraints" value={String(summary.critical)} />
        <SummaryCard icon={<UserCheck size={17} className="text-violet-600" />} tone="bg-violet-100" label="Need expert review" value={String(summary.needsExpertReview)} />
        <SummaryCard icon={<Link2Off size={17} className="text-amber-600" />} tone="bg-amber-100" label="Linked to unmapped parts" value={String(summary.linkedToUnmapped)} />
      </div>

      {issues.length > 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <div>
            <strong>Constraint completeness warnings:</strong>
            <ul className="mt-0.5 list-disc pl-5">
              {issues.map((i) => (
                <li key={i.id}>
                  {i.message} <span className="text-amber-600">{i.recommendation}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "constraints" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={catFilter}
              onChange={setCatFilter}
              className="w-auto"
              options={[{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c, label: CATEGORY_LABEL[c as PcbConstraintCategory] }))]}
            />
            <div className="flex items-center gap-1">
              {(["must", "should", "could"] as PcbConstraint["priority"][]).map((p) => (
                <button
                  key={p}
                  onClick={() => togglePrio(p)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${prioFilter.has(p) ? "border-greenhouse-500 bg-greenhouse-600 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  onClick={() => toggleStatus(s.value)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusFilter.has(s.value) ? "border-greenhouse-500 bg-greenhouse-600 text-white" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${openConstraint ? "xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]" : ""}`}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filtered.map((c) => (
                <PcbConstraintCard key={c.id} constraint={c} project={project} selected={openId === c.id} unmapped={unmappedIds.has(c.id)} onOpen={() => setOpenId(c.id)} />
              ))}
              {filtered.length === 0 && <p className="text-sm text-slate-400">No constraints match the active filters.</p>}
            </div>
            {openConstraint && (
              <div className="xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)]">
                <ConstraintDrawer constraint={openConstraint} onClose={() => setOpenId(null)} />
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "board" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
              <Ruler size={15} /> Board & enclosure concept
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Board width (mm)">
                <TextInput type="number" value={board.widthMm} onChange={(e) => updateBoard({ widthMm: Number(e.target.value) || 0 })} />
              </Field>
              <Field label="Board height (mm)">
                <TextInput type="number" value={board.heightMm} onChange={(e) => updateBoard({ heightMm: Number(e.target.value) || 0 })} />
              </Field>
              <Field label="Enclosure concept">
                <Select value={board.enclosureConcept} onChange={(v) => updateBoard({ enclosureConcept: v as EnclosureConcept })} options={ENCLOSURE_OPTIONS} />
              </Field>
              <Field label="USB port side">
                <Select value={board.usbPortSide} onChange={(v) => updateBoard({ usbPortSide: v as PcbSide })} options={SIDE_OPTIONS} />
              </Field>
              <Field label="Soil cable exit side">
                <Select value={board.soilCableExitSide} onChange={(v) => updateBoard({ soilCableExitSide: v as PcbSide })} options={SIDE_OPTIONS} />
              </Field>
              <Field label="Antenna edge side">
                <Select value={board.antennaEdgeSide} onChange={(v) => updateBoard({ antennaEdgeSide: v as PcbSide })} options={SIDE_OPTIONS} />
              </Field>
              <Field label="Sensor exposure side">
                <Select value={board.sensorExposureSide} onChange={(v) => updateBoard({ sensorExposureSide: v as PcbSide })} options={SIDE_OPTIONS} />
              </Field>
              <Field label="Debug access side">
                <Select value={board.debugAccessSide} onChange={(v) => updateBoard({ debugAccessSide: v as PcbSide })} options={SIDE_OPTIONS} />
              </Field>
            </div>
          </Card>
          <PcbZoneMap />
        </div>
      )}

      {tab === "checklist" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PcbConstraintChecklist />
          <PcbZoneMap />
        </div>
      )}
    </div>
  );
}
