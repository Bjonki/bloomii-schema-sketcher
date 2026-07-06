import { useState } from "react";
import { Plus, Activity } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Select, TextInput } from "@/components/ui";
import {
  AREA_STATUS_LABEL,
  CHECKLIST_ITEM_STATUSES,
  CHECKLIST_ITEM_STATUS_LABEL,
  CHECKLIST_ITEM_STATUS_TONE,
  CHECKLIST_PRIORITIES,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  REGION_LABEL,
  RELEVANCE_LABEL,
  RELEVANCE_TONE,
  checklistForArea,
  type ChecklistItemStatus,
  type CompliancePriority,
} from "@/lib/compliance";

export function ComplianceChecklist() {
  const areas = useProjectStore((s) => s.complianceAreas);
  const checklist = useProjectStore((s) => s.complianceChecklist);
  const addItem = useProjectStore((s) => s.addComplianceChecklistItem);
  const updateItem = useProjectStore((s) => s.updateComplianceChecklistItem);
  const removeItem = useProjectStore((s) => s.removeComplianceChecklistItem);
  const [showAll, setShowAll] = useState(true);

  const visibleAreas = showAll ? areas : areas.filter((a) => a.relevance !== "not_relevant_current_scope");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Grouped by compliance area. Statuses and evidence are awareness notes, not conformity claims.</p>
        <Button onClick={() => setShowAll((v) => !v)}>{showAll ? "Hide out-of-scope areas" : "Show all areas"}</Button>
      </div>

      {visibleAreas.map((area) => {
        const items = checklistForArea(checklist, area.id);
        return (
          <div key={area.id} className="rounded-xl border border-greenhouse-100 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-greenhouse-50 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-semibold text-greenhouse-800">{area.name}</span>
                <Badge tone="slate">{REGION_LABEL[area.region]}</Badge>
                <Badge tone={RELEVANCE_TONE[area.relevance]}>{RELEVANCE_LABEL[area.relevance]}</Badge>
                <span className="text-[11px] text-slate-400">{AREA_STATUS_LABEL[area.status]}</span>
              </div>
              <Button onClick={() => addItem(area.id)}><Plus size={12} /> Item</Button>
            </div>
            <div className="divide-y divide-greenhouse-50">
              {items.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">No checklist items.</p>}
              {items.map((it) => (
                <div key={it.id} className="px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-800">{it.title}</span>
                        <Badge tone={PRIORITY_TONE[it.priority]}>{PRIORITY_LABEL[it.priority]}</Badge>
                        <Badge tone={CHECKLIST_ITEM_STATUS_TONE[it.status]}>{CHECKLIST_ITEM_STATUS_LABEL[it.status]}</Badge>
                      </div>
                      {it.description && <div className="text-[11px] text-slate-500">{it.description}</div>}
                      {it.relatedArtifacts.length > 0 && <div className="mt-0.5 text-[10px] text-slate-400">Related: {it.relatedArtifacts.join(", ")}</div>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <div className="w-32">
                        <Select value={it.status} onChange={(v) => updateItem(it.id, { status: v as ChecklistItemStatus })} options={CHECKLIST_ITEM_STATUSES.map((x) => ({ value: x, label: CHECKLIST_ITEM_STATUS_LABEL[x] }))} />
                      </div>
                      <Button variant="danger" onClick={() => removeItem(it.id)} title="Remove"><Activity size={12} /></Button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-end gap-2">
                    <label className="block w-40">
                      <span className="mb-0.5 block text-[10px] text-slate-400">Priority</span>
                      <Select value={it.priority} onChange={(v) => updateItem(it.id, { priority: v as CompliancePriority })} options={CHECKLIST_PRIORITIES.map((x) => ({ value: x, label: PRIORITY_LABEL[x] }))} />
                    </label>
                    <label className="block flex-1">
                      <span className="mb-0.5 block text-[10px] text-slate-400">Evidence / notes</span>
                      <TextInput value={it.evidence} onChange={(e) => updateItem(it.id, { evidence: e.target.value })} placeholder="e.g. supplier declaration link, decision reference" />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
