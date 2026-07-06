import { toCsv } from "@/lib/export/exportTypes";
import type { PilotPack } from "./pilotTypes";
import { BATCH_PURPOSE_LABEL, GATE_STATUS_LABEL, PILOT_DISCLAIMER } from "./pilotTypes";
import { DO_NOT_MANUFACTURE_UNTIL } from "./defaultPilotPack";
import type { PilotDeps } from "./pilotReadinessEngine";
import { blockingGates, bomReadinessWarnings, buildBomPack, computePilotReadiness, evaluateRiskGates } from "./pilotReadinessEngine";

function header(title: string, pack: PilotPack): string[] {
  return [`# ${title} (rev ${pack.revision})`, "", `> ${PILOT_DISCLAIMER}`, ""];
}

/** Master pilot manufacturing pack Markdown. */
export function exportPilotManufacturingPackMarkdown(pack: PilotPack, deps: PilotDeps): string {
  const L: string[] = header("Bloomii Pilot Manufacturing Pack", pack);
  const readiness = computePilotReadiness(deps, pack);
  const gates = evaluateRiskGates(deps, pack.riskGates);

  L.push(`**Batch purpose:** ${BATCH_PURPOSE_LABEL[pack.batchPurpose]} · **Intended size:** ${pack.intendedBatchSize}`, "");
  L.push(`**${readiness.label}** Overall readiness: **${readiness.total}%**.`, "");

  L.push("## Do not manufacture a pilot quantity until", "");
  DO_NOT_MANUFACTURE_UNTIL.forEach((d) => L.push(`- ${d}`));
  L.push("");

  L.push("## Readiness by category", "");
  L.push("| Category | Score | Note |");
  L.push("| --- | --- | --- |");
  readiness.categories.forEach((c) => L.push(`| ${c.name} | ${c.score}% | ${c.note} |`));
  L.push("");

  const blocking = blockingGates(gates);
  L.push("## Risk gates", "");
  if (blocking.length) {
    L.push(`**${blocking.length} STOP gate(s) active — do not manufacture:**`);
    blocking.forEach((g) => L.push(`- ⛔ ${g.title}`));
    L.push("");
  } else {
    L.push("No active STOP gates. Confirm caution gates before proceeding.", "");
  }
  L.push("| Gate | Type | Status |");
  L.push("| --- | --- | --- |");
  gates.forEach((g) => L.push(`| ${g.title} | ${g.category} | ${GATE_STATUS_LABEL[g.status]} |`));
  L.push("");

  L.push("## Required inputs", "");
  pack.requiredInputs.forEach((r) => L.push(`- [${r.provided ? "x" : " "}] ${r.label}`));
  L.push("");

  L.push("## Manufacturing file checklist", "");
  pack.manufacturingFiles.forEach((m) => L.push(`- [${m.provided ? "x" : " "}] ${m.label}${m.notes ? ` — ${m.notes}` : ""}`));
  L.push("");

  L.push("## BOM readiness", "");
  const bomWarn = bomReadinessWarnings(deps);
  if (bomWarn.length === 0) L.push("- BOM looks ready for a pilot.");
  else bomWarn.forEach((w) => L.push(`- ⚠ ${w}`));
  L.push("");

  L.push("## Packaging contents", "");
  pack.packagingContents.forEach((p) => L.push(`- ${p}`));
  L.push("");

  L.push("## Spare parts plan (for ~10–15 active pilot users)", "");
  pack.sparePartsPlan.forEach((s) => L.push(`- **${s.item}:** ${s.recommendation}`));
  L.push("");

  L.push("## Bundled documents", "");
  pack.exportArtifacts.forEach((a) => L.push(`- ${a}`));
  L.push("");
  return L.join("\n");
}

