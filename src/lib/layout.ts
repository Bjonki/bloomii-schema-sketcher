import type {
  Block,
  BlockCategory,
  ElectricalType,
  Net,
  Port,
  PortSide,
  Project,
  SignalClass,
  Zone,
} from "@/types/schema";

/**
 * Pure geometry + theme engine. No React, no DOM — deterministic and testable.
 * Converts the data model into drawable geometry (port positions, orthogonal net
 * routes, zone rectangles) and defines the calm Bloomii colour palette.
 */

export interface Point {
  x: number;
  y: number;
}

export const PORT_STUB = 16;

// ---------- theme ----------

export const SIGNAL_COLOR: Record<SignalClass, string> = {
  power: "#c2410c",
  ground: "#475569",
  i2c: "#2563eb",
  analog: "#7c3aed",
  gpio: "#16a34a",
  uart: "#0891b2",
  reset: "#db2777",
  boot: "#c026d3",
  debug: "#0d9488",
  note: "#94a3b8",
};

export const SIGNAL_DASH: Partial<Record<SignalClass, string>> = {
  note: "3 4",
};

/**
 * Per-signal line style — distinct patterns so experts can read the diagram
 * without a rainbow of colours. width + optional dash.
 */
export const SIGNAL_STROKE: Record<SignalClass, { width: number; dash?: string }> = {
  power: { width: 3 },
  ground: { width: 2.5 },
  i2c: { width: 2 },
  analog: { width: 1.4 },
  gpio: { width: 1.8 },
  uart: { width: 1.8, dash: "6 3" },
  reset: { width: 1.8, dash: "6 3" },
  boot: { width: 1.8, dash: "6 3" },
  debug: { width: 1.8, dash: "6 3" },
  note: { width: 1.4, dash: "2 4" },
};

/** Colour for a port by its electrical type. */
export const ELECTRICAL_COLOR: Record<ElectricalType, string> = {
  power: "#c2410c",
  ground: "#475569",
  digital: "#16a34a",
  analog: "#7c3aed",
  i2c: "#2563eb",
  uart: "#0891b2",
  gpio: "#16a34a",
  reset: "#db2777",
  boot: "#c026d3",
  mechanical: "#94a3b8",
  note: "#94a3b8",
};

export const CATEGORY_COLOR: Record<BlockCategory, string> = {
  power: "#c2410c",
  protection: "#b45309",
  regulation: "#c2410c",
  mcu: "#15803d",
  passives: "#64748b",
  sensor: "#2563eb",
  connector: "#7c3aed",
  analog_frontend: "#7c3aed",
  user_output: "#16a34a",
  user_input: "#16a34a",
  debug: "#0891b2",
  test: "#64748b",
  optional_future: "#94a3b8",
  note: "#94a3b8",
};

export const ZONE_LABEL: Record<Zone, string> = {
  power: "Power Zone",
  mcu: "MCU / Antenna Zone",
  sensor: "Sensor Exposure Zone",
  soil: "Soil Probe / Analog Zone",
  debug: "Debug Zone",
  mechanical: "Mechanical Notes",
};

export const ZONE_FILL: Record<Zone, string> = {
  power: "#fef3c7",
  mcu: "#dcfce7",
  sensor: "#e0f2fe",
  soil: "#ede9fe",
  debug: "#f1f5f9",
  mechanical: "#f0fdf4",
};

export const ZONE_BORDER: Record<Zone, string> = {
  power: "#fcd34d",
  mcu: "#86efac",
  sensor: "#7dd3fc",
  soil: "#c4b5fd",
  debug: "#cbd5e1",
  mechanical: "#bbf7d0",
};

export const ZONE_ORDER: Zone[] = ["power", "mcu", "sensor", "soil", "debug", "mechanical"];

// ---------- ports ----------

function portsBySide(block: Block): Record<PortSide, Port[]> {
  const by: Record<PortSide, Port[]> = { left: [], right: [], top: [], bottom: [] };
  for (const p of block.ports) by[p.side ?? "left"].push(p);
  return by;
}

/** Absolute position of a port on a block. */
export function portPoint(block: Block, port: Port): Point {
  const by = portsBySide(block);
  const side = port.side ?? "left";
  const list = by[side];
  const index = list.findIndex((p) => p.id === port.id);
  const t = port.offset ?? (index + 1) / (list.length + 1);
  switch (side) {
    case "left":
      return { x: block.x, y: block.y + t * block.height };
    case "right":
      return { x: block.x + block.width, y: block.y + t * block.height };
    case "top":
      return { x: block.x + t * block.width, y: block.y };
    case "bottom":
      return { x: block.x + t * block.width, y: block.y + block.height };
  }
}

export function blockPortLayout(block: Block): { port: Port; side: PortSide; point: Point }[] {
  return block.ports.map((port) => ({ port, side: port.side ?? "left", point: portPoint(block, port) }));
}

