import type { CockpitInput } from "@/lib/cockpit";
import type { Block } from "@/types/schema";
import type {
  EdgeConfidence,
  EdgeDirectionality,
  GraphEdge,
  GraphNode,
  HardwareGraph,
  NodeType,
  RelationshipType,
} from "./graphTypes";

/**
 * Deterministic builder: turns the aggregated project + module state into a
 * typed hardware dependency graph. Explicit edges come from stored id links;
 * inferred edges come from conservative name/category matching (lower confidence).
 */

class GraphAccumulator {
  nodes: GraphNode[] = [];
  edges: GraphEdge[] = [];
  private nodeIds = new Set<string>();
  private edgeIds = new Set<string>();

  addNode(n: Omit<GraphNode, "tags" | "metadata" | "createdAt" | "updatedAt"> & Partial<Pick<GraphNode, "tags" | "metadata" | "createdAt" | "updatedAt">>): void {
    if (this.nodeIds.has(n.id)) return;
    this.nodeIds.add(n.id);
    this.nodes.push({ tags: [], metadata: {}, createdAt: "", updatedAt: "", ...n });
  }

  has(id: string): boolean {
    return this.nodeIds.has(id);
  }

  addEdge(
    sourceNodeId: string,
    targetNodeId: string,
    relationshipType: RelationshipType,
    confidence: EdgeConfidence,
    sourceModule: string,
    sourceField: string,
    rationale: string,
    directionality: EdgeDirectionality = "directed",
  ): void {
    if (sourceNodeId === targetNodeId) return;
    if (!this.nodeIds.has(sourceNodeId) || !this.nodeIds.has(targetNodeId)) return;
    const id = `${sourceNodeId}=${relationshipType}=>${targetNodeId}`;
    if (this.edgeIds.has(id)) return;
    this.edgeIds.add(id);
    this.edges.push({ id, sourceNodeId, targetNodeId, relationshipType, confidence, directionality, sourceModule, sourceField, rationale, metadata: {}, createdAt: "", updatedAt: "" });
  }
}

const nid = (type: NodeType, id: string) => `${type}:${id}`;

function blockNodeType(b: Block): NodeType {
  return b.category === "connector" ? "connector" : "block";
}

/** Non-excluded blocks matching any keyword in id or name. */
function matchBlocks(blocks: Block[], keywords: string[]): Block[] {
  return blocks.filter((b) => b.status !== "excluded" && keywords.some((k) => `${b.id} ${b.name}`.toLowerCase().includes(k)));
}

