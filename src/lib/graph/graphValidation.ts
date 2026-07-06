import type {
  GraphHealthIssue,
  GraphIndex,
  GraphNode,
  HardwareGraph,
  HealthSeverity,
  NodeType,
  RelationshipType,
} from "./graphTypes";
import { incoming, nodesOfType, outgoing } from "./graphIndex";

export interface GraphHealthContext {
  hardExclusions: string[];
}

const RESOLVED_FEEDBACK = new Set(["accepted", "implemented", "verified", "rejected", "deferred"]);
const RESOLVED_MITIGATION = new Set(["implemented", "verified"]);
const SYSTEM_TELEMETRY = ["device_id", "firmware_version", "timestamp", "uptime", "payload_version", "boot_count", "free_heap", "rssi_dbm"];

function matches(node: GraphNode, keywords: string[]): boolean {
  const hay = `${node.sourceId} ${node.label} ${node.title}`.toLowerCase();
  return keywords.some((k) => hay.includes(k));
}

function blocksByKeyword(index: GraphIndex, keywords: string[]): GraphNode[] {
  return [...nodesOfType(index, "block"), ...nodesOfType(index, "connector")].filter((b) => b.status !== "excluded" && matches(b, keywords));
}

function hasOutgoing(index: GraphIndex, nodeId: string, rel: RelationshipType, targetType?: NodeType): boolean {
  return outgoing(index, nodeId).some((e) => e.relationshipType === rel && (!targetType || index.nodesById.get(e.targetNodeId)?.nodeType === targetType));
}

function hasIncoming(index: GraphIndex, nodeId: string, rel: RelationshipType, sourceType?: NodeType): boolean {
  return incoming(index, nodeId).some((e) => e.relationshipType === rel && (!sourceType || index.nodesById.get(e.sourceNodeId)?.nodeType === sourceType));
}

