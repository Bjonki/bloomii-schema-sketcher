import type { TelemetryContract, TelemetryField } from "./telemetryTypes";
import { TELEMETRY_DISCLAIMER, allDeviceFields } from "./telemetryTypes";
import { generateOpenApi, generateSqlMigration, generateTypeScriptTypes, generateZodSchema } from "./telemetrySchemaGenerator";

/** Combined `.schema.ts` file (types + Zod). */
export function exportSchemaTs(contract: TelemetryContract): string {
  return [
    generateTypeScriptTypes(contract),
    "// ---------------------------------------------------------------------------",
    "// Zod runtime schema",
    "// ---------------------------------------------------------------------------",
    "",
    generateZodSchema(contract),
  ].join("\n");
}

export { generateOpenApi, generateSqlMigration };

/** Example payload JSON (nominal example). */
export function exportExamplePayloadJson(contract: TelemetryContract): string {
  const ex = contract.examplePayloads[0]?.payload ?? {};
  return JSON.stringify(ex, null, 2);
}

function fieldRow(f: TelemetryField): string {
  const flags = [f.usedForAlerts ? "alert" : "", f.usedForRecommendations ? "rec" : "", f.storageIndexRecommended ? "index" : "", f.future ? "future" : ""].filter(Boolean).join(", ");
  return `| \`${f.name}\` | ${f.type}${f.unit ? ` (${f.unit})` : ""} | ${f.required ? "yes" : "no"} | ${f.nullable ? "yes" : "no"} | ${f.source} | ${f.allowedValues ? f.allowedValues.join(" / ") : "—"} | ${flags || "—"} | ${f.description} |`;
}

