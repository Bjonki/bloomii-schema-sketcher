import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  LayoutGrid,
  Grid3x3,
  Type,
  Eye,
  EyeOff,
  ShieldAlert,
  Download,
  Copy,
  Check,
} from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { validateProject } from "@/lib/validation";
import {
  CANVAS_VIEWS,
  SIGNAL_COLOR,
  SIGNAL_STROKE,
  ZONE_BORDER,
  ZONE_FILL,
  VIEW_CALLOUTS,
  boundsOf,
  connectedNets,
  midpoint,
  netInView,
  routeSegment,
  toPolyline,
  viewBlocks,
  zoneRects,
  type Point,
} from "@/lib/layout";
import { serializeSvgElement, registerCanvasSvg, downloadTextFile, copyToClipboard, makeFilename } from "@/lib/export";
import type { Block } from "@/types/schema";
import { BlockNode } from "./BlockNode";

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function CtrlButton({ active, onClick, title, children }: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
        active ? "border-greenhouse-400 bg-greenhouse-50 text-greenhouse-700" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
      }`}
    >
      {children}
    </button>
  );
}

export function SchematicCanvas() {
  const project = useProjectStore((s) => s.project);
  const view = useProjectStore((s) => s.canvasView);
  const setView = useProjectStore((s) => s.setCanvasView);
  const selectedBlockId = useProjectStore((s) => s.selectedBlockId);
  const selectedNetId = useProjectStore((s) => s.selectedNetId);
  const selectBlock = useProjectStore((s) => s.selectBlock);
  const selectNet = useProjectStore((s) => s.selectNet);
  const moveBlock = useProjectStore((s) => s.moveBlock);
  const showGrid = useProjectStore((s) => s.showGrid);
  const showLabels = useProjectStore((s) => s.showLabels);
  const showOptional = useProjectStore((s) => s.showOptional);
  const toggleGrid = useProjectStore((s) => s.toggleGrid);
  const toggleLabels = useProjectStore((s) => s.toggleLabels);
  const toggleOptional = useProjectStore((s) => s.toggleOptional);
  const resetLayout = useProjectStore((s) => s.resetLayout);

  const [showIssues, setShowIssues] = useState(true);
  const [copied, setCopied] = useState(false);

  const blocks = useMemo(() => {
    const inView = viewBlocks(project, view);
    return showOptional ? inView : inView.filter((b) => b.status === "required");
  }, [project, view, showOptional]);
  const ids = useMemo(() => new Set(blocks.map((b) => b.id)), [blocks]);
  const nets = useMemo(() => project.nets.filter((n) => netInView(n, view) && ids.has(n.sourceBlockId)), [project.nets, view, ids]);
  const zones = useMemo(() => zoneRects(blocks), [blocks]);

  // Validation → issue markers.
  const issueBlockIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of validateProject(project)) {
      if (r.severity === "critical" || r.severity === "error") r.relatedBlockIds.forEach((id) => set.add(id));
    }
    return set;
  }, [project]);

  // Connected-net highlight when a block is selected.
  const { connNetIds, connBlockIds } = useMemo(() => {
    if (!selectedBlockId) return { connNetIds: null as Set<string> | null, connBlockIds: null as Set<string> | null };
    const cn = connectedNets(project, selectedBlockId);
    const netSet = new Set(cn.map((n) => n.id));
    const blockSet = new Set<string>([selectedBlockId]);
    cn.forEach((n) => {
      blockSet.add(n.sourceBlockId);
      n.targetBlockIds.forEach((t) => blockSet.add(t));
    });
    return { connNetIds: netSet, connBlockIds: blockSet };
  }, [project, selectedBlockId]);

  const [viewBox, setViewBox] = useState<ViewBox>(() => {
    const b = boundsOf(blocks);
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const panRef = useRef<{ cx: number; cy: number; vb: ViewBox } | null>(null);

  useEffect(() => {
    registerCanvasSvg(svgRef.current);
    return () => registerCanvasSvg(null);
  });

  const toSvg = useCallback((clientX: number, clientY: number): Point => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }, []);

  const onBlockDown = useCallback(
    (e: React.PointerEvent, block: Block) => {
      e.stopPropagation();
      selectBlock(block.id);
      const p = toSvg(e.clientX, e.clientY);
      dragRef.current = { id: block.id, dx: p.x - block.x, dy: p.y - block.y };
      svgRef.current?.setPointerCapture(e.pointerId);
    },
    [selectBlock, toSvg],
  );

  const onSurfaceDown = useCallback(
    (e: React.PointerEvent) => {
      selectBlock(null);
      panRef.current = { cx: e.clientX, cy: e.clientY, vb: { ...viewBox } };
      svgRef.current?.setPointerCapture(e.pointerId);
    },
    [selectBlock, viewBox],
  );

  const onMove = useCallback(
    (e: React.PointerEvent) => {
      if (dragRef.current) {
        const d = dragRef.current;
        const p = toSvg(e.clientX, e.clientY);
        moveBlock(d.id, Math.round(p.x - d.dx), Math.round(p.y - d.dy));
      } else if (panRef.current) {
        const pan = panRef.current;
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect) return;
        setViewBox({
          x: pan.vb.x - (e.clientX - pan.cx) * (pan.vb.w / rect.width),
          y: pan.vb.y - (e.clientY - pan.cy) * (pan.vb.h / rect.height),
          w: pan.vb.w,
          h: pan.vb.h,
        });
      }
    },
    [toSvg, moveBlock],
  );

  const onUp = useCallback((e: React.PointerEvent) => {
    dragRef.current = null;
    panRef.current = null;
    svgRef.current?.releasePointerCapture?.(e.pointerId);
  }, []);

  const zoom = useCallback((factor: number) => {
    setViewBox((vb) => {
      const cx = vb.x + vb.w / 2;
      const cy = vb.y + vb.h / 2;
      return { x: cx - vb.w / factor / 2, y: cy - vb.h / factor / 2, w: vb.w / factor, h: vb.h / factor };
    });
  }, []);

  const fit = useCallback(() => {
    const b = boundsOf(blocks);
    setViewBox({ x: b.x, y: b.y, w: b.width, h: b.height });
  }, [blocks]);

  const exportSvgFile = useCallback(() => {
    if (!svgRef.current) return;
    downloadTextFile(makeFilename(project, `bloomii_${view}_view`, "svg"), serializeSvgElement(svgRef.current), "image/svg+xml");
  }, [project, view]);

  const copySvg = useCallback(async () => {
    if (!svgRef.current) return;
    setCopied(await copyToClipboard(serializeSvgElement(svgRef.current)));
    setTimeout(() => setCopied(false), 1500);
  }, []);

  const vbStr = `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`;
  const cx = viewBox.x + viewBox.w / 2;
  const cy = viewBox.y + viewBox.h / 2;
  const selectionActive = !!selectedBlockId;

  // I2C bus annotation (sensor view).
  const busNote = useMemo(() => {
    if (view !== "sensor") return null;
    const esp = blocks.find((b) => b.id === "esp32");
    const hasSensor = blocks.some((b) => b.category === "sensor");
    if (!esp || !hasSensor) return null;
    return { x: esp.x + esp.width + 46, y: esp.y + 24 };
  }, [view, blocks]);

  const riskCards = view === "risk" ? project.risks.filter((r) => r.severity === "high" || r.severity === "critical") : [];

  return (
    <div>
      {/* Row 1 — view modes */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {CANVAS_VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => setView(v.id)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              view === v.id ? "bg-greenhouse-600 text-white" : "border border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Row 2 — canvas controls */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <CtrlButton onClick={() => zoom(1.2)} title="Zoom in"><ZoomIn size={14} /></CtrlButton>
        <CtrlButton onClick={() => zoom(1 / 1.2)} title="Zoom out"><ZoomOut size={14} /></CtrlButton>
        <CtrlButton onClick={fit} title="Fit to screen"><Maximize2 size={14} /> Fit</CtrlButton>
        <CtrlButton onClick={() => { resetLayout(); setTimeout(fit, 0); }} title="Auto-arrange blocks by zone"><LayoutGrid size={14} /> Reset layout</CtrlButton>
        <span className="mx-0.5 h-5 w-px bg-greenhouse-100" />
        <CtrlButton active={showGrid} onClick={toggleGrid} title="Toggle grid"><Grid3x3 size={14} /></CtrlButton>
        <CtrlButton active={showLabels} onClick={toggleLabels} title="Toggle port labels"><Type size={14} /></CtrlButton>
        <CtrlButton active={showOptional} onClick={toggleOptional} title="Toggle optional/deferred blocks">
          {showOptional ? <Eye size={14} /> : <EyeOff size={14} />} Optional
        </CtrlButton>
        <CtrlButton active={showIssues} onClick={() => setShowIssues((v) => !v)} title="Highlight validation issues"><ShieldAlert size={14} /> Issues</CtrlButton>
        <span className="mx-0.5 h-5 w-px bg-greenhouse-100" />
        <CtrlButton onClick={exportSvgFile} title="Export current view as SVG"><Download size={14} /> SVG</CtrlButton>
        <CtrlButton onClick={copySvg} title="Copy SVG to clipboard">{copied ? <Check size={14} /> : <Copy size={14} />} Copy</CtrlButton>
      </div>

      <div className="overflow-hidden rounded-xl border border-greenhouse-100 bg-white shadow-card">
        <svg
          ref={svgRef}
          viewBox={vbStr}
          className="block h-[68vh] w-full touch-none select-none"
          style={{ backgroundColor: "#f8fafc" }}
          onPointerDown={onSurfaceDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
        >
          <defs>
            <pattern id="sk-grid" width={26} height={26} patternUnits="userSpaceOnUse">
              <path d="M 26 0 L 0 0 0 26" fill="none" stroke="#eef2f6" strokeWidth={1} />
            </pattern>
          </defs>
          {showGrid && <rect x={viewBox.x} y={viewBox.y} width={viewBox.w} height={viewBox.h} fill="url(#sk-grid)" />}

          {/* Title block (anchored to current view) */}
          <text x={viewBox.x + 16} y={viewBox.y + 22} fontSize={13} fontWeight={700} fill="#14532d">
            Bloomii MVP Hardware Architecture
          </text>
          <text x={viewBox.x + 16} y={viewBox.y + 38} fontSize={10} fill="#334155">
            {project.revision} · {CANVAS_VIEWS.find((v) => v.id === view)?.label} · {new Date().toISOString().slice(0, 10)}
          </text>
          <text x={viewBox.x + 16} y={viewBox.y + viewBox.h - 12} fontSize={11} fontWeight={600} fill="#dc2626" opacity={0.85}>
            Architecture sketch — not manufacturing-ready schematic
          </text>
          <text x={cx} y={cy} fontSize={Math.max(22, viewBox.w / 28)} fontWeight={800} fill="#94a3b8" opacity={0.07} textAnchor="middle" transform={`rotate(-24 ${cx} ${cy})`}>
            SKETCH — NOT MANUFACTURING-READY
          </text>

          {/* Zones */}
          {zones.map((z) => (
            <g key={z.zone}>
              <rect x={z.x} y={z.y} width={z.width} height={z.height} rx={14} fill={ZONE_FILL[z.zone]} stroke={ZONE_BORDER[z.zone]} strokeWidth={1.5} opacity={0.5} />
              <text x={z.x + 12} y={z.y + 18} fontSize={12} fontWeight={600} fill="#64748b">
                {z.label}
              </text>
            </g>
          ))}

          {/* Nets */}
          {nets.map((n) => {
            const color = SIGNAL_COLOR[n.signalClass];
            const stroke = SIGNAL_STROKE[n.signalClass];
            const selected = selectedNetId === n.id;
            const dimmed = selectionActive && !selected && !(connNetIds?.has(n.id) ?? false);
            return (
              <g key={n.id} opacity={dimmed ? 0.18 : 1}>
                {n.targetBlockIds.map((tb, i) => {
                  if (!ids.has(tb)) return null;
                  const seg = routeSegment(project, n.sourceBlockId, n.sourcePortId, tb, n.targetPortIds[i]);
                  if (!seg || seg.length === 0) return null;
                  return (
                    <g key={i}>
                      <polyline
                        points={toPolyline(seg)}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        style={{ cursor: "pointer" }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          selectNet(n.id);
                        }}
                      />
                      <polyline
                        points={toPolyline(seg)}
                        fill="none"
                        stroke={color}
                        strokeWidth={selected ? stroke.width + 1.2 : stroke.width}
                        strokeDasharray={stroke.dash}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        opacity={selected ? 1 : 0.82}
                        style={{ pointerEvents: "none" }}
                      />
                      {i === 0 && showLabels && n.signalClass !== "ground" && n.signalClass !== "power" && (
                        <text x={midpoint(seg).x} y={midpoint(seg).y - 3} fontSize={9} textAnchor="middle" fill={color} style={{ pointerEvents: "none" }}>
                          {n.name}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* I2C bus annotation (sensor view) */}
          {busNote && (
            <g style={{ pointerEvents: "none" }}>
              <rect x={busNote.x} y={busNote.y} width={104} height={54} rx={8} fill="#eff6ff" stroke="#2563eb" strokeWidth={1.25} strokeDasharray="4 3" />
              <text x={busNote.x + 52} y={busNote.y + 17} fontSize={10} fontWeight={700} textAnchor="middle" fill="#2563eb">I2C Bus</text>
              <text x={busNote.x + 52} y={busNote.y + 31} fontSize={8.5} textAnchor="middle" fill="#334155">SDA / SCL</text>
              <text x={busNote.x + 52} y={busNote.y + 45} fontSize={8} textAnchor="middle" fill="#64748b">4.7k pull-ups</text>
            </g>
          )}

          {/* Blocks */}
          {blocks.map((b) => {
            const lowRiskDim = view === "risk" && (b.riskLevel === "low" || b.riskLevel === "medium") && b.id !== selectedBlockId;
            const selDim = selectionActive && !(connBlockIds?.has(b.id) ?? false);
            return (
              <BlockNode
                key={b.id}
                block={b}
                selected={selectedBlockId === b.id}
                dimmed={selDim || lowRiskDim}
                showLabels={showLabels}
                hasIssue={showIssues && issueBlockIds.has(b.id)}
                onPointerDown={onBlockDown}
              />
            );
          })}

          {/* Callouts */}
          {VIEW_CALLOUTS[view].map((co) => {
            const b = blocks.find((bl) => bl.id === co.blockId);
            if (!b) return null;
            const bx = b.x + b.width / 2;
            const by = b.y - 12;
            return (
              <g key={co.id} style={{ pointerEvents: "none" }}>
                <rect x={bx - 100} y={by - 16} width={200} height={18} rx={9} fill="#fff7ed" stroke="#fdba74" strokeWidth={1} />
                <text x={bx} y={by - 3} fontSize={9} textAnchor="middle" fill="#c2410c">⚠ {co.text}</text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Risk callout cards (risk view) */}
      {view === "risk" && riskCards.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {riskCards.map((r) => (
            <div key={r.id} className={`rounded-lg border p-2.5 ${r.severity === "critical" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">{r.title}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${r.severity === "critical" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{r.severity}</span>
              </div>
              {r.mitigation && <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{r.mitigation}</p>}
            </div>
          ))}
        </div>
      )}

      <p className="mt-2 text-[11px] text-slate-400">
        Drag blocks to reposition · click a block or net to inspect · Reset layout auto-arranges by zone · excluded blocks are hidden here and shown in lists.
      </p>
    </div>
  );
}
