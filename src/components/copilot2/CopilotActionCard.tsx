import {
  ExternalLink,
  GitPullRequestArrow,
  FlaskConical,
  Ruler,
  Activity,
  MessageSquareText,
  FileDown,
  Radar,
  BellOff,
  Compass,
  GitCompareArrows,
  Copy,
} from "lucide-react";
import { Badge, Button } from "@/components/ui";
import type { ActionCardType, CopilotActionCard as Card } from "@/lib/copilot2";

const ICON: Record<ActionCardType, React.ReactNode> = {
  create_change_request: <GitPullRequestArrow size={13} />,
  create_test_suggestion: <FlaskConical size={13} />,
  create_pcb_constraint_suggestion: <Ruler size={13} />,
  create_fmea_mitigation_suggestion: <Activity size={13} />,
  create_expert_prompt: <MessageSquareText size={13} />,
  generate_impact_report: <FileDown size={13} />,
  run_impact: <Radar size={13} />,
  open_module: <ExternalLink size={13} />,
  export_blocker_report: <FileDown size={13} />,
  mark_deferred: <Compass size={13} />,
  suppress_rule: <BellOff size={13} />,
  add_traceability_link: <GitCompareArrows size={13} />,
  generate_pcb_prompt: <Copy size={13} />,
};

export function CopilotActionCard({ card, onRun }: { card: Card; onRun: (card: Card) => void }) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5">
      <div className="flex items-start gap-1.5">
        <span className="mt-0.5 text-greenhouse-600">{ICON[card.type]}</span>
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">{card.label}{!card.safe && <Badge tone="amber">confirm</Badge>}</div>
          <div className="text-[10px] text-slate-400">{card.detail}</div>
        </div>
      </div>
      <Button onClick={() => onRun(card)} variant={card.safe ? "ghost" : "amber"}>Run</Button>
    </div>
  );
}
