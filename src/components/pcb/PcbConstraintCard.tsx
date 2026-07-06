import { AlertOctagon, ChevronRight, Link2Off } from "lucide-react";
import type { Project } from "@/types/schema";
import type { PcbConstraint } from "@/lib/pcb";
import { CATEGORY_LABEL, PRIORITY_LABEL, STATUS_LABEL } from "@/lib/pcb";
import { Badge, type Tone } from "@/components/ui";

export const PRIORITY_TONE: Record<PcbConstraint["priority"], Tone> = {
  must: "red",
  should: "amber",
  could: "slate",
};
export const SEVERITY_TONE: Record<PcbConstraint["severity"], Tone> = {
  critical: "red",
  warning: "orange",
  info: "blue",
};
export const STATUS_TONE: Record<PcbConstraint["status"], Tone> = {
  open: "slate",
  accepted: "green",
  rejected: "red",
  needs_expert_review: "violet",
};

function appliesToText(project: Project, c: PcbConstraint): string {
  const blocks = c.appliesToBlockIds.map((id) => project.blocks.find((b) => b.id === id)?.name ?? id);
  const parts = [...blocks, ...c.appliesToNets];
  return parts.length ? parts.join(", ") : "Whole board";
}

/** Compact card for a single PCB constraint. */
export function PcbConstraintCard({
  constraint,
  project,
  selected,
  unmapped,
  onOpen,
}: {
  constraint: PcbConstraint;
  project: Project;
  selected: boolean;
  unmapped: boolean;
  onOpen: () => void;
}) {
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
            {constraint.severity === "critical" && <AlertOctagon size={14} className="shrink-0 text-red-600" />}
            <span className="text-sm font-semibold text-slate-700">{constraint.title}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">{appliesToText(project, constraint)}</div>
        </div>
        <ChevronRight size={16} className="mt-0.5 shrink-0 text-slate-300" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone="slate">{CATEGORY_LABEL[constraint.category]}</Badge>
        <Badge tone={PRIORITY_TONE[constraint.priority]}>{PRIORITY_LABEL[constraint.priority]}</Badge>
        <Badge tone={SEVERITY_TONE[constraint.severity]}>{constraint.severity}</Badge>
        <Badge tone={STATUS_TONE[constraint.status]}>{STATUS_LABEL[constraint.status]}</Badge>
        {unmapped && (
          <Badge tone="orange">
            <Link2Off size={11} /> unmapped part
          </Badge>
        )}
      </div>
    </button>
  );
}