export function buildHardwareKnowledgeGraph(input: CockpitInput): HardwareGraph {
  const g = new GraphAccumulator();
  const { project } = input;

  // ---------- nodes ----------

  for (const r of input.traceabilityRequirements) {
    g.addNode({ id: nid("requirement", r.id), nodeType: "requirement", label: r.requirementCode, title: r.title, description: r.description, category: r.category, status: r.status, priority: r.priority, severity: "", sourceModule: "traceability", sourceId: r.id, tags: [r.category], metadata: { code: r.requirementCode }, createdAt: r.createdAt, updatedAt: r.updatedAt });
  }

  for (const b of project.blocks) {
    const type = blockNodeType(b);
    g.addNode({ id: nid("block", b.id), nodeType: type, label: b.name, title: b.name, description: b.description ?? "", category: b.category, status: b.status, priority: b.priority, severity: b.riskLevel, sourceModule: "architecture", sourceId: b.id, tags: [b.zone], metadata: { zone: b.zone } });
    for (const p of b.ports) {
      g.addNode({ id: nid("port", `${b.id}:${p.id}`), nodeType: "port", label: p.label || p.name, title: p.name, description: p.notes ?? "", category: p.electricalType, status: "", priority: "", severity: "", sourceModule: "architecture", sourceId: `${b.id}:${p.id}`, metadata: { direction: p.direction } });
      g.addEdge(nid("port", `${b.id}:${p.id}`), nid("block", b.id), "depends_on", "explicit", "architecture", "block.ports", `${p.name} belongs to ${b.name}.`);
    }
  }

  for (const c of project.bom) {
    g.addNode({ id: nid("component", c.id), nodeType: "component", label: c.reference, title: c.candidatePart, description: c.notes ?? "", category: c.category, status: c.required ? "required" : "optional", priority: "", severity: c.risk, sourceModule: "bom", sourceId: c.id, metadata: { blockId: c.blockId } });
    g.addEdge(nid("component", c.id), nid("block", c.blockId), "depends_on", "explicit", "bom", "component.blockId", `${c.reference} is part of block ${c.blockId}.`);
  }

  for (const n of project.nets) {
    g.addNode({ id: nid("net", n.id), nodeType: "net", label: n.name, title: n.name, description: n.notes ?? "", category: n.signalClass, status: "", priority: "", severity: "", sourceModule: "architecture", sourceId: n.id, metadata: { signalClass: n.signalClass } });
    g.addEdge(nid("block", n.sourceBlockId), nid("net", n.id), "produces", "explicit", "architecture", "net.sourceBlockId", `${n.sourceBlockId} drives net ${n.name}.`);
    for (const t of n.targetBlockIds) g.addEdge(nid("net", n.id), nid("block", t), "consumes", "explicit", "architecture", "net.targetBlockIds", `Net ${n.name} feeds ${t}.`);
    // block-to-block connectivity via the net.
    for (const t of n.targetBlockIds) g.addEdge(nid("block", n.sourceBlockId), nid("block", t), "connects_to", "explicit", "architecture", "net", `${n.sourceBlockId} connects to ${t} via ${n.name}.`, "bidirectional");
  }

  for (const p of project.pinMap) {
    g.addNode({ id: nid("pin", p.id), nodeType: "pin", label: p.mcuPin, title: p.function, description: p.notes ?? "", category: "pin", status: p.required ? "required" : "optional", priority: "", severity: "", sourceModule: "pinMap", sourceId: p.id, metadata: { function: p.function } });
    if (p.connectedToBlockId) g.addEdge(nid("pin", p.id), nid("block", p.connectedToBlockId), "connects_to", "explicit", "pinMap", "pinMap.connectedToBlockId", `${p.mcuPin} connects to ${p.connectedToBlockId}.`);
  }

  for (const pr of project.powerRails) {
    g.addNode({ id: nid("power_rail", pr.id), nodeType: "power_rail", label: pr.name, title: `${pr.name} (${pr.voltage})`, description: pr.notes ?? "", category: "power", status: "", priority: "", severity: "", sourceModule: "architecture", sourceId: pr.id, metadata: { voltage: pr.voltage } });
    g.addEdge(nid("block", pr.sourceBlockId), nid("power_rail", pr.id), "produces", "explicit", "architecture", "powerRail.sourceBlockId", `${pr.sourceBlockId} sources ${pr.name}.`);
    for (const cId of pr.consumers) g.addEdge(nid("power_rail", pr.id), nid("block", cId), "powers", "explicit", "architecture", "powerRail.consumers", `${pr.name} powers ${cId}.`);
  }

  // Firmware modules (derived from the firmware config feature flags).
  const fw = input.firmwareConfig;
  const fwModules: { key: string; label: string; on: boolean; hwKeywords: string[] }[] = [
    { key: "sensors_soil", label: "Soil sensing module", on: fw.sensors.soil.enabled, hwKeywords: ["soil"] },
    { key: "sensors_temp_humidity", label: "Temp/RH sensing module", on: fw.sensors.tempHumidity.enabled, hwKeywords: ["temp", "humid", "rh", "sht", "aht"] },
    { key: "sensors_light", label: "Light sensing module", on: fw.sensors.light.enabled, hwKeywords: ["light", "lux", "veml", "bh17"] },
    { key: "wifi", label: "Wi-Fi / connectivity module", on: true, hwKeywords: ["esp32", "wifi", "mcu"] },
    { key: "telemetry", label: "Telemetry module", on: true, hwKeywords: ["esp32", "mcu"] },
    { key: "status_led", label: "Status LED module", on: fw.enabledFeatures.statusLed, hwKeywords: ["led"] },
    { key: "button", label: "Pairing button module", on: fw.enabledFeatures.button, hwKeywords: ["button"] },
  ];
  for (const m of fwModules) {
    if (!m.on) continue;
    g.addNode({ id: nid("firmware_module", m.key), nodeType: "firmware_module", label: m.label, title: m.label, description: "", category: "firmware", status: "enabled", priority: "", severity: "", sourceModule: "firmware", sourceId: m.key });
    for (const b of matchBlocks(project.blocks, m.hwKeywords)) {
      g.addEdge(nid("firmware_module", m.key), nid("block", b.id), "depends_on", "inferred_medium", "firmware", "firmware.sensors", `${m.label} depends on hardware block ${b.name}.`);
    }
  }

  // Telemetry fields.
  const allTelemetry = [...input.telemetryContract.telemetryFields, ...input.telemetryContract.statusFields, ...input.telemetryContract.derivedFields];
  for (const f of allTelemetry) {
    g.addNode({ id: nid("telemetry_field", f.name), nodeType: "telemetry_field", label: f.name, title: f.name, description: f.description, category: f.source, status: f.required ? "required" : "optional", priority: "", severity: "", sourceModule: "telemetry", sourceId: f.name, metadata: { source: f.source, future: !!f.future } });
    // Inferred: telemetry field maps to a hardware block by name.
    const kw = telemetryKeywords(f.name);
    if (kw.length) {
      for (const b of matchBlocks(project.blocks, kw)) {
        g.addEdge(nid("telemetry_field", f.name), nid("block", b.id), "maps_to", "inferred_medium", "telemetry", "telemetryField.name", `Telemetry ${f.name} maps to hardware ${b.name}.`);
      }
    }
  }

  for (const pc of input.pcbConstraints) {
    g.addNode({ id: nid("pcb_constraint", pc.id), nodeType: "pcb_constraint", label: pc.title, title: pc.title, description: pc.description, category: pc.category, status: pc.status, priority: pc.priority, severity: pc.severity, sourceModule: "pcb", sourceId: pc.id });
    for (const b of pc.appliesToBlockIds) g.addEdge(nid("pcb_constraint", pc.id), nid("block", b), "constrains", "explicit", "pcb", "pcb.appliesToBlockIds", `PCB constraint ${pc.title} constrains ${b}.`);
    for (const cId of pc.appliesToComponentIds) g.addEdge(nid("pcb_constraint", pc.id), nid("component", cId), "constrains", "explicit", "pcb", "pcb.appliesToComponentIds", `PCB constraint ${pc.title} constrains component ${cId}.`);
  }

  for (const mc of input.mechanicalConstraints) {
    g.addNode({ id: nid("mechanical_constraint", mc.id), nodeType: "mechanical_constraint", label: mc.title, title: mc.title, description: mc.description, category: mc.category, status: "", priority: mc.priority, severity: mc.severity, sourceModule: "mechanical", sourceId: mc.id });
    for (const b of mc.relatedBlockIds) g.addEdge(nid("mechanical_constraint", mc.id), nid("block", b), "constrains", "explicit", "mechanical", "mechanical.relatedBlockIds", `Mechanical constraint ${mc.title} constrains ${b}.`);
    for (const pcId of mc.relatedPcbConstraintIds) g.addEdge(nid("mechanical_constraint", mc.id), nid("pcb_constraint", pcId), "depends_on", "explicit", "mechanical", "mechanical.relatedPcbConstraintIds", `Mechanical constraint ${mc.title} relates to PCB constraint ${pcId}.`);
    for (const fId of mc.relatedFmeaItemIds) g.addEdge(nid("mechanical_constraint", mc.id), nid("fmea_item", fId), "mitigates", "explicit", "mechanical", "mechanical.relatedFmeaItemIds", `Mechanical constraint ${mc.title} mitigates ${fId}.`);
  }

  for (const rule of input.dataQualityRules) {
    g.addNode({ id: nid("sensor_quality_rule", rule.id), nodeType: "sensor_quality_rule", label: rule.ruleCode, title: rule.title, description: rule.description, category: rule.ruleType, status: rule.status, priority: "", severity: rule.severity, sourceModule: "sensorQuality", sourceId: rule.id, metadata: { signal: rule.signal } });
    for (const b of matchBlocks(project.blocks, signalKeywords(rule.signal))) {
      g.addEdge(nid("sensor_quality_rule", rule.id), nid("block", b.id), "validates", "inferred_medium", "sensorQuality", "rule.signal", `Data-quality rule ${rule.ruleCode} validates ${b.name} readings.`);
    }
  }

  for (const tc of input.testPlan.testCases) {
    g.addNode({ id: nid("test_case", tc.id), nodeType: "test_case", label: tc.title, title: tc.title, description: tc.purpose, category: tc.category, status: tc.status, priority: tc.priority, severity: "", sourceModule: "testing", sourceId: tc.id });
    for (const b of tc.relatedBlocks) g.addEdge(nid("test_case", tc.id), nid("block", b), "validates", "explicit", "testing", "test.relatedBlocks", `${tc.title} validates ${b}.`);
    for (const rk of tc.relatedRisks) g.addEdge(nid("test_case", tc.id), nid("risk", rk), "tests", "explicit", "testing", "test.relatedRisks", `${tc.title} tests risk ${rk}.`);
  }

  for (const q of input.pilotPack.qaProcedure) {
    g.addNode({ id: nid("qa_check", q.id), nodeType: "qa_check", label: q.label, title: q.label, description: "", category: "qa", status: "", priority: "", severity: "", sourceModule: "pilot", sourceId: q.id });
  }

  for (const f of input.fmeaItems) {
    g.addNode({ id: nid("fmea_item", f.id), nodeType: "fmea_item", label: f.fmeaCode, title: f.failureMode, description: f.effect, category: f.subsystem, status: f.mitigationStatus, priority: f.dueStage, severity: f.criticality, sourceModule: "fmea", sourceId: f.id, metadata: { rpn: f.rpn } });
    for (const rq of f.linkedRequirementIds) g.addEdge(nid("fmea_item", f.id), nid("requirement", rq), "affected_by", "explicit", "fmea", "fmea.linkedRequirementIds", `${f.fmeaCode} relates to requirement ${rq}.`);
    for (const b of f.linkedBlockIds) g.addEdge(nid("fmea_item", f.id), nid("block", b), "affected_by", "explicit", "fmea", "fmea.linkedBlockIds", `${f.fmeaCode} affects block ${b}.`);
    for (const cId of f.linkedComponentIds) g.addEdge(nid("fmea_item", f.id), nid("component", cId), "affected_by", "explicit", "fmea", "fmea.linkedComponentIds", `${f.fmeaCode} affects component ${cId}.`);
    for (const t of f.linkedTestCaseIds) g.addEdge(nid("test_case", t), nid("fmea_item", f.id), "tests", "explicit", "fmea", "fmea.linkedTestCaseIds", `Test ${t} covers ${f.fmeaCode}.`);
    for (const pcId of f.linkedPcbConstraintIds) g.addEdge(nid("pcb_constraint", pcId), nid("fmea_item", f.id), "mitigates", "explicit", "fmea", "fmea.linkedPcbConstraintIds", `PCB constraint ${pcId} mitigates ${f.fmeaCode}.`);
    for (const rv of f.linkedRevisionIds) g.addEdge(nid("fmea_item", f.id), nid("revision", rv), "belongs_to_revision", "explicit", "fmea", "fmea.linkedRevisionIds", `${f.fmeaCode} tracked in revision ${rv}.`);
  }

  for (const rk of project.risks) {
    g.addNode({ id: nid("risk", rk.id), nodeType: "risk", label: rk.title, title: rk.title, description: rk.description, category: "risk", status: rk.status, priority: "", severity: rk.severity, sourceModule: "risks", sourceId: rk.id });
    for (const b of rk.affectedBlockIds) g.addEdge(nid("risk", rk.id), nid("block", b), "warns_about", "explicit", "risks", "risk.affectedBlockIds", `Risk ${rk.title} affects ${b}.`);
  }

  for (const ef of input.expertFeedbackItems) {
    g.addNode({ id: nid("expert_feedback", ef.id), nodeType: "expert_feedback", label: ef.feedbackCode, title: ef.title, description: ef.summary, category: ef.category, status: ef.status, priority: "", severity: ef.severity, sourceModule: "expertReview", sourceId: ef.id });
    for (const b of ef.relatedBlockIds) g.addEdge(nid("expert_feedback", ef.id), nid("block", b), "reviewed_by", "explicit", "expertReview", "feedback.relatedBlockIds", `${ef.feedbackCode} reviews ${b}.`);
    for (const rq of ef.relatedRequirementIds) g.addEdge(nid("expert_feedback", ef.id), nid("requirement", rq), "reviewed_by", "explicit", "expertReview", "feedback.relatedRequirementIds", `${ef.feedbackCode} reviews requirement ${rq}.`);
    for (const fId of ef.relatedFmeaItemIds) g.addEdge(nid("expert_feedback", ef.id), nid("fmea_item", fId), "documents", "explicit", "expertReview", "feedback.relatedFmeaItemIds", `${ef.feedbackCode} references ${fId}.`);
    for (const rv of ef.relatedRevisionIds) g.addEdge(nid("expert_feedback", ef.id), nid("revision", rv), "belongs_to_revision", "explicit", "expertReview", "feedback.relatedRevisionIds", `${ef.feedbackCode} tracked in revision ${rv}.`);
  }

  for (const rev of input.revisions) {
    g.addNode({ id: nid("revision", rev.id), nodeType: "revision", label: rev.revisionCode, title: rev.name, description: rev.description, category: rev.revisionType, status: rev.status, priority: "", severity: "", sourceModule: "revisions", sourceId: rev.id, createdAt: rev.createdAt, updatedAt: rev.updatedAt });
  }
  for (const ch of input.hardwareChanges) {
    g.addNode({ id: nid("change", ch.id), nodeType: "change", label: ch.changeCode, title: ch.title, description: ch.description, category: ch.changeType, status: ch.status, priority: "", severity: ch.critical ? "critical" : "", sourceModule: "revisions", sourceId: ch.id, metadata: { verificationStatus: ch.verificationStatus } });
    g.addEdge(nid("change", ch.id), nid("revision", ch.revisionId), "belongs_to_revision", "explicit", "revisions", "change.revisionId", `${ch.changeCode} belongs to revision ${ch.revisionId}.`);
    for (const efId of ch.expertFeedbackIds) g.addEdge(nid("change", ch.id), nid("expert_feedback", efId), "changed_by", "explicit", "revisions", "change.expertFeedbackIds", `${ch.changeCode} was driven by feedback ${efId}.`);
    for (const rq of ch.requirementsAffected) g.addEdge(nid("change", ch.id), nid("requirement", rq), "documents", "explicit", "revisions", "change.requirementsAffected", `${ch.changeCode} affects requirement ${rq}.`);
    for (const t of ch.testsAffected) g.addEdge(nid("change", ch.id), nid("test_case", t), "documents", "explicit", "revisions", "change.testsAffected", `${ch.changeCode} affects test ${t}.`);
  }

  for (const a of input.electricalAssumptions) {
    g.addNode({ id: nid("electrical_assumption", a.id), nodeType: "electrical_assumption", label: a.name, title: `${a.name} = ${a.value}${a.unit}`, description: a.notes, category: a.category, status: a.source, priority: "", severity: a.confidence, sourceModule: "electrical", sourceId: a.id });
    for (const b of matchBlocks(project.blocks, assumptionKeywords(a.name))) {
      g.addEdge(nid("electrical_assumption", a.id), nid("block", b.id), "depends_on", "inferred_low", "electrical", "assumption.name", `Assumption ${a.name} relates to ${b.name}.`);
    }
  }
  for (const pc of input.powerConsumers) {
    g.addNode({ id: nid("electrical_assumption", pc.id), nodeType: "electrical_assumption", label: pc.name, title: `${pc.name} (${pc.peakCurrentMa}mA peak)`, description: pc.notes, category: "power_consumer", status: "", priority: "", severity: pc.confidence, sourceModule: "electrical", sourceId: pc.id, metadata: { peakCurrentMa: pc.peakCurrentMa } });
    if (pc.relatedBlockId) g.addEdge(nid("electrical_assumption", pc.id), nid("block", pc.relatedBlockId), "depends_on", "explicit", "electrical", "consumer.relatedBlockId", `${pc.name} draws from ${pc.relatedBlockId}.`);
  }

  for (const area of input.complianceAreas) {
    g.addNode({ id: nid("compliance_item", area.id), nodeType: "compliance_item", label: area.name, title: area.name, description: area.description, category: area.region, status: area.status, priority: area.relevance, severity: "", sourceModule: "compliance", sourceId: area.id });
    for (const feature of area.linkedHardwareFeatures) {
      for (const b of matchBlocks(project.blocks, featureKeywords(feature))) {
        g.addEdge(nid("compliance_item", area.id), nid("block", b.id), "documents", "inferred_low", "compliance", "area.linkedHardwareFeatures", `Compliance area ${area.name} is triggered by ${b.name}.`);
      }
    }
    for (const rId of area.linkedRisks) g.addEdge(nid("compliance_item", area.id), nid("risk", rId), "warns_about", "explicit", "compliance", "area.linkedRisks", `Compliance area ${area.name} relates to risk ${rId}.`);
  }

  for (const mf of input.pilotPack.manufacturingFiles) {
    g.addNode({ id: nid("pilot_artifact", mf.id), nodeType: "pilot_artifact", label: mf.label, title: mf.label, description: mf.notes, category: "manufacturing_file", status: mf.provided ? "provided" : "missing", priority: "", severity: "", sourceModule: "pilot", sourceId: mf.id });
  }
  for (const ri of input.pilotPack.requiredInputs) {
    g.addNode({ id: nid("pilot_artifact", ri.id), nodeType: "pilot_artifact", label: ri.label, title: ri.label, description: "", category: "required_input", status: ri.provided ? "provided" : "missing", priority: "", severity: "", sourceModule: "pilot", sourceId: ri.id });
  }
  input.pilotPack.exportArtifacts.forEach((name, i) => {
    g.addNode({ id: nid("export_artifact", `pilot_${i}`), nodeType: "export_artifact", label: name, title: name, description: "", category: "export", status: "", priority: "", severity: "", sourceModule: "pilot", sourceId: `pilot_${i}` });
  });

  for (const d of project.decisions) {
    g.addNode({ id: nid("decision", d.id), nodeType: "decision", label: d.title, title: d.title, description: d.currentRecommendation, category: d.category, status: d.status, priority: "", severity: d.riskLevel, sourceModule: "decisions", sourceId: d.id });
    for (const b of d.relatedBlocks) g.addEdge(nid("decision", d.id), nid("block", b), "documents", "explicit", "decisions", "decision.relatedBlocks", `Decision "${d.title}" concerns ${b}.`);
    for (const rId of d.relatedRisks) g.addEdge(nid("decision", d.id), nid("risk", rId), "warns_about", "explicit", "decisions", "decision.relatedRisks", `Decision "${d.title}" relates to risk ${rId}.`);
  }

  // ---------- requirement explicit edges (id links) ----------
  for (const r of input.traceabilityRequirements) {
    const rn = nid("requirement", r.id);
    for (const b of r.relatedBlockIds) g.addEdge(rn, nid("block", b), "implements", "explicit", "traceability", "requirement.relatedBlockIds", `${r.requirementCode} is implemented by ${b}.`);
    for (const cId of r.relatedComponentIds) g.addEdge(rn, nid("component", cId), "implements", "explicit", "traceability", "requirement.relatedComponentIds", `${r.requirementCode} is implemented by component ${cId}.`);
    for (const nId of r.relatedNetIds) g.addEdge(rn, nid("net", nId), "constrains", "explicit", "traceability", "requirement.relatedNetIds", `${r.requirementCode} constrains net ${nId}.`);
    for (const pId of r.relatedPinMapIds) g.addEdge(rn, nid("pin", pId), "constrains", "explicit", "traceability", "requirement.relatedPinMapIds", `${r.requirementCode} constrains pin ${pId}.`);
    for (const fm of r.relatedFirmwareModuleIds) g.addEdge(rn, nid("firmware_module", fm), "implements", "explicit", "traceability", "requirement.relatedFirmwareModuleIds", `${r.requirementCode} is implemented by firmware ${fm}.`);
    for (const tf of r.relatedTelemetryFieldIds) g.addEdge(rn, nid("telemetry_field", tf), "documents", "explicit", "traceability", "requirement.relatedTelemetryFieldIds", `${r.requirementCode} documents telemetry ${tf}.`);
    for (const pcId of r.relatedPcbConstraintIds) g.addEdge(rn, nid("pcb_constraint", pcId), "constrains", "explicit", "traceability", "requirement.relatedPcbConstraintIds", `${r.requirementCode} relates to PCB constraint ${pcId}.`);
    for (const t of r.relatedTestCaseIds) g.addEdge(nid("test_case", t), rn, "verifies", "explicit", "traceability", "requirement.relatedTestCaseIds", `Test ${t} verifies ${r.requirementCode}.`);
    for (const q of r.relatedQaCheckIds) g.addEdge(nid("qa_check", q), rn, "verifies", "explicit", "traceability", "requirement.relatedQaCheckIds", `QA check ${q} verifies ${r.requirementCode}.`);
    for (const rk of r.relatedRiskIds) g.addEdge(rn, nid("risk", rk), "warns_about", "explicit", "traceability", "requirement.relatedRiskIds", `${r.requirementCode} carries risk ${rk}.`);
    for (const fId of r.relatedFmeaItemIds) g.addEdge(nid("fmea_item", fId), rn, "affected_by", "explicit", "traceability", "requirement.relatedFmeaItemIds", `${fId} relates to ${r.requirementCode}.`);
    for (const dId of r.relatedDecisionIds) g.addEdge(rn, nid("decision", dId), "derived_from", "explicit", "traceability", "requirement.relatedDecisionIds", `${r.requirementCode} derives from decision ${dId}.`);
    for (const efId of r.relatedExpertFeedbackIds) g.addEdge(nid("expert_feedback", efId), rn, "reviewed_by", "explicit", "traceability", "requirement.relatedExpertFeedbackIds", `${efId} reviews ${r.requirementCode}.`);
    for (const rv of r.relatedRevisionIds) g.addEdge(rn, nid("revision", rv), "belongs_to_revision", "explicit", "traceability", "requirement.relatedRevisionIds", `${r.requirementCode} tracked in ${rv}.`);
  }

  return { nodes: g.nodes, edges: g.edges, generatedAt: new Date().toISOString(), revision: project.revision };
}

