import { useMemo, useState } from "react";
import { RotateCcw, TriangleAlert, ChevronDown, ChevronRight } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import type { EdaComponentMapping, EdaMappingConfidence } from "@/lib/eda";
import { CONFIDENCE_ORDER } from "@/lib/eda";
import { Badge, Button, Field, PanelHeader, Select, TextInput, type Tone } from "@/components/ui";

const CONFIDENCE_TONE: Record<EdaMappingConfidence, Tone> = {
  unmapped: "red",
  low: "orange",
  medium: "amber",
  high: "blue",
  verified: "green",
};

const CONFIDENCE_OPTIONS = CONFIDENCE_ORDER.map((c) => ({ value: c, label: c }));

function MappingRow({ mapping, blockName }: { mapping: EdaComponentMapping; blockName: string }) {
  const update = useProjectStore((s) => s.updateEdaMapping);
  const [open, setOpen] = useState(false);

  const set = (patch: Partial<EdaComponentMapping>) => update(mapping.id, patch);

  return (
    <div className="rounded-xl border border-greenhouse-100 bg-white shadow-card">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
      >
        {open ? <ChevronDown size={15} className="shrink-0 text-slate-400" /> : <ChevronRight size={15} className="shrink-0 text-slate-400" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-700">{mapping.role}</span>
            <Badge tone="slate">{blockName}</Badge>
            {mapping.componentId && <Badge tone="slate">{mapping.componentId}</Badge>}
            {mapping.exactPartRequired && <Badge tone="violet">exact part required</Badge>}
          </div>
          <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
            {mapping.kicadSymbol} · {mapping.kicadFootprint}
          </div>
        </div>
        <Badge tone={CONFIDENCE_TONE[mapping.mappingConfidence]}>{mapping.mappingConfidence}</Badge>
      </button>

      {open && (
        <div className="space-y-3 border-t border-greenhouse-100 px-3 py-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Candidate part">
              <TextInput value={mapping.candidatePart} onChange={(e) => set({ candidatePart: e.target.value })} />
            </Field>
            <Field label="Mapping confidence">
              <Select value={mapping.mappingConfidence} onChange={(v) => set({ mappingConfidence: v as EdaMappingConfidence })} options={CONFIDENCE_OPTIONS} />
            </Field>
            <Field label="KiCad symbol" hint="Lib:Part (e.g. RF_Module:ESP32-WROOM-32)">
              <TextInput value={mapping.kicadSymbol} onChange={(e) => set({ kicadSymbol: e.target.value })} />
            </Field>
            <Field label="KiCad footprint">
              <TextInput value={mapping.kicadFootprint} onChange={(e) => set({ kicadFootprint: e.target.value })} />
            </Field>
            <Field label="SKiDL library">
              <TextInput value={mapping.skidlLibrary} onChange={(e) => set({ skidlLibrary: e.target.value })} />
            </Field>
            <Field label="SKiDL part name">
              <TextInput value={mapping.skidlPartName} onChange={(e) => set({ skidlPartName: e.target.value })} />
            </Field>
            <Field label="Datasheet URL">
              <TextInput value={mapping.datasheetUrl ?? ""} onChange={(e) => set({ datasheetUrl: e.target.value })} />
            </Field>
            <Field label="Supplier">
              <TextInput value={mapping.supplier ?? ""} onChange={(e) => set({ supplier: e.target.value })} />
            </Field>
            <Field label="Lifecycle status" hint="e.g. active, NRND, EOL">
              <TextInput value={mapping.lifecycleStatus ?? ""} onChange={(e) => set({ lifecycleStatus: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <TextInput value={mapping.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          {mapping.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <TriangleAlert size={13} /> Warnings
              </div>
              <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-amber-800">
                {mapping.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Component mapping editor — map every component to KiCad + SKiDL parts. */
export function ComponentMappingPanel({ embedded = false }: { embedded?: boolean }) {
  const project = useProjectStore((s) => s.project);
  const mappings = useProjectStore((s) => s.edaMappings);
  const resetEdaMappings = useProjectStore((s) => s.resetEdaMappings);

  const blockName = useMemo(() => {
    const map = new Map(project.blocks.map((b) => [b.id, b.name]));
    return (id: string) => map.get(id) ?? id;
  }, [project.blocks]);

  const counts = useMemo(() => {
    const c: Record<EdaMappingConfidence, number> = { unmapped: 0, low: 0, medium: 0, high: 0, verified: 0 };
    for (const m of mappings) c[m.mappingConfidence] += 1;
    return c;
  }, [mappings]);

  const list = (
    <div className="space-y-2">
      {mappings.map((m) => (
        <MappingRow key={m.id} mapping={m} blockName={blockName(m.blockId)} />
      ))}
    </div>
  );

  const badges = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="red">{counts.unmapped} unmapped</Badge>
      <Badge tone="orange">{counts.low} low</Badge>
      <Badge tone="amber">{counts.medium} medium</Badge>
      <Badge tone="blue">{counts.high} high</Badge>
      <Badge tone="green">{counts.verified} verified</Badge>
      <Button onClick={resetEdaMappings} title="Restore default candidate mappings">
        <RotateCcw size={13} /> Reset mappings
      </Button>
    </div>
  );

  if (embedded) {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-greenhouse-800">Component mapping</h2>
          {badges}
        </div>
        {list}
      </div>
    );
  }

  return (
    <div>
      <PanelHeader
        title="Component Mapping"
        description="Map each component to KiCad symbols/footprints and SKiDL library/part names. Candidate placeholders only — confirm every mapping before manufacture."
        actions={badges}
      />
      {list}
    </div>
  );
}