/** Assembly instructions Markdown (15 sections). */
export function exportAssemblyInstructions(pack: PilotPack, deps: PilotDeps): string {
  const bom = buildBomPack(deps);
  const critical = bom.filter((b) => b.doNotSubstitute).map((b) => `${b.reference} (${b.description})`);
  const body: Record<string, string> = {
    "Purpose": "Assemble a small controlled pilot batch of Bloomii devices.",
    "Batch size": String(pack.intendedBatchSize),
    "Board revision": pack.revision,
    "BOM revision": pack.revision,
    "Assembly approach": "Hand or assembly-house build; confirm approach with the fab.",
    "Pre-assembly checks": "Verify Gerbers/CPL/BOM match; inspect bare boards for defects.",
    "Critical components": critical.length ? critical.join(", ") : "See BOM (exact parts required).",
    "Orientation-sensitive parts": "ESP32 module, USB-C, regulator, diodes, LED — confirm pin-1/orientation.",
    "Connector / mechanical caution": "Reinforce USB-C; confirm soil connector footprint + strain relief.",
    "Sensor handling caution": "Protect temp/RH + light sensors from flux/wash residue; keep sensing surfaces clean.",
    "Test point access": "Keep test points accessible; do not cover with labels.",
    "Post-assembly inspection": "Visual + short check on 5V/3.3V/GND before power.",
    "Firmware flashing": "See flashing_instructions.md.",
    "QA test": "Run qa_checklist.md on every unit.",
    "Packaging": "See packaging_contents.md.",
  };
  const L: string[] = header("Bloomii Pilot Assembly Instructions", pack);
  pack.assemblyInstructions.forEach((section, i) => {
    L.push(`## ${i + 1}. ${section}`, "", body[section] ?? "TODO", "");
  });
  return L.join("\n");
}

/** Flashing instructions Markdown. */
export function exportFlashingInstructions(pack: PilotPack, deps: PilotDeps): string {
  const fw = deps.firmwareConfig;
  const L: string[] = header("Bloomii Pilot Flashing Instructions", pack);
  const detail: Record<string, string> = {
    "Firmware version": fw.firmwareVersion,
    "Board target": fw.boardTarget,
    "Serial adapter / cable": "USB-serial adapter (3.3V logic) or on-board USB, per the debug header.",
    "Programming header pinout": "TX / RX / EN / IO0 / 3V3 / GND (confirm on the board).",
    "Flash command placeholder": "pio run -t upload   # or esptool.py write_flash …",
    "Serial monitor speed": "115200",
    "Expected boot log": "\"[boot] Bloomii firmware skeleton " + fw.firmwareVersion + "\"",
    "Device ID assignment": "Assign a unique device_id per unit; write it to config.",
    "QR / label association": "Associate the QR/label with the device_id.",
    "Record firmware version in device registry": "Log firmware_version + flashed_date in the registry.",
  };
  pack.flashingInstructions.forEach((item) => L.push(`- **${item}:** ${detail[item] ?? "TODO"}`));
  L.push("");
  return L.join("\n");
}

/** QA checklist Markdown. */
export function exportQaChecklist(pack: PilotPack): string {
  const L: string[] = header("Bloomii Pilot QA Checklist", pack);
  L.push("Run for every unit:", "");
  pack.qaProcedure.forEach((q, i) => L.push(`${i + 1}. [ ] ${q.label}`));
  L.push("");
  return L.join("\n");
}

/** Device registry CSV template. */
export function exportDeviceRegistryCsv(pack: PilotPack): string {
  return `# ${PILOT_DISCLAIMER}\r\n${toCsv(pack.deviceRegistryPlan, [pack.deviceRegistryPlan.map(() => "")])}`;
}

/** Pilot BOM CSV template. */
export function exportPilotBomCsv(_pack: PilotPack, deps: PilotDeps): string {
  const bom = buildBomPack(deps);
  const csv = toCsv(
    ["Reference", "Qty", "Manufacturer PN", "Supplier PN", "Description", "Package", "Selected Alternative", "Do Not Substitute", "Risk", "Notes"],
    bom.map((b) => [b.reference, b.quantity, b.manufacturerPartNumber, b.supplierPartNumber, b.description, b.packageType, b.selectedAlternative, b.doNotSubstitute ? "yes" : "no", b.risk, b.notes]),
  );
  return `# ${PILOT_DISCLAIMER}\r\n${csv}`;
}

