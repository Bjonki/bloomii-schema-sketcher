import { describe, expect, it } from "vitest";
import { buildDefaultCockpitInput } from "@/lib/cockpit";
import {
  buildDefaultBloomiiRules,
  buildRuleContext,
  evaluateRules,
  exportDesignRuleResultsCsv,
  exportStageReadinessBlockers,
  newSuppression,
  type RuleStage,
} from "./index";

function evalAt(stage: RuleStage, mutate?: (input: ReturnType<typeof buildDefaultCockpitInput>) => void, suppressions = [] as ReturnType<typeof newSuppression>[]) {
  const input = buildDefaultCockpitInput();
  mutate?.(input);
  const ctx = buildRuleContext(input, stage, suppressions);
  return evaluateRules(buildDefaultBloomiiRules(), ctx);
}

describe("rule engine", () => {
  it("evaluates the default rule set deterministically", () => {
    const a = evalAt("expert_review");
    const b = evalAt("expert_review");
    expect(a.results.map((r) => `${r.ruleCode}:${r.status}`)).toEqual(b.results.map((r) => `${r.ruleCode}:${r.status}`));
    expect(a.results.length).toBeGreaterThan(40);
  });

  it("produces a summary with status counts", () => {
    const { summary } = evalAt("expert_review");
    expect(summary.totalRules).toBeGreaterThan(0);
    expect(summary.pass + summary.fail + summary.warning + summary.suppressed + summary.notApplicable).toBe(summary.totalRules);
  });

  it("flags a required automation block as a critical scope failure", () => {
    const { results } = evalAt("expert_review", (input) => {
      input.project.blocks.push({ id: "relay_out", name: "Relay Automation Output", category: "user_output", status: "required", priority: "must", zone: "power", x: 0, y: 0, width: 100, height: 60, ports: [], candidateComponents: [], riskLevel: "low", layoutHints: [], schematicHints: [], validationTags: [] });
    });
    const scope = results.find((r) => r.ruleCode === "RULE-SCOPE-001");
    expect(scope?.status).toBe("fail");
    expect(scope?.severity).toBe("critical");
  });

  it("is stage-aware: a non-critical fail is a warning before its blocking stage", () => {
    // RULE-PWR-001 (USB-C input) applies from concept and blocks pcb_prep; remove USB blocks to make it fail.
    const removeUsb = (input: ReturnType<typeof buildDefaultCockpitInput>) => { input.project.blocks = input.project.blocks.filter((b) => !/usb/i.test(`${b.id} ${b.name}`)); };
    const atConcept = evalAt("concept", removeUsb);
    const atPcb = evalAt("pcb_prep", removeUsb);
    const cRes = atConcept.results.find((r) => r.ruleCode === "RULE-PWR-001");
    const pRes = atPcb.results.find((r) => r.ruleCode === "RULE-PWR-001");
    expect(cRes?.status).toBe("warning");
    expect(pRes?.status).toBe("fail");
  });

  it("suppresses a failing rule with an active suppression", () => {
    const supp = newSuppression({ ruleId: "RULE-TEL-001", reason: "accepted", expiresAtStage: "never" });
    const { results } = evalAt("pcb_prep", (input) => { input.telemetryContract.payloadVersion = ""; input.telemetryContract.telemetryFields = input.telemetryContract.telemetryFields.filter((f) => !/payload_version/i.test(f.name)); }, [supp]);
    const tel = results.find((r) => r.ruleCode === "RULE-TEL-001");
    expect(tel?.status).toBe("suppressed");
    expect(tel?.suppressionId).toBe(supp.id);
  });
});

describe("rule exports", () => {
  it("results CSV has a header and one row per result", () => {
    const { results } = evalAt("expert_review");
    const csv = exportDesignRuleResultsCsv(results).split("\r\n");
    expect(csv[0]).toContain("Rule");
    expect(csv).toHaveLength(results.length + 1);
  });

  it("stage readiness export lists blocking stages", () => {
    const { results } = evalAt("pcb_prep");
    const md = exportStageReadinessBlockers(results);
    expect(md).toContain("Blocks PCB prep");
  });
});
