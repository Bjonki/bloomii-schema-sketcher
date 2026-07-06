import { describe, it, expect } from "vitest";
import { createDefaultBloomiiProject } from "@/data/defaultProject";
import {
  CANVAS_VIEWS,
  SIGNAL_STROKE,
  VIEW_CALLOUTS,
  autoLayout,
  connectedNets,
} from "@/lib/layout";
import type { SignalClass } from "@/types/schema";

const project = createDefaultBloomiiProject();

describe("auto-layout", () => {
  it("is deterministic and covers every non-excluded block", () => {
    const a = autoLayout(project);
    const b = autoLayout(project);
    expect(a).toEqual(b);
    const nonExcluded = project.blocks.filter((bl) => bl.status !== "excluded").length;
    expect(a.length).toBe(nonExcluded);
  });

  it("places the power zone left of the MCU zone", () => {
    const pos = new Map(autoLayout(project).map((p) => [p.id, p]));
    expect(pos.get("usb_power")!.x).toBeLessThan(pos.get("esp32")!.x);
    expect(pos.get("esp32")!.x).toBeLessThan(pos.get("temp_humidity")!.x);
  });
});

describe("theme + callouts", () => {
  it("has a stroke style for every signal class", () => {
    const classes: SignalClass[] = ["power", "ground", "i2c", "analog", "gpio", "uart", "reset", "boot", "debug", "note"];
    for (const c of classes) {
      expect(SIGNAL_STROKE[c].width).toBeGreaterThan(0);
    }
  });

  it("has callouts for every canvas view", () => {
    for (const v of CANVAS_VIEWS) {
      expect(Array.isArray(VIEW_CALLOUTS[v.id])).toBe(true);
    }
  });
});

describe("connected nets", () => {
  it("finds the nets touching the ESP32", () => {
    const nets = connectedNets(project, "esp32");
    expect(nets.length).toBeGreaterThan(3);
    expect(nets.every((n) => n.sourceBlockId === "esp32" || n.targetBlockIds.includes("esp32"))).toBe(true);
  });
});
