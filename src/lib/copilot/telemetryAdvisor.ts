import type { Project } from "@/types/schema";
import type { CopilotResponse } from "./copilotTypes";
import { bullets, numbered } from "./templates";
import type { TelemetryContract } from "@/lib/telemetry";
import { allDeviceFields, buildDefaultTelemetryContract, validateTelemetryContract } from "@/lib/telemetry";

const LINE = "---\n_Copilot is a deterministic reviewer. The telemetry contract is a draft — confirm with backend + firmware engineers._";

function resolve(project: Project, contract?: TelemetryContract): TelemetryContract {
  return contract ?? buildDefaultTelemetryContract(project);
}

/** "Is the telemetry contract complete?" */
export function generateTcComplete(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const issues = validateTelemetryContract(project, c);
  const critical = issues.filter((i) => i.severity === "critical");
  const content = [
    "## Telemetry contract completeness",
    "",
    critical.length === 0 ? "No critical gaps — the contract covers identity, payload, freshness, alerts and storage." : `**${critical.length} critical gap(s):**`,
    critical.length ? bullets(critical.map((i) => `${i.message} ${i.recommendation}`)) : "",
    "",
    issues.length ? `Warnings/notes: ${issues.filter((i) => i.severity !== "critical").length}.` : "",
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_complete", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "Which hardware fields are missing?" */
export function generateTcMissingFields(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const missing = validateTelemetryContract(project, c).filter((i) => i.id.startsWith("hw_field_missing") || i.id === "soil_status_no_raw");
  const content = [
    "## Hardware fields missing from telemetry",
    "",
    missing.length === 0 ? "Every present sensor has a telemetry field." : bullets(missing.map((i) => `${i.message} ${i.recommendation}`)),
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_missing_fields", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What backend should store first?" */
export function generateTcStoreFirst(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const content = [
    "## What the backend should store first",
    "",
    "For the pilot, start with these tables:",
    bullets(c.storageRecommendation.slice(0, 4).map((t) => `**${t.name}** — ${t.purpose} (index: ${t.indexes[0]})`)),
    "",
    "Append telemetry to `device_telemetry` and keep a `latest_device_status` row per device so the app can show freshness without scanning history.",
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_store_first", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What fields are needed for alerts?" */
export function generateTcAlertFields(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const fields = new Set<string>();
  c.alertInputs.forEach((a) => a.fields.forEach((f) => fields.add(f)));
  const content = [
    "## Fields needed for alerts",
    "",
    bullets(c.alertInputs.map((a) => `**${a.name}** (${a.severityHint}) ← ${a.fields.join(", ")}`)),
    "",
    `Ensure these are always present + validated: ${[...fields].join(", ")}.`,
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_alert_fields", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "What fields are future-only?" */
export function generateTcFutureFields(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const future = allDeviceFields(c).filter((f) => f.future);
  const content = [
    "## Future-only telemetry fields",
    "",
    future.length === 0 ? "No future fields defined." : bullets(future.map((f) => `\`${f.name}\` — ${f.description}`)),
    "",
    "Keep these out of the required MVP payload; add them when the hardware/firmware supports them.",
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_future_fields", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}

/** "How do we keep stale data from appearing current?" */
export function generateTcStale(project: Project, contract?: TelemetryContract): CopilotResponse {
  const c = resolve(project, contract);
  const content = [
    "## Keeping stale data from appearing current",
    "",
    numbered([
      "Stamp every payload with a backend `received_at` and compute freshness from it (never `recorded_at`).",
      "Maintain a `latest_device_status.freshness_state`: " + c.freshnessRules.map((r) => r.label.toLowerCase()).join(" / ") + ".",
      "Run a scheduled job to flip devices to `offline` when no telemetry arrives within the offline threshold (> 180 min).",
      "In the app, show the freshness state + last-seen time; grey out or badge stale/offline readings.",
      "Treat `connectivity_status` as a hint only — trust `received_at` for truth.",
    ]),
    "",
    LINE,
  ].join("\n");
  return { intent: "tc_stale", content, relatedBlockIds: [], relatedNetIds: [], actions: [] };
}
