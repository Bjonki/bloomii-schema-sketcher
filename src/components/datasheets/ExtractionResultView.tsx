import { AlertTriangle, Cpu, ShieldQuestion } from "lucide-react";
import { Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import {
  APPLY_TARGETS,
  ROLE_LABELS,
  TARGET_MODULE_LABELS,
  isVerified,
  type Confidence,
  type ExtractedComponentSpec,
  type TargetModule,
  type VerificationStatus,
} from "@/lib/datasheets";
import { ExtractedSpecTable } from "./ExtractedSpecTable";

const CONFIDENCE_TONE: Record<Confidence, Tone> = { low: "amber", medium: "blue", high: "green" };

/** Summary + warnings + editable field table + "apply to module" actions. */
export function ExtractionResultView({
  spec,
  applyBusy,
  onSetStatus,
  onApplyTarget,
}: {
  spec: ExtractedComponentSpec;
  applyBusy: boolean;
  onSetStatus: (fieldId: string, status: VerificationStatus) => void;
  onApplyTarget: (target: TargetModule) => void;
}) {
  const verifiedCount = spec.extractedFields.filter((f) => isVerified(f.verificationStatus)).length;

  return (
    <div className="space-y-4">
      <SectionCard
        title="Extraction summary"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={CONFIDENCE_TONE[spec.confidence]}>{spec.confidence} confidence</Badge>
            <Badge tone={spec.usedLiveModel ? "green" : "slate"}>{spec.usedLiveModel ? "AI + rules" : "rules only"}</Badge>
            <Badge tone="amber">AI-extracted — verify before use</Badge>
          </div>
        }
      >
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
          <span className="flex items-center gap-1"><Cpu size={13} className="text-slate-400" /> {ROLE_LABELS[spec.componentRole]}</span>
          <span>Part: <span className="font-medium text-slate-700">{spec.partNumber || "—"}</span></span>
          <span>Mfr: <span className="font-medium text-slate-700">{spec.manufacturer || "—"}</span></span>
          <span>{spec.extractedFields.length} fields · {verifiedCount} verified</span>
        </div>
      </SectionCard>

      {spec.warnings.length > 0 && (
        <Card className="border-amber-200 bg-amber-50 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-800"><AlertTriangle size={14} /> Validation warnings</p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-800">
            {spec.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </Card>
      )}

      <SectionCard title="Extracted fields" description="Verify or reject each field. Source page and quote are shown for every value.">
        <ExtractedSpecTable fields={spec.extractedFields} onSetStatus={onSetStatus} />
      </SectionCard>

      <SectionCard title="Apply verified fields" description="Only user/expert-verified fields are applied. You confirm each proposal before it becomes a project record.">
        {verifiedCount === 0 && (
          <p className="mb-2 flex items-center gap-1.5 text-xs text-amber-700"><ShieldQuestion size={13} /> Verify at least one field to enable applying.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {APPLY_TARGETS.map((t) => (
            <Button key={t} variant="ghost" onClick={() => onApplyTarget(t)} disabled={verifiedCount === 0 || applyBusy}>
              Apply to {TARGET_MODULE_LABELS[t]}
            </Button>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