/** Full telemetry contract Markdown document. */
export function exportTelemetryContractMarkdown(contract: TelemetryContract): string {
  const L: string[] = [];
  L.push(`# Bloomii Telemetry Contract v${contract.version}`, "");
  L.push(`> ${TELEMETRY_DISCLAIMER}`, "");

  L.push("## Overview", "");
  L.push(`- Payload version: **${contract.payloadVersion}**`);
  L.push(`- Transports: ${contract.transportOptions.join(", ")}`);
  L.push(`- Device identity: ${contract.deviceIdentity.idField} — ${contract.deviceIdentity.tokenStrategy}`);
  L.push(`- Claim model: ${contract.deviceIdentity.claimModel}`);
  L.push("");

  const table = (title: string, fields: TelemetryField[]) => {
    L.push(`## ${title}`, "");
    L.push("| Field | Type | Req | Null | Source | Allowed | Used for | Description |");
    L.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    fields.forEach((f) => L.push(fieldRow(f)));
    L.push("");
  };
  table("Telemetry fields", contract.telemetryFields.filter((f) => !f.future));
  table("Status fields", contract.statusFields);
  table("Optional / future fields", contract.telemetryFields.filter((f) => f.future));
  table("Backend-derived fields", contract.derivedFields);

  L.push("## API endpoint", "");
  L.push(`\`${contract.apiEndpointDraft.method} ${contract.apiEndpointDraft.path}\``, "");
  L.push("Headers:");
  contract.apiEndpointDraft.headers.forEach((h) => L.push(`- ${h}`));
  L.push("", "Responses:");
  contract.apiEndpointDraft.responses.forEach((r) => L.push(`- **${r.code}** — ${r.meaning}`));
  L.push("", "Backend-generated fields: " + contract.apiEndpointDraft.backendFields.join(", "), "");

  L.push("## Freshness rules", "");
  L.push("| State | Window | Description |");
  L.push("| --- | --- | --- |");
  contract.freshnessRules.forEach((r) => {
    const win = r.state === "no_data" ? "n/a" : `${r.minMinutes ?? 0}${r.maxMinutes !== null ? `–${r.maxMinutes}` : "+"} min`;
    L.push(`| ${r.label} | ${win} | ${r.description} |`);
  });
  L.push("", "> Freshness is computed from `received_at`, never `recorded_at`.", "");

  L.push("## Alert inputs", "");
  L.push("| Alert | Severity | Fields | Description |");
  L.push("| --- | --- | --- | --- |");
  contract.alertInputs.forEach((a) => L.push(`| ${a.name} | ${a.severityHint} | ${a.fields.map((f) => `\`${f}\``).join(", ")} | ${a.description} |`));
  L.push("");

  L.push("## Storage recommendation", "");
  contract.storageRecommendation.forEach((t) => {
    L.push(`- **${t.name}** — ${t.purpose}`);
    L.push(`  - Keys: ${t.keyFields.join(", ")}`);
    L.push(`  - Indexes: ${t.indexes.join(", ")}`);
  });
  L.push("");
  L.push("### Firebase / Supabase notes", "");
  L.push("- Using **Supabase/Postgres**: use the tables above (see the SQL export).");
  L.push("- Using **Firestore**: use `devices/{device_id}/telemetry/{ts}` subcollections with a single `devices/{device_id}/status/latest` document.");
  L.push("- Keep the pilot simple — one telemetry collection + a latest-status doc is enough.");
  L.push("");

  L.push("## Validation rules", "");
  contract.validationRules.forEach((r) => L.push(`- ${r.field ? `\`${r.field}\`: ` : ""}${r.rule} — ${r.message}`));
  L.push("");

  L.push("## Privacy notes", "");
  contract.privacyNotes.forEach((n) => L.push(`- ${n}`));
  L.push("");

  L.push("## Example payload", "");
  L.push("```json", exportExamplePayloadJson(contract), "```", "");
  return L.join("\n");
}

/** Backend ingestion pseudocode (Markdown). */
export function exportBackendIngestionPseudocode(contract: TelemetryContract): string {
  return [
    `# Backend Telemetry Ingestion — pseudocode`,
    "",
    `> ${TELEMETRY_DISCLAIMER}`,
    "",
    "```text",
    `POST ${contract.apiEndpointDraft.path}`,
    "",
    "function ingestTelemetry(device_id, body, auth):",
    "  # 1. Authenticate device",
    "  device = authenticateDevice(device_id, auth)",
    "  if not device:            return 401 Unauthorized",
    "  if not device.claimed:    return 409 Device not claimed",
    "  if rateLimited(device):   return 429 Rate limited",
    "",
    "  # 2. Validate payload",
    "  result = validateTelemetryPayload(body)   # Zod schema",
    "  if not result.ok:         return 400 Invalid payload (result.errors)",
    "  payload = result.data",
    "",
    "  # 3. Store telemetry (append-only)",
    "  received_at = now()",
    "  insert device_telemetry(device_id, received_at, greenhouse_id, ...payload)",
    "",
    "  # 4. Update latest status",
    "  upsert latest_device_status(device_id,",
    "    last_recorded_at = payload.recorded_at,",
    "    last_received_at = received_at,",
    "    connectivity_status = payload.connectivity_status,",
    "    sensor_status = payload.sensor_status, ...)",
    "",
    "  # 5. Evaluate freshness (from received_at, not recorded_at)",
    "  freshness = evaluateFreshness(received_at)   # fresh|delayed|stale|offline",
    "  update latest_device_status.freshness_state = freshness",
    "",
    "  # 6. Evaluate alert rules",
    "  alerts = evaluateAlertRules(payload, plant_profile, freshness)",
    "",
    "  # 7. Enqueue notifications",
    "  for alert in alerts: enqueueNotification(alert)",
    "",
    "  # 8. Log errors (validation warnings, sensor_status != ok)",
    "  if payload.sensor_status != 'ok': insert device_errors(...)",
    "",
    "  # 9. Return 202 Accepted",
    "  return 202 { ingestion_status: 'accepted', received_at, alert_evaluation_status: 'evaluated' }",
    "```",
    "",
    "A separate scheduled job marks devices **offline** when no telemetry arrives within the offline threshold, so stale data never appears current.",
    "",
  ].join("\n");
}

/** Compact contract summary for embedding in the review pack / firmware README. */
export function exportTelemetryContractBrief(contract: TelemetryContract): string {
  const required = allDeviceFields(contract).filter((f) => f.required).map((f) => f.name);
  const L: string[] = [];
  L.push(`**Telemetry contract v${contract.version}** — \`${contract.apiEndpointDraft.method} ${contract.apiEndpointDraft.path}\`, payload v${contract.payloadVersion}.`);
  L.push(`- Required fields: ${required.join(", ")}.`);
  L.push(`- Freshness: fresh < 30m, delayed 30–90m, stale 90–180m, offline > 180m (from received_at).`);
  L.push(`- Alerts: ${contract.alertInputs.map((a) => a.name).join(", ")}.`);
  return L.join("\n");
}