/** Packaging contents Markdown. */
export function exportPackagingContents(pack: PilotPack): string {
  const L: string[] = header("Bloomii Pilot Packaging Contents", pack);
  pack.packagingContents.forEach((p) => L.push(`- ${p}`));
  L.push("");
  return L.join("\n");
}

/** Pilot risk gates Markdown. */
export function exportPilotRiskGates(pack: PilotPack, deps: PilotDeps): string {
  const gates = evaluateRiskGates(deps, pack.riskGates);
  const L: string[] = header("Bloomii Pilot Risk Gates", pack);
  const section = (label: string, cat: "stop" | "caution") => {
    L.push(`## ${label} gates`, "");
    gates.filter((g) => g.category === cat).forEach((g) => L.push(`- **${GATE_STATUS_LABEL[g.status]}** — ${g.title}${g.notes ? ` (${g.notes})` : ""}`));
    L.push("");
  };
  section("Stop", "stop");
  section("Caution", "caution");
  return L.join("\n");
}

/** Pilot support script Markdown. */
export function exportPilotSupportScript(pack: PilotPack): string {
  const L: string[] = header("Bloomii Pilot Support Script", pack);
  pack.pilotSupportPlan.forEach((t) => {
    L.push(`## ${t.title}`, "", t.guidance, "");
  });
  return L.join("\n");
}

/** Single-file "complete pack" bundle (no zip dependency). */
export function exportCompletePilotPackBundle(pack: PilotPack, deps: PilotDeps): string {
  const files: { name: string; content: string }[] = [
    { name: "pilot_manufacturing_pack.md", content: exportPilotManufacturingPackMarkdown(pack, deps) },
    { name: "assembly_instructions.md", content: exportAssemblyInstructions(pack, deps) },
    { name: "qa_checklist.md", content: exportQaChecklist(pack) },
    { name: "device_registry_template.csv", content: exportDeviceRegistryCsv(pack) },
    { name: "pilot_bom_template.csv", content: exportPilotBomCsv(pack, deps) },
    { name: "flashing_instructions.md", content: exportFlashingInstructions(pack, deps) },
    { name: "packaging_contents.md", content: exportPackagingContents(pack) },
    { name: "pilot_risk_gates.md", content: exportPilotRiskGates(pack, deps) },
    { name: "pilot_support_script.md", content: exportPilotSupportScript(pack) },
  ];
  const L: string[] = [];
  L.push("############################################################################");
  L.push(`# Bloomii Pilot Manufacturing Pack bundle (rev ${pack.revision})`);
  L.push(`# ${PILOT_DISCLAIMER}`);
  L.push("# Split each ===== FILE ===== block into its own file.");
  L.push("############################################################################", "");
  for (const f of files) {
    L.push(`===== FILE: ${f.name} =====`, "", f.content, "", `===== END FILE: ${f.name} =====`, "");
  }
  return L.join("\n");
}

/** Compact pilot pack summary for the master review pack. */
export function exportPilotPackBrief(pack: PilotPack, deps: PilotDeps): string {
  const readiness = computePilotReadiness(deps, pack);
  const gates = evaluateRiskGates(deps, pack.riskGates);
  const blocking = blockingGates(gates);
  const L: string[] = [];
  L.push(`**Pilot pack (rev ${pack.revision})** — ${BATCH_PURPOSE_LABEL[pack.batchPurpose]}, overall readiness **${readiness.total}%** (${readiness.label})`);
  L.push(`- STOP gates active: ${blocking.length}${blocking.length ? " — " + blocking.map((g) => g.title).join("; ") : ""}.`);
  L.push(`- Bench run ready: ${readiness.canBenchRun ? "yes" : "no"}; pilot ready: ${readiness.canPilot ? "yes" : "no"}.`);
  return L.join("\n");
}
