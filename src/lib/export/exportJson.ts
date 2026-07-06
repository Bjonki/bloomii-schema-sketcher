import type { Project } from "@/types/schema";
import { SCHEMA_VERSION, parseProject } from "@/types/schema";

/** Export the full project as pretty JSON with a version envelope. */
export function exportProjectJson(project: Project): string {
  return JSON.stringify({ version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), project }, null, 2);
}

export interface ImportResult {
  ok: boolean;
  project?: Project;
  error?: string;
}

/**
 * Parse + schema-validate imported JSON. The current project is only replaced by
 * the caller once this returns ok, so a bad import never destroys existing work.
 */
export function importProjectJson(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  const result = parseProject(parsed);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, project: result.project };
}
