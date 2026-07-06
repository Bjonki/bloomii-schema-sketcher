import type { Project } from "@/types/schema";
import type { FirmwareConfig, GeneratedFile } from "./firmwareTypes";
import { FIRMWARE_DISCLAIMER } from "./firmwareTypes";
import { firmwareFolderName, generateFirmwareProject } from "./firmwareGenerator";

export * from "./firmwareTypes";
export {
  buildDefaultFirmwareConfig,
  reconcileFirmwareConfig,
  generateFirmwareProject,
  generateBringupChecklist,
  firmwareFolderName,
  derivePins,
  extractGpio,
  BRINGUP_STEPS,
} from "./firmwareGenerator";
export { generatePlatformioProject } from "./platformioGenerator";
export { generateEspIdfScaffold } from "./espIdfGenerator";
export { validateFirmware, firmwareReady } from "./firmwareValidation";

/** Find a generated file's README content (or empty string). */
export function firmwareReadme(project: Project, config: FirmwareConfig): string {
  return generateFirmwareProject(project, config).find((f) => f.path === "README.md")?.content ?? "";
}

/**
 * A single downloadable bundle of the whole firmware project (no zip dependency).
 * Files are concatenated with clear delimiters so a human can split them out.
 */
export function generateFirmwareBundle(project: Project, config: FirmwareConfig): string {
  const root = firmwareFolderName(project);
  const files = generateFirmwareProject(project, config);
  const L: string[] = [];
  L.push("############################################################################");
  L.push(`# ${root} — Bloomii firmware skeleton bundle`);
  L.push(`# ${FIRMWARE_DISCLAIMER}`);
  L.push("#");
  L.push("# Split each ===== FILE ===== block into its own file under the folder above.");
  L.push("############################################################################");
  L.push("");
  for (const f of files) {
    L.push(`===== FILE: ${root}/${f.path} =====`);
    L.push("");
    L.push(f.content);
    L.push("");
    L.push(`===== END FILE: ${root}/${f.path} =====`);
    L.push("");
  }
  return L.join("\n");
}

/** Re-export the file list helper under an explicit name for the UI. */
export function firmwareFiles(project: Project, config: FirmwareConfig): GeneratedFile[] {
  return generateFirmwareProject(project, config);
}
