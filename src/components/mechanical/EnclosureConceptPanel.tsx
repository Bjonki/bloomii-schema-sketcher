import { useProjectStore } from "@/store/useProjectStore";
import { Card, Field, NumField, Select, TextArea, TextInput } from "@/components/ui";
import {
  CONCEPT_STAGES,
  CONCEPT_STAGE_LABEL,
  IP_TARGETS,
  IP_TARGET_LABEL,
  MOUNTING_STYLES,
  MOUNTING_STYLE_LABEL,
  SIDES,
  SIDE_LABEL,
  type ConceptStage,
  type EnclosureConcept,
  type IpTarget,
  type MountingStyle,
  type Side,
} from "@/lib/mechanical";

function SideSelect({ label, value, onChange }: { label: string; value: Side; onChange: (v: Side) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <Select value={value} onChange={(v) => onChange(v as Side)} options={SIDES.map((s) => ({ value: s, label: SIDE_LABEL[s] }))} />
    </label>
  );
}

export function EnclosureConceptPanel() {
  const concept = useProjectStore((s) => s.enclosureConcept);
  const update = useProjectStore((s) => s.updateEnclosureConcept);
  const set = (patch: Partial<EnclosureConcept>) => update(patch);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Concept</h3>
        <Field label="Name"><TextInput value={concept.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Concept stage</span>
            <Select value={concept.conceptStage} onChange={(v) => set({ conceptStage: v as ConceptStage })} options={CONCEPT_STAGES.map((s) => ({ value: s, label: CONCEPT_STAGE_LABEL[s] }))} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Mounting style</span>
            <Select value={concept.mountingStyle} onChange={(v) => set({ mountingStyle: v as MountingStyle })} options={MOUNTING_STYLES.map((s) => ({ value: s, label: MOUNTING_STYLE_LABEL[s] }))} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">IP target (intent)</span>
            <Select value={concept.ipTarget} onChange={(v) => set({ ipTarget: v as IpTarget })} options={IP_TARGETS.map((s) => ({ value: s, label: IP_TARGET_LABEL[s] }))} />
          </label>
          <Field label="Label location"><TextInput value={concept.labelLocation} onChange={(e) => set({ labelLocation: e.target.value })} /></Field>
        </div>
        <Field label="Material assumption"><TextArea rows={2} value={concept.materialAssumption} onChange={(e) => set({ materialAssumption: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="Board width" unit="mm" value={concept.dimensions.widthMm} onChange={(v) => set({ dimensions: { ...concept.dimensions, widthMm: v } })} />
          <NumField label="Board height" unit="mm" value={concept.dimensions.heightMm} onChange={(v) => set({ dimensions: { ...concept.dimensions, heightMm: v } })} />
          <NumField label="Board depth" unit="mm" value={concept.dimensions.depthMm} onChange={(v) => set({ dimensions: { ...concept.dimensions, depthMm: v } })} />
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-greenhouse-800">Board edges &amp; access</h3>
        <div className="grid grid-cols-2 gap-3">
          <SideSelect label="USB side" value={concept.usbSide} onChange={(v) => set({ usbSide: v })} />
          <SideSelect label="Soil cable exit side" value={concept.soilCableExitSide} onChange={(v) => set({ soilCableExitSide: v })} />
          <SideSelect label="Antenna side" value={concept.antennaSide} onChange={(v) => set({ antennaSide: v })} />
          <SideSelect label="Sensor exposure side" value={concept.sensorExposureSide} onChange={(v) => set({ sensorExposureSide: v })} />
          <SideSelect label="Debug access side" value={concept.debugAccessSide} onChange={(v) => set({ debugAccessSide: v })} />
        </div>
        <Field label="Board mounting"><TextArea rows={2} value={concept.boardMounting} onChange={(e) => set({ boardMounting: e.target.value })} /></Field>
        <Field label="Debug access plan"><TextArea rows={2} value={concept.debugAccessPlan} onChange={(e) => set({ debugAccessPlan: e.target.value })} /></Field>
        <Field label="Serviceability notes"><TextArea rows={2} value={concept.serviceabilityNotes} onChange={(e) => set({ serviceabilityNotes: e.target.value })} /></Field>
        <Field label="Notes"><TextArea rows={2} value={concept.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      </Card>
    </div>
  );
}
