import { Check, X, FileText, Link2 } from "lucide-react";
import { SectionCard, Card, Badge, Button, Select, type Tone } from "@/components/ui";
import {
  SEVERITY_LABELS,
  type FeedbackCategory,
  type FeedbackSeverity,
  type DueStage,
  type ParsedFeedbackSegment,
} from "@/lib/feedbackDocs";

const SEVERITY_TONE: Record<FeedbackSeverity, Tone> = {
  critical: "red",
  major: "orange",
  warning: "amber",
  suggestion: "blue",
  info: "slate",
};

const SEVERITY_OPTIONS = (Object.keys(SEVERITY_LABELS) as FeedbackSeverity[]).map((v) => ({ value: v, label: SEVERITY_LABELS[v] }));

const CATEGORY_OPTIONS: { value: FeedbackCategory; label: string }[] = [
  "power", "usb_c", "regulator", "esp32_mcu", "rf_antenna", "temp_humidity", "soil_probe", "light_sensor",
  "connector", "enclosure", "firmware", "telemetry", "debug_test", "pcb_layout", "bom_component",
  "manufacturability", "compliance", "scope", "safety", "documentation", "unknown",
].map((v) => ({ value: v as FeedbackCategory, label: v.replace(/_/g, " ") }));

const DUE_OPTIONS: { value: DueStage; label: string }[] = [
  "before_expert_review", "before_pcb_layout", "before_pcb_manufacture", "before_bringup",
  "before_greenhouse_test", "before_pilot", "future",
].map((v) => ({ value: v as DueStage, label: v.replace(/_/g, " ") }));

/**
 * Reviews each parsed + classified feedback segment. The original wording is
 * preserved; the user can correct the classification and approve/reject each
 * segment before importing.
 */
export function ParsedFeedbackReview({
  segments,
  onEdit,
  onToggleApprove,
}: {
  segments: ParsedFeedbackSegment[];
  onEdit: (segId: string, patch: Partial<ParsedFeedbackSegment["proposedFeedbackItem"]>) => void;
  onToggleApprove: (segId: string, approved: boolean) => void;
}) {
  if (segments.length === 0) {
    return <p className="text-sm text-slate-500">No feedback segments. Parse a document first.</p>;
  }
  return (
    <SectionCard title={`Parsed feedback (${segments.length})`} description="Original wording is preserved. Correct the classification and approve the items you want to import.">
      <div className="space-y-2">
        {segments.map((s) => {
          const item = s.proposedFeedbackItem;
          return (
            <Card key={s.id} className={`p-3 ${s.approved ? "border-greenhouse-300 bg-greenhouse-50/40" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={SEVERITY_TONE[s.detectedSeverity]}>{SEVERITY_LABELS[s.detectedSeverity]}</Badge>
                    <Badge tone="violet">{item.feedbackType.replace(/_/g, " ")}</Badge>
                    <Badge tone={s.confidence === "high" ? "green" : s.confidence === "medium" ? "blue" : "amber"}>{s.confidence} conf.</Badge>
                    <span className="flex items-center gap-0.5 text-[11px] text-slate-400"><FileText size={11} /> {s.sourceLocation || (s.pageNumber != null ? `p.${s.pageNumber}` : "—")}</span>
                  </div>
                  <p className="text-sm text-slate-700">{s.text}</p>
                  {s.suggestedLinks.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <Link2 size={12} className="text-slate-400" />
                      {s.suggestedLinks.map((lk, i) => (
                        <Badge key={i} tone="blue">{lk.targetType}: {lk.targetName}</Badge>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={item.category} onChange={(v) => onEdit(s.id, { category: v as FeedbackCategory })} options={CATEGORY_OPTIONS} className="text-[11px]" />
                    <Select value={item.severity} onChange={(v) => onEdit(s.id, { severity: v as FeedbackSeverity })} options={SEVERITY_OPTIONS} className="text-[11px]" />
                    <Select value={item.dueStage} onChange={(v) => onEdit(s.id, { dueStage: v as DueStage })} options={DUE_OPTIONS} className="text-[11px]" />
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Button variant={s.approved ? "primary" : "ghost"} onClick={() => onToggleApprove(s.id, !s.approved)}>
                    {s.approved ? <Check size={14} /> : <Check size={14} />} {s.approved ? "Approved" : "Approve"}
                  </Button>
                  {s.approved && (
                    <Button variant="ghost" onClick={() => onToggleApprove(s.id, false)}><X size={13} /> Undo</Button>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </SectionCard>
  );
}
