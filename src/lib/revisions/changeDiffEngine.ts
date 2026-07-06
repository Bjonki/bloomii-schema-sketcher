import { genId } from "@/data/ids";
import type {
  AffectedArtifactType,
  DiffEntry,
  DiffKind,
  ImpactWarning,
  RevisionDiff,
  RevisionSnapshot,
} from "./revisionTypes";

/**
 * Change diff engine — compares two revision snapshots across every artifact
 * family and derives hardware-aware impact warnings (firmware, test,
 * manufacturing, pilot-readiness and scope-violation detection).
 */

interface HasId {
  id: string;
}

function diffById<T extends HasId>(
  artifactType: AffectedArtifactType,
  before: T[],
  after: T[],
  label: (t: T) => string,
  sig: (t: T) => string,
): { added: DiffEntry[]; removed: DiffEntry[]; modified: DiffEntry[] } {
  const beforeMap = new Map(before.map((t) => [t.id, t]));
  const afterMap = new Map(after.map((t) => [t.id, t]));
  const added: DiffEntry[] = [];
  const removed: DiffEntry[] = [];
  const modified: DiffEntry[] = [];

  for (const t of after) {
    if (!beforeMap.has(t.id)) {
      added.push({ id: genId("diff"), artifactType, kind: "added", targetId: t.id, label: label(t), before: "—", after: label(t) });
    }
  }
  for (const t of before) {
    if (!afterMap.has(t.id)) {
      removed.push({ id: genId("diff"), artifactType, kind: "removed", targetId: t.id, label: label(t), before: label(t), after: "—" });
    }
  }
  for (const t of after) {
    const prev = beforeMap.get(t.id);
    if (prev && sig(prev) !== sig(t)) {
      modified.push({ id: genId("diff"), artifactType, kind: "modified", targetId: t.id, label: label(t), before: sig(prev), after: sig(t) });
    }
  }
  return { added, removed, modified };
}

// ---------- signatures ----------

const blockLabel = (b: RevisionSnapshot["blocks"][number]) => b.name;
const blockSig = (b: RevisionSnapshot["blocks"][number]) =>
  [b.name, b.status, b.priority, b.zone, Math.round(b.x), Math.round(b.y), b.riskLevel, (b.candidateComponents ?? []).join("|"), b.notes ?? ""].join("¦");

const netLabel = (n: RevisionSnapshot["nets"][number]) => n.name;
const netSig = (n: RevisionSnapshot["nets"][number]) =>
  [n.name, n.signalClass, n.sourceBlockId, n.sourcePortId, (n.targetBlockIds ?? []).join(","), (n.targetPortIds ?? []).join(",")].join("¦");

const bomLabel = (c: RevisionSnapshot["bom"][number]) => `${c.reference} — ${c.candidatePart}`;
const bomSig = (c: RevisionSnapshot["bom"][number]) => [c.reference, c.candidatePart, c.alternativePart ?? "", c.required, c.quantity, c.risk].join("¦");

const pinLabel = (p: RevisionSnapshot["pinMap"][number]) => `${p.mcuPin} — ${p.function}`;
const pinSig = (p: RevisionSnapshot["pinMap"][number]) => [p.mcuPin, p.function, p.connectedToBlockId ?? "", p.required, p.constraints ?? ""].join("¦");

const tpLabel = (t: RevisionSnapshot["testPoints"][number]) => t.label;
const tpSig = (t: RevisionSnapshot["testPoints"][number]) => [t.label, t.signal, t.reason, t.required].join("¦");

const pcbLabel = (c: RevisionSnapshot["pcbConstraints"][number]) => c.title;
const pcbSig = (c: RevisionSnapshot["pcbConstraints"][number]) => [c.title, c.status, c.priority, c.severity, c.description].join("¦");

const reqLabel = (r: RevisionSnapshot["requirements"][number]) => `${r.requirementCode} — ${r.title}`;
const reqSig = (r: RevisionSnapshot["requirements"][number]) => [r.status, r.priority, r.title, r.acceptanceCriteria.length].join("¦");

const riskLabel = (r: RevisionSnapshot["risks"][number]) => r.title;
const riskSig = (r: RevisionSnapshot["risks"][number]) => [r.title, r.severity, r.status, r.mitigation ?? ""].join("¦");

// ---------- impact detection ----------

function warn(
  severity: ImpactWarning["severity"],
  title: string,
  description: string,
  affects: string[],
): ImpactWarning {
  return { id: genId("impact"), severity, title, description, affects };
}

const AUTOMATION_KEYWORDS = ["automation", "relay", "actuator", "valve", "fan", "grow light", "mains"];
const BATTERY_KEYWORDS = ["battery charger", "charger", "solar", "battery-first"];

function bomById(snap: RevisionSnapshot, id: string) {
  return snap.bom.find((c) => c.id === id);
}
function blockById(snap: RevisionSnapshot, id: string) {
  return snap.blocks.find((b) => b.id === id);
}