function normal(side: PortSide): Point {
  switch (side) {
    case "left":
      return { x: -1, y: 0 };
    case "right":
      return { x: 1, y: 0 };
    case "top":
      return { x: 0, y: -1 };
    case "bottom":
      return { x: 0, y: 1 };
  }
}

function findBlock(project: Project, id: string): Block | undefined {
  return project.blocks.find((b) => b.id === id);
}

function findPort(block: Block, id: string): Port | undefined {
  return block.ports.find((p) => p.id === id);
}

/** Orthogonal polyline between a source port and one target port. */
export function routeSegment(
  project: Project,
  sourceBlockId: string,
  sourcePortId: string,
  targetBlockId: string,
  targetPortId: string,
): Point[] | null {
  const sb = findBlock(project, sourceBlockId);
  const tb = findBlock(project, targetBlockId);
  if (!sb || !tb) return null;
  const sp = findPort(sb, sourcePortId);
  const tp = findPort(tb, targetPortId);
  if (!sp || !tp) return null;

  const a = portPoint(sb, sp);
  const b = portPoint(tb, tp);
  const sSide = sp.side ?? "left";
  const tSide = tp.side ?? "left";
  const na = normal(sSide);
  const nb = normal(tSide);
  const sa = { x: a.x + na.x * PORT_STUB, y: a.y + na.y * PORT_STUB };
  const sbp = { x: b.x + nb.x * PORT_STUB, y: b.y + nb.y * PORT_STUB };
  const sHoriz = sSide === "left" || sSide === "right";
  const tHoriz = tSide === "left" || tSide === "right";

  const mid: Point[] = [];
  if (sHoriz && tHoriz) {
    const mx = (sa.x + sbp.x) / 2;
    mid.push({ x: mx, y: sa.y }, { x: mx, y: sbp.y });
  } else if (!sHoriz && !tHoriz) {
    const my = (sa.y + sbp.y) / 2;
    mid.push({ x: sa.x, y: my }, { x: sbp.x, y: my });
  } else if (sHoriz) {
    mid.push({ x: sbp.x, y: sa.y });
  } else {
    mid.push({ x: sa.x, y: sbp.y });
  }
  return dedupe([a, sa, ...mid, sbp, b]);
}

/** All routed segments for a net (one per target). */
export function routeNet(project: Project, netItem: Net): Point[][] {
  const out: Point[][] = [];
  netItem.targetBlockIds.forEach((tb, i) => {
    const tp = netItem.targetPortIds[i];
    const seg = routeSegment(project, netItem.sourceBlockId, netItem.sourcePortId, tb, tp);
    if (seg) out.push(seg);
  });
  return out;
}

export function toPolyline(points: Point[]): string {
  return points.map((p) => `${round(p.x)},${round(p.y)}`).join(" ");
}

