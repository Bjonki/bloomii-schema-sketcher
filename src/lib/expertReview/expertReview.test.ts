import { describe, expect, it } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import { buildPcbConstraints } from "@/lib/pcb";
import { buildDefaultTestPlan } from "@/lib/testing";
import { buildDefaultBloomiiRequirements } from "@/lib/traceability";
import {
  boardColumns,
  classifyFeedback,
  exportActionRegisterCsv,
  exportExpertReviewSummary,
  generateReviewResponse,
  importFeedback,
  parseFeedbackText,
  summarizeFeedback,
  unresolvedCriticalFeedback,
  type ExpertReviewContext,
} from "./index";

function ctx(): ExpertReviewContext {
  const project = createDefaultBloomiiProject();
  return {
    project,
    requirements: buildDefaultBloomiiRequirements(),
    pcbConstraints: buildPcbConstraints(project),
    testPlan: buildDefaultTestPlan(project),
    currentRevisionId: "rev_0_1",
  };
}

describe("parser", () => {
  it("splits bullets into items", () => {
    const items = parseFeedbackText("- The soil probe goes straight to the ADC.\n- USB-C needs CC resistors.\n- Consider a bigger regulator.");
    expect(items.length).toBe(3);
  });

  it("splits numbered lists", () => {
    const items = parseFeedbackText("1. Antenna keepout is invalid.\n2. Do not use ADC2 with Wi-Fi.");
    expect(items.length).toBe(2);
  });

  it("falls back to sentence splitting for a blob", () => {
    const items = parseFeedbackText("The regulator looks undersized. The temperature sensor sits next to it.");
    expect(items.length).toBe(2);
  });

  it("is deterministic", () => {
    const a = parseFeedbackText("- one\n- two");
    const b = parseFeedbackText("- one\n- two");
    expect(a).toEqual(b);
  });
});

describe("classifier", () => {
  it("classifies a soil-ADC required change", () => {
    const c = classifyFeedback("The soil probe signal should not go straight into the ADC.", ctx());
    expect(c.category).toBe("sensor_soil");
    expect(["required_change", "recommendation"]).toContain(c.feedbackType);
    expect(c.relatedBlockIds).toContain("soil_connector");
    expect(c.relatedRequirementIds.length).toBeGreaterThan(0);
  });

  it("flags critical severity from critical keywords", () => {
    const c = classifyFeedback("The regulator undersized — this will fail during Wi-Fi bursts.", ctx());
    expect(c.severity).toBe("critical");
    expect(c.category).toBe("power");
  });

  it("classifies USB-C CC resistor feedback as power", () => {
    const c = classifyFeedback("USB-C needs correct CC resistors.", ctx());
    expect(c.category).toBe("power");
    expect(c.relatedBlockIds).toContain("usb_power");
  });

  it("detects a question", () => {
    const c = classifyFeedback("Is the antenna keepout large enough?", ctx());
    expect(c.feedbackType).toBe("question");
  });
});

describe("import + actions", () => {
  it("imports feedback into a session with items + proposed actions", () => {
    const result = importFeedback(ctx(), { rawText: "- The soil probe should not go straight into the ADC.\n- Do not use ADC2 while Wi-Fi is active." }, { sessions: [], items: [], actions: [] });
    expect(result.items.length).toBe(2);
    expect(result.session.reviewCode).toBe("ERV-001");
    expect(result.items[0].feedbackCode).toBe("FB-001");
    expect(result.actions.length).toBeGreaterThan(0);
    // Every action links back to a feedback item.
    for (const a of result.actions) expect(result.items.some((i) => i.id === a.feedbackItemId)).toBe(true);
  });

  it("increments codes across imports", () => {
    const first = importFeedback(ctx(), { rawText: "- one issue" }, { sessions: [], items: [], actions: [] });
    const second = importFeedback(ctx(), { rawText: "- another issue" }, { sessions: [first.session], items: first.items, actions: first.actions });
    expect(second.session.reviewCode).toBe("ERV-002");
    expect(second.items[0].feedbackCode).toBe("FB-002");
  });

  it("links imported feedback to the current revision", () => {
    const result = importFeedback(ctx(), { rawText: "- regulator undersized" }, { sessions: [], items: [], actions: [] });
    expect(result.items[0].relatedRevisionIds).toContain("rev_0_1");
  });
});

describe("summaries + board", () => {
  it("summarizes feedback and finds unresolved critical", () => {
    const result = importFeedback(ctx(), { rawText: "- The regulator undersized, this will fail." }, { sessions: [], items: [], actions: [] });
    const summary = summarizeFeedback(result.items, result.actions);
    expect(summary.total).toBe(1);
    expect(unresolvedCriticalFeedback(result.items).length).toBe(summary.unresolvedCritical);
  });

  it("groups items into board columns", () => {
    const result = importFeedback(ctx(), { rawText: "- one\n- two" }, { sessions: [], items: [], actions: [] });
    const cols = boardColumns(result.items);
    expect(cols.find((c) => c.status === "new")!.items.length).toBe(2);
  });
});

describe("exports", () => {
  it("renders summary, action CSV and response document", () => {
    const result = importFeedback(ctx(), { rawText: "- The soil probe should not go straight into the ADC." }, { sessions: [], items: [], actions: [] });
    expect(exportExpertReviewSummary([result.session], result.items)).toContain("# Bloomii Expert Review Summary");
    const csv = exportActionRegisterCsv(result.actions, result.items);
    expect(csv.split("\r\n")[0]).toContain("Action code");
    const resp = generateReviewResponse(result.session, result.items, result.actions, "REV-0.1");
    expect(resp).toContain("# Bloomii Expert Review Response — REV-0.1");
    expect(resp).toContain("## Verification plan");
  });
});
