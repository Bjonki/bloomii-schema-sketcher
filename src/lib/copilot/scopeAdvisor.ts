import type { Project } from "@/types/schema";
import type { CopilotActionCard, CopilotResponse } from "./copilotTypes";
import { activeBlocks, blockText, bullets, findBlock, makeAction, makeCard, mentions } from "./templates";

const COPILOT_LINE = "_Copilot is a deterministic reviewer. Not manufacturing-ready; confirm with a qualified engineer._";

type Classification = "Recommended now" | "Test soon" | "Defer" | "Avoid for now";

interface ScopeItem {
  keyword: string;
  label: string;
  classification: Classification;
  why: string;
  substitute: string;
}

const SCOPE_ITEMS: ScopeItem[] = [
  { keyword: "camera", label: "Camera", classification: "Defer", why: "Adds optics, bandwidth, privacy and enclosure complexity with no core-loop value yet.", substitute: "Manual plant notes/photos in the app later." },
  { keyword: "ph", label: "pH sensor", classification: "Defer", why: "Wet chemistry probes drift, need calibration and maintenance.", substitute: "Manual pH strips; add a sensor later if demanded." },
  { keyword: "ec sensor", label: "EC sensor", classification: "Defer", why: "Extra analog frontend + calibration burden for a niche early signal.", substitute: "Manual EC meter later." },
  { keyword: "co2", label: "CO₂ sensor", classification: "Defer", why: "Costly NDIR sensors and airflow assumptions distract from the MVP loop.", substitute: "Skip for MVP; revisit after PMF." },
  { keyword: "automation", label: "Automation / actuators", classification: "Avoid for now", why: "Actuation adds safety, power and liability risk far beyond a monitor.", substitute: "Recommendation alerts in the app." },
  { keyword: "relay", label: "Relays", classification: "Avoid for now", why: "Switching loads (and any mains) introduces safety + certification risk.", substitute: "Alerts only; no switching in MVP." },
  { keyword: "valve", label: "Valves", classification: "Avoid for now", why: "Plumbing + actuation + failure modes not suited to a first monitor.", substitute: "Manual watering + drying alerts." },
  { keyword: "fan control", label: "Fan control", classification: "Avoid for now", why: "Drivers, power and airflow control are out of MVP scope.", substitute: "Ventilation alerts." },
  { keyword: "grow light", label: "Grow-light control", classification: "Avoid for now", why: "High-power switching + safety; not a monitoring feature.", substitute: "Light context readings only." },
  { keyword: "mains", label: "Mains voltage", classification: "Avoid for now", why: "Mains introduces serious safety + certification obligations.", substitute: "USB-C low-voltage only." },
  { keyword: "solar", label: "Solar charging", classification: "Defer", why: "Charge controllers, batteries and placement complexity too early.", substitute: "USB-first main board." },
  { keyword: "smart pod", label: "Wireless smart pods", classification: "Defer", why: "Battery, radio range, sealing, pairing and support burden multiply.", substitute: "One wired soil probe on the main device." },
  { keyword: "gateway", label: "Gateway architecture", classification: "Defer", why: "A second device + protocol adds cost and failure surface.", substitute: "Direct Wi-Fi telemetry from the device." },
  { keyword: "touchscreen", label: "Touchscreen", classification: "Avoid for now", why: "Display + UI stack is unnecessary; the phone app is the UI.", substitute: "Status LED + app." },
  { keyword: "speaker", label: "Speaker / audio", classification: "Avoid for now", why: "Audio adds BOM + enclosure work with little value.", substitute: "LED + app notifications." },
  { keyword: "variant", label: "Multiple board variants", classification: "Defer", why: "Maintaining variants before one board is proven wastes effort.", substitute: "One reviewable board first." },
];

const CLASS_TONE: Record<Classification, CopilotActionCard["severity"]> = {
  "Recommended now": "info",
  "Test soon": "suggestion",
  Defer: "warning",
  "Avoid for now": "critical",
};