// ---------- keyword helpers (deterministic inference) ----------

function telemetryKeywords(name: string): string[] {
  const n = name.toLowerCase();
  if (n.includes("soil")) return ["soil"];
  if (n.includes("temp") || n.includes("humid") || n.includes("rh")) return ["temp", "humid", "rh"];
  if (n.includes("light") || n.includes("lux")) return ["light", "lux"];
  if (n.includes("rssi") || n.includes("wifi")) return ["esp32", "wifi"];
  if (n.includes("batt")) return ["batter"];
  return [];
}

function signalKeywords(signal: string): string[] {
  const s = signal.toLowerCase();
  if (s.includes("soil")) return ["soil"];
  if (s.includes("temp") || s.includes("humid") || s.includes("rh")) return ["temp", "humid", "rh"];
  if (s.includes("light") || s.includes("lux")) return ["light", "lux"];
  return [];
}

function assumptionKeywords(name: string): string[] {
  const n = name.toLowerCase();
  if (n.includes("esp32") || n.includes("wifi") || n.includes("mcu")) return ["esp32", "mcu"];
  if (n.includes("soil")) return ["soil"];
  if (n.includes("regulator") || n.includes("rail") || n.includes("3v3") || n.includes("3.3")) return ["regulator", "power", "usb"];
  return [];
}

function featureKeywords(feature: string): string[] {
  const f = feature.toLowerCase();
  const out: string[] = [];
  if (f.includes("wi-fi") || f.includes("wifi") || f.includes("ble") || f.includes("esp32") || f.includes("radio") || f.includes("antenna")) out.push("esp32", "wifi");
  if (f.includes("usb")) out.push("usb");
  if (f.includes("soil")) out.push("soil");
  if (f.includes("enclosure")) out.push("enclosure");
  return out;
}
