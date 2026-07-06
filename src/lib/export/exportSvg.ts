import type { Project } from "@/types/schema";
import {
  CALLOUTS,
  CATEGORY_COLOR,
  ELECTRICAL_COLOR,
  SIGNAL_COLOR,
  SIGNAL_DASH,
  ZONE_BORDER,
  ZONE_FILL,
  blockPortLayout,
  boundsOf,
  midpoint,
  netInView,
  routeNet,
  toPolyline,
  viewBlocks,
  zoneRects,
  type CanvasView,
} from "@/lib/layout";
import { EXPORT_DISCLAIMER } from "./exportTypes";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ---------- live-canvas registry ----------

let liveCanvasSvg: SVGSVGElement | null = null;

/** SchematicCanvas registers its rendered <svg> so the export can serialize it. */
export function registerCanvasSvg(el: SVGSVGElement | null): void {
  liveCanvasSvg = el;
}

/** Serialize a live SVG element into a standalone, downloadable document. */
export function serializeSvgElement(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  const body = new XMLSerializer().serializeToString(clone);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- ${EXPORT_DISCLAIMER} -->\n${body}`;
}

// ---------- deterministic builder ----------

/** Build a self-contained SVG document string for a given view. */
export function buildSvg(project: Project, view: CanvasView = "system"): string {
  const blocks = viewBlocks(project, view);
  const ids = new Set(blocks.map((b) => b.id));
  const nets = project.nets.filter((n) => netInView(n, view) && ids.has(n.sourceBlockId));
  const bounds = boundsOf(blocks, 80);
  const zones = zoneRects(blocks);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const P: string[] = [];

  P.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  P.push(`<!-- ${EXPORT_DISCLAIMER} -->`);
  P.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y - 74} ${bounds.width} ${bounds.height + 150}" font-family="Inter, system-ui, sans-serif">`);
  P.push(`<rect x="${bounds.x}" y="${bounds.y - 74}" width="${bounds.width}" height="${bounds.height + 150}" fill="#f8fafc"/>`);

  P.push(`<text x="${bounds.x + 24}" y="${bounds.y - 44}" font-size="20" font-weight="700" fill="#14532d">Bloomii MVP Hardware Architecture</text>`);
  P.push(`<text x="${bounds.x + 24}" y="${bounds.y - 26}" font-size="12" fill="#334155">${esc(project.revision)} · ${view} view · ${new Date().toISOString().slice(0, 10)}</text>`);
  P.push(`<text x="${bounds.x + 24}" y="${bounds.y - 10}" font-size="11" fill="#dc2626">Architecture sketch — not manufacturing-ready</text>`);

  P.push(`<text x="${cx}" y="${cy}" font-size="${Math.max(26, bounds.width / 24)}" font-weight="800" fill="#94a3b8" opacity="0.09" text-anchor="middle" transform="rotate(-24 ${cx} ${cy})">ARCHITECTURE SKETCH — NOT MANUFACTURING-READY</text>`);

  for (const z of zones) {
    P.push(`<rect x="${z.x}" y="${z.y}" width="${z.width}" height="${z.height}" rx="14" fill="${ZONE_FILL[z.zone]}" stroke="${ZONE_BORDER[z.zone]}" stroke-width="1.5" opacity="0.55"/>`);
    P.push(`<text x="${z.x + 12}" y="${z.y + 18}" font-size="12" font-weight="600" fill="#64748b">${esc(z.label)}</text>`);
  }

  for (const n of nets) {
    const color = SIGNAL_COLOR[n.signalClass];
    const dash = SIGNAL_DASH[n.signalClass] ? ` stroke-dasharray="${SIGNAL_DASH[n.signalClass]}"` : "";
    const segs = routeNet(project, n).filter((seg) => seg.length > 0);
    segs.forEach((seg, i) => {
      P.push(`<polyline points="${toPolyline(seg)}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"${dash} opacity="0.85"/>`);
      if (i === 0 && n.signalClass !== "ground" && n.signalClass !== "power") {
        const m = midpoint(seg);
        P.push(`<text x="${m.x}" y="${m.y - 3}" font-size="9" text-anchor="middle" fill="${color}">${esc(n.name)}</text>`);
      }
    });
  }

  for (const b of blocks) {
    const accent = CATEGORY_COLOR[b.category];
    const optional = b.status === "optional" || b.status === "deferred";
    P.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="10" fill="#ffffff" stroke="${accent}" stroke-width="1.75"${optional ? ' stroke-dasharray="5 4"' : ""}/>`);
    P.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="24" rx="10" fill="${accent}" opacity="0.12"/>`);
    P.push(`<text x="${b.x + 10}" y="${b.y + 16}" font-size="11" font-weight="700" fill="${accent}">${esc(b.name)}</text>`);
    if (b.riskLevel === "high" || b.riskLevel === "critical") {
      P.push(`<circle cx="${b.x + b.width - 12}" cy="${b.y + 12}" r="6" fill="${b.riskLevel === "critical" ? "#dc2626" : "#d97706"}"/>`);
      P.push(`<text x="${b.x + b.width - 12}" y="${b.y + 15.5}" font-size="9" font-weight="700" fill="#fff" text-anchor="middle">!</text>`);
    }
    for (const { port, side, point } of blockPortLayout(b)) {
      P.push(`<circle cx="${point.x}" cy="${point.y}" r="3.2" fill="${ELECTRICAL_COLOR[port.electricalType]}"/>`);
      const anchor = side === "left" ? "start" : side === "right" ? "end" : "middle";
      const lx = side === "left" ? point.x + 6 : side === "right" ? point.x - 6 : point.x;
      const ly = side === "top" ? point.y + 10 : side === "bottom" ? point.y - 4 : point.y + 3;
      P.push(`<text x="${lx}" y="${ly}" font-size="8" text-anchor="${anchor}" fill="#475569">${esc(port.label)}</text>`);
    }
  }

  for (const co of CALLOUTS) {
    const b = blocks.find((bl) => bl.id === co.blockId);
    if (!b) continue;
    const bx = b.x + b.width / 2;
    const by = b.y - 10;
    P.push(`<rect x="${bx - 96}" y="${by - 16}" width="192" height="18" rx="9" fill="#fff7ed" stroke="#fdba74" stroke-width="1"/>`);
    P.push(`<text x="${bx}" y="${by - 3}" font-size="9" text-anchor="middle" fill="#c2410c">⚠ ${esc(co.text)}</text>`);
  }

  P.push("</svg>");
  return P.join("\n");
}

/**
 * Preferred SVG export: serialize the live canvas if it is mounted (captures the
 * exact current view), otherwise fall back to the deterministic builder.
 */
export function exportSvg(project: Project, view: CanvasView = "system"): string {
  if (liveCanvasSvg) {
    try {
      return serializeSvgElement(liveCanvasSvg);
    } catch {
      /* fall through to deterministic */
    }
  }
  return buildSvg(project, view);
}
