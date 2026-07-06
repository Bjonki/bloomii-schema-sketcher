import type { RiskLevel, Project, ValidationResult } from "@/types/schema";

/**
 * Hardware Copilot — types.
 *
 * A deterministic, rule-based hardware advisor. Everything is generated locally
 * from rules/templates — no API keys, no network. A `CopilotProvider` interface
 * lets a future LLM be plugged in without changing the UI.
 *
 * The Copilot always uses careful language ("review", "candidate", "ask an
 * expert", "not manufacturing-ready") and never claims safety or certification.
 */

export type CopilotRole = "user" | "assistant" | "system";

export type CopilotIntent =
  | "critique"
  | "missing_test_points"
  | "scope_creep"
  | "expert_prompt"
  | "pcb_prompt"
  | "rev_checklist"
  | "top_risks"
  | "simplify"
  | "battery"
  | "light_sensor"
  | "soil_review"
  | "pinmap_review"
  | "greenhouse_reliability"
  | "sprint_tasks"
  | "readiness"
  | "decisions_blocking"
  | "decisions_defer"
  | "decisions_test"
  | "decisions_smallest_tests"
  | "decisions_expert"
  | "components_blocking"
  | "components_vague"
  | "components_prototype_risk"
  | "components_exact_parts"
  | "components_expert_questions"
  | "pcb_critical"
  | "pcb_designer_first"
  | "pcb_bad_sensor"
  | "pcb_wifi_fail"
  | "pcb_open"
  | "fw_ready"
  | "fw_pin_risks"
  | "fw_verify"
  | "fw_libraries"
  | "fw_telemetry_missing"
  | "fw_bringup"
  | "tc_complete"
  | "tc_missing_fields"
  | "tc_store_first"
  | "tc_alert_fields"
  | "tc_future_fields"
  | "tc_stale"
  | "tp_before_pcb"
  | "tp_block_pilot"
  | "tp_risk_coverage"
  | "tp_smallest"
  | "tp_stop_manufacturing"
  | "pp_ready_5board"
  | "pp_ready_pilot"
  | "pp_stop_gates"
  | "pp_incomplete"
  | "pp_fix_before_money"
  | "pp_support_problems";

export type CopilotSeverity = "info" | "suggestion" | "warning" | "critical";

export type CopilotActionType =
  | "add_note"
  | "add_review_question"
  | "defer_block"
  | "add_risk"
  | "add_validation_tag"
  | "add_test_point"
  | "export_review_pack"
  | "copy_text"
  | "none";

/** A safe, applyable action described entirely as data (no functions). */
export interface CopilotAction {
  id: string;
  actionType: CopilotActionType;
  blockId?: string;
  note?: string;
  question?: string;
  risk?: { title: string; description: string; severity: RiskLevel; mitigation?: string };
  validationTag?: string;
  testPoint?: { label: string; signal: string; reason: string; locationBlockId?: string };
  copyText?: string;
}

export interface CopilotActionCard {
  id: string;
  title: string;
  description: string;
  severity: CopilotSeverity;
  actionType: CopilotActionType;
  relatedBlockIds: string[];
  /** Optional safe action the user can apply with one click. */
  action?: CopilotAction;
  /** Optional text the card can copy to clipboard. */
  copyText?: string;
}

export interface CopilotMessage {
  id: string;
  role: CopilotRole;
  createdAt: string;
  intent: CopilotIntent;
  content: string;
  relatedBlockIds: string[];
  relatedNetIds: string[];
  actions: CopilotActionCard[];
}

export interface CopilotInput {
  intent: CopilotIntent;
  project: Project;
  validation: ValidationResult[];
  userText?: string;
  /** Optional live component library + mappings from the store. */
  componentLibrary?: import("@/lib/components").ComponentLibraryEntry[];
  componentMappings?: import("@/lib/components").ComponentMapping[];
  /** Optional live PCB constraints from the store. */
  pcbConstraints?: import("@/lib/pcb").PcbConstraint[];
  /** Optional live firmware config from the store. */
  firmwareConfig?: import("@/lib/firmware").FirmwareConfig;
  /** Optional live telemetry contract from the store. */
  telemetryContract?: import("@/lib/telemetry").TelemetryContract;
  /** Optional live test plan from the store. */
  testPlan?: import("@/lib/testing").TestPlan;
  /** Optional live pilot pack from the store. */
  pilotPack?: import("@/lib/pilot").PilotPack;
}

export interface CopilotResponse {
  content: string;
  intent: CopilotIntent;
  relatedBlockIds: string[];
  relatedNetIds: string[];
  actions: CopilotActionCard[];
}

/** Pluggable provider. v1 ships a deterministic rule-based provider. */
export interface CopilotProvider {
  name: string;
  generateResponse(input: CopilotInput): Promise<CopilotResponse>;
}
