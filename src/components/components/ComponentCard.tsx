import { AlertTriangle, ChevronRight, CircleDot } from "lucide-react";
import type { ComponentLibraryEntry, ComponentMapping } from "@/lib/components";
import { entryById } from "@/lib/components";
import { Badge } from "@/components/ui";
import { ConfidenceBadge, MaturityBadge, PartRiskBadge } from "./PartRiskBadge";

/** Compact card summarising one block → component mapping. */
export function ComponentCard({
  mapping,
  library,
  blockName,
  selected,
  onOpen,
}: {
  mapping: ComponentMapping;
  library: ComponentLibraryEntry[];
  blockName: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const entry = entryById(library, mapping.selectedEntryId);
  const chosen = entry?.displayName ?? (mapping.manualOverride?.trim() ? `${mapping.manualOverride} (manual)` : null);
  const exactRequired = mapping.candidateEntryIds.some((id) => entryById(library, id)?.exactPartRequiredBeforePcb);

  return (
    <button
      onClick={onOpen}
      className={`w-full rounded-xl border bg-white p-3 text-left shadow-card transition-colors ${
        selected ? "border-greenhouse-400 ring-2 ring-greenhouse-100" : "border-greenhouse-100 hover:border-greenhouse-300"
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold text-slate-700">{mapping.componentRole}</span>
            <Badge tone="slate">{blockName}</Badge>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <CircleDot size={12} className={chosen ? "text-greenhouse-500" : "text-orange-400"} />
            {chosen ? <span className="truncate">{chosen}</span> : <span className="italic text-orange-500">Unmapped</span>}
          </div>
        </div>
        <ChevronRight size={16} className="mt-0.5 shrink-0 text-slate-300" />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <ConfidenceBadge confidence={mapping.mappingConfidence} />
        {entry && <MaturityBadge maturity={entry.maturity} />}
        {entry && <PartRiskBadge risk={entry.riskLevel} />}
        {exactRequired && <Badge tone="violet">exact part</Badge>}
      </div>

      {mapping.warnings.length > 0 && (
        <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          <span>{mapping.warnings.join(" · ")}</span>
        </div>
      )}
    </button>
  );
}