/** Run all 24 relationship-driven health rules. Deterministic. */
export function getGraphHealthIssues(index: GraphIndex, graph: HardwareGraph, ctx: GraphHealthContext): GraphHealthIssue[] {
  const out: GraphHealthIssue[] = [];
  let counter = 0;
  const push = (ruleId: string, severity: HealthSeverity, title: string, description: string, nodeIds: string[], recommendation: string, relatedModule: string) => {
    out.push({ id: `gh_${counter++}`, ruleId, severity, title, description, nodeIds, edgeIds: [], recommendation, relatedModule });
  };

  const requirements = nodesOfType(index, "requirement");
  const blocks = [...nodesOfType(index, "block"), ...nodesOfType(index, "connector")].filter((b) => b.status !== "excluded");

  // 1. Requirement with no implementation.
  for (const r of requirements) {
    if (!hasOutgoing(index, r.id, "implements")) push("req_no_impl", "warning", "Requirement has no implementation", `${r.label} is not linked to any block, component or firmware that implements it.`, [r.id], "Link the requirement to the hardware/firmware that implements it.", "traceability");
  }
  // 2. Requirement with no verifying test.
  for (const r of requirements) {
    if (!hasIncoming(index, r.id, "verifies")) push("req_no_test", "warning", "Requirement has no verifying test", `${r.label} has no test or QA check that verifies it.`, [r.id], "Add a test case (or QA check) that verifies the requirement.", "testing");
  }
  // 3. Must requirement with no linked risk/FMEA.
  for (const r of requirements.filter((x) => x.priority === "must")) {
    const hasRisk = hasOutgoing(index, r.id, "warns_about", "risk");
    const hasFmea = hasIncoming(index, r.id, "affected_by", "fmea_item");
    if (!hasRisk && !hasFmea) push("must_no_risk", "info", "Must requirement has no risk/FMEA", `${r.label} is a must requirement with no linked risk or FMEA item.`, [r.id], "Add a risk or FMEA item for this critical requirement.", "fmea");
  }
  // 4. Hardware block with no requirement.
  for (const b of blocks) {
    if (b.nodeType === "connector") continue;
    if (!hasIncoming(index, b.id, "implements", "requirement")) push("block_no_req", "warning", "Block has no requirement", `${b.label} is not traced to any requirement.`, [b.id], "Link the block to the requirement(s) it satisfies.", "traceability");
  }
  // 5. Component with no block.
  for (const c of nodesOfType(index, "component")) {
    if (!hasOutgoing(index, c.id, "depends_on", "block")) push("comp_no_block", "error", "Component has no block", `${c.label} is not attached to any hardware block.`, [c.id], "Assign the component to a hardware block.", "bom");
  }
  // 6. Net with missing source or target.
  for (const n of nodesOfType(index, "net")) {
    const hasSource = hasIncoming(index, n.id, "produces");
    const hasTarget = hasOutgoing(index, n.id, "consumes");
    if (!hasSource || !hasTarget) push("net_incomplete", "error", "Net missing source or target", `${n.label} is missing ${!hasSource ? "a source" : "a target"} connection.`, [n.id], "Complete the net's source/target block connections.", "architecture");
  }
  // 7. Telemetry field with no hardware/firmware source.
  for (const t of nodesOfType(index, "telemetry_field")) {
    if (SYSTEM_TELEMETRY.includes(t.sourceId.toLowerCase()) || t.metadata.future === true) continue;
    const mapped = hasOutgoing(index, t.id, "maps_to", "block");
    const produced = hasIncoming(index, t.id, "produces");
    if (!mapped && !produced) push("tele_no_source", "warning", "Telemetry field has no hardware source", `${t.label} does not map to any hardware block or firmware source.`, [t.id], "Map the telemetry field to the sensor/hardware that produces it, or mark it derived/system.", "telemetry");
  }
  // 8. Firmware module with no hardware support.
  for (const f of nodesOfType(index, "firmware_module")) {
    if (!hasOutgoing(index, f.id, "depends_on", "block")) push("fw_no_hw", "warning", "Firmware module has no hardware support", `${f.label} has no supporting hardware block.`, [f.id], "Confirm the hardware that backs this firmware module (or disable it).", "firmware");
  }
  // 9. Test case with no linked requirement or FMEA.
  for (const t of nodesOfType(index, "test_case")) {
    const verifiesReq = hasOutgoing(index, t.id, "verifies", "requirement");
    const testsFmea = hasOutgoing(index, t.id, "tests", "fmea_item");
    if (!verifiesReq && !testsFmea) push("test_orphan", "warning", "Test has no requirement or FMEA", `${t.label} is not linked to a requirement or FMEA item.`, [t.id], "Link the test to the requirement or failure mode it covers.", "testing");
  }
  // 10. FMEA item with no mitigation.
  for (const f of nodesOfType(index, "fmea_item")) {
    const mitigated = RESOLVED_MITIGATION.has(f.status) || hasIncoming(index, f.id, "mitigates");
    if (!mitigated) push("fmea_no_mitigation", "warning", "FMEA item has no mitigation", `${f.label} (${f.title}) has no mitigation link or implemented mitigation.`, [f.id], "Add a mitigation (PCB constraint, test or design change).", "fmea");
  }
  // 11. Critical FMEA item with no linked test.
  for (const f of nodesOfType(index, "fmea_item").filter((x) => x.severity === "critical")) {
    if (!hasIncoming(index, f.id, "tests")) push("crit_fmea_no_test", "error", "Critical FMEA has no test", `${f.label} is critical but has no test covering it.`, [f.id], "Add a test that detects this critical failure mode.", "fmea");
  }
  // 12. Expert feedback critical/major unresolved.
  for (const e of nodesOfType(index, "expert_feedback").filter((x) => (x.severity === "critical" || x.severity === "major") && !RESOLVED_FEEDBACK.has(x.status))) {
    push("feedback_unresolved", e.severity === "critical" ? "critical" : "error", "Unresolved expert feedback", `${e.label} (${e.severity}) is still unresolved.`, [e.id], "Resolve, defer with rationale, or accept the risk before PCB.", "expertReview");
  }
  // 13. Revision change with no verification.
  for (const c of nodesOfType(index, "change")) {
    const vs = String(c.metadata.verificationStatus ?? "");
    if (vs === "not_verified" || vs === "failed") push("change_unverified", "warning", "Change not verified", `${c.label} is ${vs.replace("_", " ")}.`, [c.id], "Define and run a verification method for the change.", "revisions");
  }
  // 14. Pilot QA check with no requirement/test.
  for (const q of nodesOfType(index, "qa_check")) {
    if (!hasOutgoing(index, q.id, "verifies")) push("qa_orphan", "info", "QA check has no requirement/test", `${q.label} is not linked to a requirement or test.`, [q.id], "Link the QA check to the requirement/test it enforces.", "pilot");
  }
  // 15. Excluded feature present as required block.
  const exclusions = ctx.hardExclusions.map((x) => x.toLowerCase()).filter(Boolean);
  for (const b of blocks.filter((x) => x.status === "required")) {
    if (exclusions.some((kw) => matches(b, [kw]))) push("excluded_required", "error", "Excluded feature present as required", `${b.label} matches an excluded feature but is marked required.`, [b.id], "Remove the excluded feature from required hardware, or update the exclusion.", "architecture");
  }
  // 16. Battery charger present while USB-first decision active.
  const chargerBlocks = blocksByKeyword(index, ["charg"]).concat(blocks.filter((b) => matches(b, ["batter"]) && (b.status === "required" || b.status === "optional")));
  const usbFirst = nodesOfType(index, "decision").some((d) => matches(d, ["usb"]) || (matches(d, ["power", "batter"]) && (d.status === "avoid_for_now" || d.status === "decided" || d.status === "recommended_now")));
  if (chargerBlocks.length > 0 && usbFirst) push("battery_vs_usb", "warning", "Battery charger vs USB-first decision", "A battery/charger block is present while a USB-first decision is active.", chargerBlocks.map((b) => b.id), "Reconcile the battery decision or open the battery compliance/safety path.", "decisions");
  // 17. Light sensor present but no optical/mechanical constraint.
  for (const b of blocksByKeyword(index, ["light", "lux"])) {
    const optical = nodesOfType(index, "mechanical_constraint").some((m) => matches(m, ["optical", "light", "lux", "window"]));
    if (!optical) push("light_no_optical", "warning", "Light sensor without optical plan", `${b.label} has no optical/mechanical exposure constraint.`, [b.id], "Add an enclosure optical-exposure constraint for the light sensor.", "mechanical");
  }
  // 18. Temp/RH sensor present but no airflow constraint.
  for (const b of blocksByKeyword(index, ["temp", "humid", "rh"])) {
    const airflow = nodesOfType(index, "mechanical_constraint").some((m) => matches(m, ["airflow", "vent", "temp", "humid"]));
    if (!airflow) push("temp_no_airflow", "warning", "Temp/RH sensor without airflow plan", `${b.label} has no airflow/mechanical constraint.`, [b.id], "Add an enclosure airflow constraint for the temp/RH sensor.", "mechanical");
  }
  // 19. ESP32 Wi-Fi present but no antenna PCB constraint.
  for (const b of blocksByKeyword(index, ["esp32", "wifi", "mcu"])) {
    const antenna = nodesOfType(index, "pcb_constraint").some((p) => matches(p, ["antenna", "keepout", "rf"]));
    if (!antenna) { push("esp32_no_antenna", "warning", "Wi-Fi MCU without antenna constraint", `${b.label} has no antenna/keepout PCB constraint.`, [b.id], "Add an antenna keepout PCB constraint for the Wi-Fi module.", "pcb"); break; }
  }
  // 20. Soil probe present but no analog protection/filter.
  const soilBlocks = blocksByKeyword(index, ["soil"]);
  if (soilBlocks.length > 0) {
    const protection = blocks.some((b) => matches(b, ["protect", "filter", "analog"]));
    if (!protection) push("soil_no_protection", "warning", "Soil probe without analog protection", "A soil probe is present but there is no analog protection/filter block.", soilBlocks.map((b) => b.id), "Add a soil analog protection/filter block before the ADC.", "architecture");
  }
  // 21. Soil probe present but no dry/wet calibration test.
  if (soilBlocks.length > 0) {
    const dryWet = nodesOfType(index, "test_case").some((t) => matches(t, ["dry", "wet", "soil calibrat"]));
    if (!dryWet) push("soil_no_drywet", "warning", "Soil probe without dry/wet test", "A soil probe is present but there is no dry/wet calibration test.", soilBlocks.map((b) => b.id), "Add a soil dry/wet calibration test case.", "testing");
  }
  // 22. Sensor telemetry present but no data quality rule.
  for (const [kw, signal] of [["soil", "soil"], ["temp", "temp"], ["light", "light"]] as const) {
    const hasField = nodesOfType(index, "telemetry_field").some((t) => matches(t, [kw]));
    const hasRule = nodesOfType(index, "sensor_quality_rule").some((r) => matches(r, [signal]) || String(r.metadata.signal ?? "").toLowerCase().includes(signal));
    if (hasField && !hasRule) push("sensor_no_dq_rule", "warning", "Sensor telemetry without data-quality rule", `${signal} telemetry exists but has no data-quality rule.`, [], `Add a data-quality rule for ${signal} readings.`, "sensorQuality");
  }
  // 23. Compliance area triggered by hardware feature but not tracked.
  for (const c of nodesOfType(index, "compliance_item")) {
    const triggered = hasOutgoing(index, c.id, "documents", "block") || hasOutgoing(index, c.id, "constrains", "block");
    if (triggered && c.status === "not_started") push("compliance_untracked", "info", "Triggered compliance area not started", `${c.label} is triggered by hardware but is still not started.`, [c.id], "Move the compliance area to at least awareness.", "compliance");
  }
  // 24. Export artifact possibly stale.
  const staleChange = nodesOfType(index, "change").some((c) => { const vs = String(c.metadata.verificationStatus ?? ""); return vs === "not_verified" || vs === "failed"; });
  const exportNodes = nodesOfType(index, "export_artifact");
  if (exportNodes.length > 0 && staleChange) push("export_stale", "info", "Export artifacts may be stale", "Export artifacts exist while unverified changes are pending — regenerate before sharing.", exportNodes.map((e) => e.id), "Regenerate the execution pack after verifying pending changes.", "export");

  void graph;
  return out;
}