/** Detect scope creep and explain each item. */
export function generateScopeCreep(project: Project): CopilotResponse {
  const found: { item: ScopeItem; blockIds: string[] }[] = [];
  for (const item of SCOPE_ITEMS) {
    if (!mentions(project, item.keyword)) continue;
    const blockIds = activeBlocks(project)
      .filter((b) => blockText(b).toLowerCase().includes(item.keyword))
      .map((b) => b.id);
    found.push({ item, blockIds });
  }

  // Battery charger in required scope is a special scope-creep case.
  const chargerBlock = activeBlocks(project).find((b) => /charger/i.test(blockText(b)) && b.status === "required");

  const actions: CopilotActionCard[] = [];
  const lines: string[] = [];

  if (found.length === 0 && !chargerBlock) {
    return {
      intent: "scope_creep",
      content: [
        "## Scope creep check — clean",
        "",
        "I did not detect any hard-excluded features creeping into the active design. Good MVP discipline.",
        "",
        "Keep these deferred until the core value loop (measure → alert → user acts) is validated: camera, pH/EC/CO₂, automation/relays/valves/fans/grow-lights, mains, solar, wireless pods, gateway, touchscreen, speaker, and multiple board variants.",
      ].join("\n"),
      relatedBlockIds: [],
      relatedNetIds: [],
      actions: [],
    };
  }

  lines.push("## Scope creep detected", "");
  for (const { item, blockIds } of found) {
    lines.push(
      `### ${item.label} — **${item.classification}**`,
      `- **Why it's risky:** ${item.why}`,
      `- **Smaller substitute:** ${item.substitute}`,
      "",
    );
    if (blockIds.length > 0) {
      actions.push(
        makeCard({
          title: `Defer "${findBlock(project, blockIds[0])?.name ?? item.label}"`,
          description: `${item.label} is classified "${item.classification}". ${item.substitute}`,
          severity: CLASS_TONE[item.classification],
          actionType: "defer_block",
          relatedBlockIds: blockIds,
          action: makeAction({ actionType: "defer_block", blockId: blockIds[0] }),
        }),
      );
    }
  }

  if (chargerBlock) {
    lines.push(
      "### Battery charger in required scope — **Test soon**",
      "- **Why it's risky:** A full charger adds safety, thermal and certification burden and can stall the first schematic.",
      "- **Smaller substitute:** Keep the main board USB-first; validate battery on a separate feasibility prototype.",
      "",
    );
    actions.push(
      makeCard({
        title: "Mark battery charger as deferred",
        description: "Keep the main board USB-first; move charging to a separate feasibility prototype.",
        severity: "warning",
        actionType: "defer_block",
        relatedBlockIds: [chargerBlock.id],
        action: makeAction({ actionType: "defer_block", blockId: chargerBlock.id }),
      }),
    );
  }

  lines.push("---", COPILOT_LINE);
  return {
    intent: "scope_creep",
    content: lines.join("\n"),
    relatedBlockIds: found.flatMap((f) => f.blockIds),
    relatedNetIds: [],
    actions,
  };
}

/** "What should we remove?" simplification advisor. */
export function generateSimplify(project: Project): CopilotResponse {
  const optional = activeBlocks(project).filter((b) => b.status === "optional" || b.status === "deferred");
  const candidates: string[] = [];
  const actions: CopilotActionCard[] = [];

  for (const b of optional) {
    candidates.push(`**${b.name}** — currently ${b.status}. Keep only if it does not complicate the enclosure or first PCB.`);
  }

  const light = findBlock(project, "light_sensor");
  if (light && light.status !== "excluded") {
    candidates.push("**Light sensor** — contextual, not critical. Drop it if the optical window complicates the enclosure.");
    actions.push(
      makeCard({
        title: "Defer light sensor",
        description: "Light is contextual. Defer if enclosure exposure is hard.",
        severity: "suggestion",
        actionType: "defer_block",
        relatedBlockIds: [light.id],
        action: makeAction({ actionType: "defer_block", blockId: light.id }),
      }),
    );
  }
  const probeSwitch = findBlock(project, "probe_power_switch");
  if (probeSwitch && probeSwitch.status !== "excluded") {
    candidates.push("**Soil probe power switch** — a nice-to-have. Ship always-on probe power first unless corrosion data says otherwise.");
  }
  const battery = findBlock(project, "battery_sense");
  if (battery && battery.status !== "excluded" && battery.status !== "deferred") {
    candidates.push("**Battery sense footprint** — keep as a DNP footprint at most; not required for Rev 0.1.");
  }

  const content = [
    "## Simplify — what to consider removing",
    "",
    "Bloomii's edge is a trustworthy, simple monitor. Every extra part is enclosure, cost, BOM risk and review time. Consider trimming:",
    "",
    candidates.length ? bullets(candidates) : "The active design is already lean — nothing obvious to remove.",
    "",
    "Keep the core loop intact: USB-C power → 3.3V → ESP32 → I2C temp/RH → protected soil ADC → status LED + button → debug/test points.",
    "",
    "---",
    COPILOT_LINE,
  ].join("\n");

  return { intent: "simplify", content, relatedBlockIds: optional.map((b) => b.id), relatedNetIds: [], actions };
}