export function midpoint(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  const i = Math.floor((points.length - 1) / 2);
  const a = points[i];
  const b = points[i + 1] ?? a;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// ---------- views ----------

export type CanvasView = "system" | "power" | "sensor" | "debug" | "risk";

export const CANVAS_VIEWS: { id: CanvasView; label: string }[] = [
  { id: "system", label: "System View" },
  { id: "power", label: "Power View" },
  { id: "sensor", label: "Sensor View" },
  { id: "debug", label: "Debug View" },
  { id: "risk", label: "Risk View" },
];

export function blockInView(block: Block, view: CanvasView): boolean {
  if (block.status === "excluded") return false;
  switch (view) {
    case "power":
      return ["power", "protection", "regulation", "optional_future"].includes(block.category) || block.category === "mcu";
    case "sensor":
      return ["sensor", "analog_frontend", "connector", "passives", "note"].includes(block.category) || block.category === "mcu";
    case "debug":
      return ["debug", "test", "user_output", "user_input"].includes(block.category) || block.category === "mcu";
    case "risk":
      return block.riskLevel === "high" || block.riskLevel === "critical" || block.category === "note";
    case "system":
    default:
      return true;
  }
}

export function netInView(net: Net, view: CanvasView): boolean {
  switch (view) {
    case "power":
      return net.signalClass === "power" || net.signalClass === "ground";
    case "sensor":
      return net.signalClass === "i2c" || net.signalClass === "analog";
    case "debug":
      return ["uart", "reset", "boot", "debug"].includes(net.signalClass);
    case "risk":
      return (net.riskFlags?.length ?? 0) > 0;
    case "system":
    default:
      return true;
  }
}

/** Visible (non-excluded) blocks for a view. */
export function viewBlocks(project: Project, view: CanvasView): Block[] {
  return project.blocks.filter((b) => blockInView(b, view));
}

// ---------- zones + bounds ----------

export interface ZoneRect {
  zone: Zone;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function zoneRects(blocks: Block[], pad = 26): ZoneRect[] {
  const out: ZoneRect[] = [];
  for (const zone of ZONE_ORDER) {
    const members = blocks.filter((b) => b.zone === zone);
    if (members.length === 0) continue;
    const box = bbox(members);
    out.push({
      zone,
      label: ZONE_LABEL[zone],
      x: box.minX - pad,
      y: box.minY - pad - 16,
      width: box.maxX - box.minX + pad * 2,
      height: box.maxY - box.minY + pad * 2 + 16,
    });
  }
  return out;
}

export function boundsOf(blocks: Block[], pad = 70): { x: number; y: number; width: number; height: number } {
  if (blocks.length === 0) return { x: 0, y: 0, width: 1000, height: 700 };
  const box = bbox(blocks);
  return {
    x: box.minX - pad,
    y: box.minY - pad,
    width: box.maxX - box.minX + pad * 2,
    height: box.maxY - box.minY + pad * 2,
  };
}

function bbox(blocks: Block[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of blocks) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return { minX, minY, maxX, maxY };
}

// ---------- callouts ----------

export interface Callout {
  id: string;
  text: string;
  blockId: string;
}

export const CALLOUTS: Callout[] = [
  { id: "co_antenna", text: "Keep ESP32 antenna clear", blockId: "esp32" },
  { id: "co_temp", text: "Keep temp/RH away from heat", blockId: "temp_humidity" },
  { id: "co_light", text: "Light sensor needs exposure/window", blockId: "light_sensor" },
  { id: "co_soil", text: "Soil probe input needs protection/filtering", blockId: "soil_protection" },
  { id: "co_mains", text: "No mains voltage in MVP", blockId: "usb_power" },
];

/** Per-view callouts. Callouts whose block is not visible are skipped by the renderer. */
export const VIEW_CALLOUTS: Record<CanvasView, Callout[]> = {
  system: CALLOUTS,
  power: [
    { id: "pw_cc", text: "USB-C needs CC resistors", blockId: "usb_power" },
    { id: "pw_peak", text: "Size regulator for ESP32 Wi-Fi peaks", blockId: "regulator" },
    { id: "pw_tp", text: "Test points: TP_5V · TP_3V3 · TP_GND", blockId: "regulator" },
  ],
  sensor: [
    { id: "se_temp", text: "Temp/RH needs airflow + splash protection", blockId: "temp_humidity" },
    { id: "se_light", text: "Light needs exposure/window", blockId: "light_sensor" },
    { id: "se_filter", text: "Soil input needs filtering/protection", blockId: "soil_protection" },
    { id: "se_adc1", text: "Soil should use an ADC1 pin", blockId: "esp32" },
  ],
  debug: [
    { id: "db_reach", text: "Keep debug access reachable after assembly", blockId: "debug_header" },
    { id: "db_tp", text: "Label test points clearly", blockId: "test_points" },
    { id: "db_prog", text: "Do not hide programming access in pilot units", blockId: "esp32" },
  ],
  risk: CALLOUTS,
};

/** Nets that touch a block (as source or target). */
export function connectedNets(project: Project, blockId: string): Net[] {
  return project.nets.filter((n) => n.sourceBlockId === blockId || n.targetBlockIds.includes(blockId));
}

// ---------- deterministic auto-layout ----------

const COLUMN_X = [60, 470, 920, 1340];
const AUTO_TOP = 110;
const AUTO_GAP = 44;
const ZONE_COLUMN: Record<Zone, number> = {
  power: 0,
  mcu: 1,
  sensor: 2,
  soil: 2,
  debug: 3,
  mechanical: 3,
};
const ZONE_RANK: Record<Zone, number> = {
  power: 0,
  mcu: 0,
  sensor: 0,
  soil: 1,
  debug: 0,
  mechanical: 1,
};

/**
 * Deterministic auto-layout by zone. Columns left→right: Power → MCU →
 * Sensor/Soil → Debug/Mechanical. Blocks stack vertically within a column.
 * Excluded blocks are left untouched. Returns new positions to apply.
 */
export function autoLayout(project: Project): { id: string; x: number; y: number }[] {
  const columns: Record<number, Block[]> = { 0: [], 1: [], 2: [], 3: [] };
  for (const b of project.blocks) {
    if (b.status === "excluded") continue;
    columns[ZONE_COLUMN[b.zone]].push(b);
  }
  const result: { id: string; x: number; y: number }[] = [];
  for (const col of [0, 1, 2, 3]) {
    const list = columns[col]
      .slice()
      .sort((a, b) => ZONE_RANK[a.zone] - ZONE_RANK[b.zone] || a.id.localeCompare(b.id));
    let y = AUTO_TOP;
    for (const b of list) {
      result.push({ id: b.id, x: COLUMN_X[col], y });
      y += b.height + AUTO_GAP;
    }
  }
  return result;
}

function dedupe(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) out.push(p);
  }
  return out;
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}
