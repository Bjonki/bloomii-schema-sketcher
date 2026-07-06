import { useState } from "react";
import { Check, Copy, Zap, AlertTriangle, Info, Lightbulb } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { copyToClipboard } from "@/lib/export";
import { Badge, type Tone } from "@/components/ui";
import type { CopilotActionCard as CardType, CopilotSeverity } from "@/lib/copilot";

const TONE: Record<CopilotSeverity, Tone> = {
  info: "blue",
  suggestion: "green",
  warning: "amber",
  critical: "red",
};

const ICON: Record<CopilotSeverity, typeof Info> = {
  info: Info,
  suggestion: Lightbulb,
  warning: AlertTriangle,
  critical: AlertTriangle,
};

const APPLYABLE = new Set(["add_note", "add_review_question", "defer_block", "add_risk", "add_validation_tag", "add_test_point", "export_review_pack"]);

export function CopilotActionCard({ card }: { card: CardType }) {
  const applyCopilotAction = useProjectStore((s) => s.applyCopilotAction);
  const selectBlock = useProjectStore((s) => s.selectBlock);
  const [applied, setApplied] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const Icon = ICON[card.severity];
  const canApply = !!card.action && APPLYABLE.has(card.actionType);

  return (
    <div className="rounded-lg border border-greenhouse-100 bg-white p-3 shadow-card">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-slate-400">
          <Icon size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-slate-700">{card.title}</h4>
            <Badge tone={TONE[card.severity]}>{card.severity}</Badge>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{card.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {canApply && (
              <button
                onClick={() => setApplied(applyCopilotAction(card.action!))}
                disabled={!!applied}
                className="inline-flex items-center gap-1 rounded-md bg-greenhouse-600 px-2 py-1 text-xs font-medium text-white transition-colors hover:bg-greenhouse-700 disabled:opacity-50"
              >
                {applied ? <Check size={12} /> : <Zap size={12} />} {applied ? "Applied" : "Apply"}
              </button>
            )}
            {card.copyText && (
              <button
                onClick={async () => {
                  setCopied(await copyToClipboard(card.copyText!));
                }}
                className="inline-flex items-center gap-1 rounded-md border border-greenhouse-100 bg-white px-2 py-1 text-xs font-medium text-greenhouse-700 hover:bg-greenhouse-50"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
              </button>
            )}
            {card.relatedBlockIds.length > 0 && (
              <button onClick={() => selectBlock(card.relatedBlockIds[0])} className="text-xs font-medium text-greenhouse-700 hover:underline">
                Show block →
              </button>
            )}
          </div>
          {applied && <p className="mt-1 text-[11px] text-greenhouse-600">{applied}</p>}
        </div>
      </div>
    </div>
  );
}