/** "Should battery be included?" */
export function generateBattery(project: Project): CopilotResponse {
  const battery = findBlock(project, "battery_sense");
  const actions: CopilotActionCard[] = [];
  if (battery && battery.status === "required") {
    actions.push(
      makeCard({
        title: "Mark battery sense as deferred",
        description: "Keep the main board USB-first; battery sense is optional at most for Rev 0.1.",
        severity: "warning",
        actionType: "defer_block",
        relatedBlockIds: [battery.id],
        action: makeAction({ actionType: "defer_block", blockId: battery.id }),
      }),
    );
  }
  const content = [
    "## Should battery be included?",
    "",
    "**Default position: USB-first for Rev 0.1.**",
    "",
    bullets([
      "Battery is **not required** for the first schematic.",
      "An **optional battery-sense footprint** (DNP) may be acceptable.",
      "A **full charger should usually be deferred** to a later revision.",
      "A **separate battery feasibility prototype** is a better way to learn.",
    ]),
    "",
    "**Why:**",
    bullets([
      "ESP32 Wi-Fi current peaks make battery life and regulator sizing tricky.",
      "Charging adds safety, thermal and certification obligations.",
      "Batteries change the enclosure (sealing, swelling, service).",
      "Pilot support burden rises (charge state, dead devices).",
    ]),
    "",
    "**Evidence to gather first:** greenhouse power access, and an acceptable charge/replace interval from real users.",
    "",
    "---",
    COPILOT_LINE,
  ].join("\n");
  return { intent: "battery", content, relatedBlockIds: battery ? [battery.id] : [], relatedNetIds: [], actions };
}

/** "Should light sensor stay in Rev 0.1?" */
export function generateLightSensor(project: Project): CopilotResponse {
  const light = findBlock(project, "light_sensor");
  const actions: CopilotActionCard[] = [];
  if (light && light.status !== "excluded" && !/window|optical|exposure/i.test(blockText(light))) {
    actions.push(
      makeCard({
        title: "Add optical-exposure note to light sensor",
        description: "Document the enclosure window / optical path.",
        severity: "suggestion",
        actionType: "add_note",
        relatedBlockIds: [light.id],
        action: makeAction({ actionType: "add_note", blockId: light.id, note: "Needs an optical window/exposure; treat readings as context only (no PAR/PPFD); test saturation in greenhouse sun." }),
      }),
    );
  }
  const content = [
    "## Should the light sensor stay in Rev 0.1?",
    "",
    "**Default: include if it's simple and enclosure exposure is manageable.**",
    "",
    bullets([
      "Treat light as **contextual, not critical** to the core loop.",
      "**Remove it** if it complicates the enclosure/optical window too much.",
      "**Do not claim PAR/PPFD** — it's relative lux, not plant-grade light.",
      "**Test saturation** in direct greenhouse sun before trusting readings.",
    ]),
    "",
    "It's a cheap I2C part, so keeping it is usually fine — the real cost is the optical window in the enclosure.",
    "",
    "---",
    COPILOT_LINE,
  ].join("\n");
  return { intent: "light_sensor", content, relatedBlockIds: light ? [light.id] : [], relatedNetIds: [], actions };
}