function detectImpactWarnings(a: RevisionSnapshot, b: RevisionSnapshot): ImpactWarning[] {
  const out: ImpactWarning[] = [];

  // Soil ADC pin changed.
  const adcA = a.pinMap.find((p) => p.id === "pin_adc");
  const adcB = b.pinMap.find((p) => p.id === "pin_adc");
  if (adcA && adcB && (adcA.mcuPin !== adcB.mcuPin || adcA.constraints !== adcB.constraints)) {
    out.push(warn("warning", "Soil ADC pin changed", `Soil ADC moved from ${adcA.mcuPin} to ${adcB.mcuPin}. Verify it is ADC1-capable (ADC2 conflicts with Wi-Fi).`, ["firmware", "test_plan"]));
  }

  // ESP32 module changed.
  const espA = bomById(a, "bom_u1");
  const espB = bomById(b, "bom_u1");
  const espBlockA = blockById(a, "esp32");
  const espBlockB = blockById(b, "esp32");
  if ((espA && espB && espA.candidatePart !== espB.candidatePart) || (espBlockA && espBlockB && (espBlockA.candidateComponents ?? []).join("|") !== (espBlockB.candidateComponents ?? []).join("|"))) {
    out.push(warn("error", "ESP32 module changed", "Changing the MCU module affects the pin map, antenna keepout, module footprint and firmware. Re-verify all four.", ["pin_map", "pcb_constraint", "footprint", "firmware"]));
  }

  // USB-C connector changed.
  const usbA = bomById(a, "bom_j1");
  const usbB = bomById(b, "bom_j1");
  if (usbA && usbB && usbA.candidatePart !== usbB.candidatePart) {
    out.push(warn("warning", "USB-C connector changed", "A different USB-C connector changes the footprint, enclosure opening and manufacturing/assembly.", ["footprint", "pcb_constraint", "pilot_pack"]));
  }

  // Regulator changed.
  const regA = bomById(a, "bom_u2");
  const regB = bomById(b, "bom_u2");
  if (regA && regB && regA.candidatePart !== regB.candidatePart) {
    out.push(warn("warning", "Regulator changed", "A new regulator changes the power budget and thermal behaviour. Re-check ESP32 Wi-Fi peak current headroom.", ["pcb_constraint", "test_plan"]));
  }

  // Temp/RH sensor moved or changed.
  const thA = blockById(a, "temp_humidity");
  const thB = blockById(b, "temp_humidity");
  const thBomA = bomById(a, "bom_u3");
  const thBomB = bomById(b, "bom_u3");
  if ((thA && thB && (Math.round(thA.x) !== Math.round(thB.x) || Math.round(thA.y) !== Math.round(thB.y))) || (thBomA && thBomB && thBomA.candidatePart !== thBomB.candidatePart)) {
    out.push(warn("warning", "Temp/RH sensor moved or changed", "Moving or swapping the temp/RH sensor affects calibration/bias and requires re-running the reference-comparison test.", ["test_plan", "telemetry"]));
  }

  // Light sensor deferred/excluded.
  const lightA = blockById(a, "light_sensor");
  const lightB = blockById(b, "light_sensor");
  if (lightA && lightB && lightA.status !== lightB.status && (lightB.status === "deferred" || lightB.status === "excluded")) {
    out.push(warn("info", "Light sensor deferred", "Deferring the light sensor needs telemetry, firmware and test updates to drop the light fields.", ["telemetry", "firmware", "test_plan"]));
  }

  // Battery charger added (scope/risk/compliance).
  const addedBlocks = b.blocks.filter((bl) => !a.blocks.some((x) => x.id === bl.id));
  for (const bl of addedBlocks) {
    const hay = `${bl.name} ${bl.description ?? ""}`.toLowerCase();
    if (BATTERY_KEYWORDS.some((k) => hay.includes(k)) && bl.status !== "excluded") {
      out.push(warn("error", "Battery charger / solar added", `"${bl.name}" adds a battery-first/solar path — a scope, risk and compliance concern for the USB MVP.`, ["risk", "requirement", "pilot_pack"]));
    }
    if (AUTOMATION_KEYWORDS.some((k) => hay.includes(k)) && bl.status !== "excluded") {
      out.push(warn("critical", "Automation output added", `"${bl.name}" adds an automation/actuation output — a CRITICAL MVP scope violation (safety + liability).`, ["risk", "requirement"]));
    }
  }

  // Soil connector changed.
  const soilA = bomById(a, "bom_j2");
  const soilB = bomById(b, "bom_j2");
  const soilBlockA = blockById(a, "soil_connector");
  const soilBlockB = blockById(b, "soil_connector");
  if ((soilA && soilB && soilA.candidatePart !== soilB.candidatePart) || (soilBlockA && soilBlockB && blockSig(soilBlockA) !== blockSig(soilBlockB))) {
    out.push(warn("warning", "Soil connector changed", "A different soil connector affects the enclosure entry, cable strain relief and the probe-swap/strain tests.", ["pcb_constraint", "test_plan", "pilot_pack"]));
  }

  return out;
}

