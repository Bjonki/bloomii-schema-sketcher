import { Badge, type Tone } from "@/components/ui";
import {
  MATURITY_LABEL,
  SELECTION_STATUS_LABEL,
  CONFIDENCE_LABEL,
  type ComponentMaturity,
  type ComponentSelectionStatus,
  type ComponentMappingConfidence,
} from "@/lib/components";

const RISK_TONE: Record<string, Tone> = {
  low: "green",
  medium: "amber",
  high: "orange",
  critical: "red",
};

const MATURITY_TONE: Record<ComponentMaturity, Tone> = {
  commercial_candidate: "green",
  pilot_candidate: "blue",
  prototype_only: "orange",
  future_candidate: "violet",
};

const STATUS_TONE: Record<ComponentSelectionStatus, Tone> = {
  selected: "green",
  shortlisted: "blue",
  candidate: "slate",
  rejected: "red",
  unknown: "slate",
};

const CONFIDENCE_TONE: Record<ComponentMappingConfidence, Tone> = {
  verified: "green",
  high: "blue",
  medium: "amber",
  low: "orange",
  unmapped: "red",
};

/** Small badge for a component risk level. */
export function PartRiskBadge({ risk }: { risk: string }) {
  return <Badge tone={RISK_TONE[risk] ?? "slate"}>{risk} risk</Badge>;
}

export function MaturityBadge({ maturity }: { maturity: ComponentMaturity }) {
  return <Badge tone={MATURITY_TONE[maturity]}>{MATURITY_LABEL[maturity]}</Badge>;
}

export function SelectionStatusBadge({ status }: { status: ComponentSelectionStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{SELECTION_STATUS_LABEL[status]}</Badge>;
}

export function ConfidenceBadge({ confidence }: { confidence: ComponentMappingConfidence }) {
  return <Badge tone={CONFIDENCE_TONE[confidence]}>{CONFIDENCE_LABEL[confidence]}</Badge>;
}
