import type { Project } from "@/types/schema";

/**
 * Professional export system — shared types + helpers.
 *
 * Every human-facing artifact carries the same disclaimer. Exports are
 * deterministic strings so previews and downloads always match.
 */

export const EXPORT_DISCLAIMER =
  "Architecture sketch / expert-review draft. Not manufacturing-ready. Requires qualified electronics review before PCB manufacture.";

export type ExportType =
  | "markdown"
  | "svg"
  | "mermaid"
  | "csv_bom"
  | "csv_netlist"
  | "csv_pinmap"
  | "csv_testpoints"
  | "json"
  | "skidl"
  | "expert_prompt"
  | "pcb_prompt"
  | "component_mapping_csv"
  | "firmware_bundle"
  | "firmware_readme"
  | "firmware_bringup"
  | "telemetry_contract"
  | "telemetry_schema"
  | "telemetry_openapi"
  | "telemetry_sql"
  | "telemetry_example"
  | "telemetry_ingestion"
  | "test_plan"
  | "test_cases_csv"
  | "test_run_sheet"
  | "test_pilot_readiness"
  | "test_field_log"
  | "test_bench_checklist"
  | "pilot_pack"
  | "pilot_complete";

export interface ExportArtifact {
  id: string;
  type: ExportType;
  filename: string;
  mimeType: string;
  content: string;
  createdAt: string;
  projectId: string;
}

// ---------- filename + string helpers ----------

/** Lowercase, safe filename token. */
export function sanitizeFilename(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()
    .slice(0, 80) || "bloomii";
}

/** YYYYMMDD for filenames. */
export function formatDateForFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

/** Build a revision-stamped filename: <base>_rev_<rev>_<date>.<ext>. */
export function makeFilename(project: Project, base: string, ext: string): string {
  const rev = sanitizeFilename(project.revision) || "rev";
  return `${sanitizeFilename(base)}_${rev}_${formatDateForFilename()}.${ext}`;
}

/** Escape a value for CSV (quote if it contains comma, quote or newline). */
export function csvEscape(value: string | number | boolean | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Compose a CSV document from headers + rows. */
export function toCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  return [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\r\n");
}

// ---------- browser helpers ----------

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  downloadBlob(filename, new Blob([content], { type: `${mimeType};charset=utf-8` }));
}

export async function copyToClipboard(content: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(content);
    return true;
  } catch {
    return false;
  }
}