// ---------- main ----------

export interface DiffMeta {
  fromRevisionId: string;
  toRevisionId: string;
  fromCode: string;
  toCode: string;
}

export function diffSnapshots(a: RevisionSnapshot, b: RevisionSnapshot, meta: DiffMeta): RevisionDiff {
  const groups = [
    diffById("block", a.blocks, b.blocks, blockLabel, blockSig),
    diffById("net", a.nets, b.nets, netLabel, netSig),
    diffById("bom", a.bom, b.bom, bomLabel, bomSig),
    diffById("pin_map", a.pinMap, b.pinMap, pinLabel, pinSig),
    diffById("test_plan", a.testPoints, b.testPoints, tpLabel, tpSig),
    diffById("pcb_constraint", a.pcbConstraints, b.pcbConstraints, pcbLabel, pcbSig),
    diffById("requirement", a.requirements, b.requirements, reqLabel, reqSig),
    diffById("risk", a.risks, b.risks, riskLabel, riskSig),
  ];

  const added = groups.flatMap((g) => g.added);
  const removed = groups.flatMap((g) => g.removed);
  let modified = groups.flatMap((g) => g.modified);

  // Reclassify block status transitions into deferred / excluded.
  const deferred: DiffEntry[] = [];
  const excluded: DiffEntry[] = [];
  modified = modified.filter((entry) => {
    if (entry.artifactType !== "block") return true;
    const prev = a.blocks.find((x) => x.id === entry.targetId);
    const next = b.blocks.find((x) => x.id === entry.targetId);
    if (!prev || !next || prev.status === next.status) return true;
    if (next.status === "deferred") {
      deferred.push({ ...entry, kind: "deferred" as DiffKind, before: prev.status, after: "deferred" });
      return false;
    }
    if (next.status === "excluded") {
      excluded.push({ ...entry, kind: "excluded" as DiffKind, before: prev.status, after: "excluded" });
      return false;
    }
    return true;
  });

  // Firmware config change (whole-object).
  if (JSON.stringify(a.firmwareConfig) !== JSON.stringify(b.firmwareConfig)) {
    modified.push({ id: genId("diff"), artifactType: "firmware", kind: "modified", targetId: "firmwareConfig", label: "Firmware configuration", before: `v${a.firmwareConfig.firmwareVersion}`, after: `v${b.firmwareConfig.firmwareVersion}` });
  }

  // Telemetry field set change.
  const fieldNames = (c: RevisionSnapshot["telemetryContract"]) => new Set([...c.telemetryFields, ...c.statusFields].map((f) => f.name));
  const aFields = fieldNames(a.telemetryContract);
  const bFields = fieldNames(b.telemetryContract);
  for (const n of bFields) if (!aFields.has(n)) added.push({ id: genId("diff"), artifactType: "telemetry", kind: "added", targetId: n, label: `Telemetry field ${n}`, before: "—", after: n });
  for (const n of aFields) if (!bFields.has(n)) removed.push({ id: genId("diff"), artifactType: "telemetry", kind: "removed", targetId: n, label: `Telemetry field ${n}`, before: n, after: "—" });

  const impactWarnings = detectImpactWarnings(a, b);
  const criticalChanges = impactWarnings.filter((w) => w.severity === "critical");

  const affects = (key: string) => impactWarnings.some((w) => w.affects.includes(key));
  const touched = (type: AffectedArtifactType) => [...added, ...removed, ...modified, ...deferred, ...excluded].some((e) => e.artifactType === type);

  return {
    fromRevisionId: meta.fromRevisionId,
    toRevisionId: meta.toRevisionId,
    fromCode: meta.fromCode,
    toCode: meta.toCode,
    added,
    removed,
    modified,
    deferred,
    excluded,
    impactWarnings,
    criticalChanges,
    affectsTests: affects("test_plan") || touched("test_plan"),
    affectsFirmware: affects("firmware") || touched("firmware") || touched("pin_map"),
    affectsManufacturing: affects("footprint") || affects("pilot_pack") || touched("bom") || touched("pcb_constraint"),
    affectsPilotReadiness: affects("pilot_pack") || criticalChanges.length > 0,
  };
}

export interface DiffSummary {
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  deferredCount: number;
  excludedCount: number;
  criticalCount: number;
  unverifiedNote: string;
}

export function summarizeDiff(diff: RevisionDiff): DiffSummary {
  return {
    addedCount: diff.added.length,
    removedCount: diff.removed.length,
    modifiedCount: diff.modified.length,
    deferredCount: diff.deferred.length,
    excludedCount: diff.excluded.length,
    criticalCount: diff.criticalChanges.length,
    unverifiedNote: diff.impactWarnings.length ? `${diff.impactWarnings.length} impact warning(s)` : "no impact warnings",
  };
}
