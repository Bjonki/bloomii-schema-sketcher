import { X, ExternalLink, CheckCircle2, Circle } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import type { ComponentLibraryEntry, ComponentMapping, ComponentSelectionStatus } from "@/lib/components";
import { entryById, isConcreteFootprint } from "@/lib/components";
import { Badge, Button, Field, Select, TextArea, TextInput } from "@/components/ui";
import { ConfidenceBadge, MaturityBadge, PartRiskBadge, SelectionStatusBadge } from "./PartRiskBadge";

const STATUS_OPTIONS: { value: ComponentSelectionStatus; label: string }[] = [
  { value: "candidate", label: "Candidate" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "selected", label: "Selected" },
  { value: "rejected", label: "Rejected" },
  { value: "unknown", label: "Unknown" },
];

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</div>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

function EntryDetail({ entry }: { entry: ComponentLibraryEntry }) {
  const updateComponentEntry = useProjectStore((s) => s.updateComponentEntry);
  return (
    <div className="space-y-3 rounded-lg border border-greenhouse-100 bg-greenhouse-50/40 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-semibold text-slate-700">{entry.displayName}</span>
        <MaturityBadge maturity={entry.maturity} />
        <PartRiskBadge risk={entry.riskLevel} />
        <SelectionStatusBadge status={entry.selectionStatus} />
        {entry.exactPartRequiredBeforePcb && <Badge tone="violet">exact part required</Badge>}
      </div>
      <p className="text-xs text-slate-600">{entry.genericDescription}</p>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="text-xs">
          <span className="text-slate-400">Manufacturer / family:</span> {entry.manufacturer} · {entry.partFamily}
        </div>
        <div className="text-xs">
          <span className="text-slate-400">Interface:</span> {entry.interfaceType}
        </div>
        <div className="text-xs">
          <span className="text-slate-400">Voltage:</span> {entry.voltageRange}
        </div>
        <div className="text-xs">
          <span className="text-slate-400">Packages:</span> {entry.packageOptions.join(", ") || "—"}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="text-xs">
          <span className="text-slate-400">KiCad symbol:</span> <code className="font-mono">{entry.kicadSymbolCandidates[0] ?? "—"}</code>
        </div>
        <div className="text-xs">
          <span className="text-slate-400">KiCad footprint:</span>{" "}
          <code className={`font-mono ${isConcreteFootprint(entry.kicadFootprintCandidates[0] ?? "") ? "" : "text-orange-600"}`}>
            {entry.kicadFootprintCandidates[0] ?? "—"}
          </code>
        </div>
        <div className="text-xs">
          <span className="text-slate-400">SKiDL:</span>{" "}
          <code className="font-mono">
            {(entry.skidlLibraryCandidates[0] ?? "—")}:{(entry.skidlPartCandidates[0] ?? "—")}
          </code>
        </div>
        {entry.datasheetUrl && (
          <a href={entry.datasheetUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-greenhouse-700 hover:underline">
            <ExternalLink size={12} /> Datasheet / family
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <List title="Pros" items={entry.pros} />
        <List title="Cons" items={entry.cons} />
        <List title="Validation tests" items={entry.validationTests} />
        <List title="Environmental concerns" items={entry.environmentalConcerns} />
        <List title="Layout implications" items={entry.layoutImplications} />
        <List title="Firmware implications" items={entry.firmwareImplications} />
        <List title="BOM implications" items={entry.bomImplications} />
        <List title="Key specs" items={entry.keySpecs} />
      </div>

      {entry.supplierNotes && (
        <p className="text-[11px] text-slate-500">
          <span className="font-semibold">Supplier notes:</span> {entry.supplierNotes}
        </p>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label="Selection status">
          <Select value={entry.selectionStatus} onChange={(v) => updateComponentEntry(entry.id, { selectionStatus: v as ComponentSelectionStatus })} options={STATUS_OPTIONS} />
        </Field>
        <Field label="Selection notes">
          <TextInput value={entry.selectionNotes} onChange={(e) => updateComponentEntry(entry.id, { selectionNotes: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

/** Detail drawer: choose a candidate, set status, add manual part + notes. */
export function ComponentMapper({ mapping, blockName, onClose }: { mapping: ComponentMapping; blockName: string; onClose: () => void }) {
  const library = useProjectStore((s) => s.componentLibrary);
  const select = useProjectStore((s) => s.selectComponentForBlock);
  const updateMapping = useProjectStore((s) => s.updateComponentMapping);

  const candidates = mapping.candidateEntryIds.map((id) => entryById(library, id)).filter(Boolean) as ComponentLibraryEntry[];
  const selectedEntry = entryById(library, mapping.selectedEntryId);

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-l border-greenhouse-100 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-greenhouse-100 p-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-base font-bold text-greenhouse-800">{mapping.componentRole}</h2>
            <Badge tone="slate">{blockName}</Badge>
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <ConfidenceBadge confidence={mapping.mappingConfidence} />
          </div>
        </div>
        <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Candidates</div>
          {candidates.length === 0 ? (
            <p className="text-xs text-slate-400">No library candidates — use the manual override below.</p>
          ) : (
            <div className="space-y-1.5">
              {candidates.map((c) => {
                const chosen = mapping.selectedEntryId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => select(mapping.blockId, chosen ? undefined : c.id)}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      chosen ? "border-greenhouse-400 bg-greenhouse-50" : "border-greenhouse-100 hover:bg-greenhouse-50"
                    }`}
                  >
                    {chosen ? <CheckCircle2 size={15} className="shrink-0 text-greenhouse-600" /> : <Circle size={15} className="shrink-0 text-slate-300" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-700">{c.displayName}</span>
                      <span className="block truncate text-[11px] text-slate-400">{c.candidatePartNumber}</span>
                    </span>
                    <MaturityBadge maturity={c.maturity} />
                    <PartRiskBadge risk={c.riskLevel} />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectedEntry && <EntryDetail entry={selectedEntry} />}

        <Field label="Manual override part" hint="Use when no library candidate fits (free text).">
          <TextInput value={mapping.manualOverride ?? ""} onChange={(e) => updateMapping(mapping.blockId, { manualOverride: e.target.value })} placeholder="e.g. custom regulator part number" />
        </Field>

        <Field label="Mapping notes">
          <TextArea rows={3} value={mapping.notes} onChange={(e) => updateMapping(mapping.blockId, { notes: e.target.value })} />
        </Field>

        {mapping.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <div className="mb-1 text-xs font-semibold text-amber-800">Warnings</div>
            <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-amber-800">
              {mapping.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {mapping.openQuestions.length > 0 && (
          <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
            <div className="mb-1 text-xs font-semibold text-sky-800">Open questions</div>
            <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-sky-800">
              {mapping.openQuestions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="border-t border-greenhouse-100 p-3">
        <Button onClick={onClose} variant="primary">
          Done
        </Button>
      </div>
    </aside>
  );
}
