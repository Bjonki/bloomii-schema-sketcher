import type { Block } from "@/types/schema";
import { CATEGORY_COLOR, ELECTRICAL_COLOR, blockPortLayout } from "@/lib/layout";

interface BlockNodeProps {
  block: Block;
  selected: boolean;
  dimmed: boolean;
  showLabels: boolean;
  hasIssue: boolean;
  onPointerDown: (e: React.PointerEvent, block: Block) => void;
}

const STATUS_LABEL: Record<Block["status"], string> = {
  required: "REQ",
  optional: "OPT",
  deferred: "DEF",
  excluded: "EXC",
};
const STATUS_FILL: Record<Block["status"], string> = {
  required: "#16a34a",
  optional: "#0ea5e9",
  deferred: "#d97706",
  excluded: "#94a3b8",
};
const RISK_FILL: Record<Block["riskLevel"], string> = {
  low: "#94a3b8",
  medium: "#d97706",
  high: "#ea580c",
  critical: "#dc2626",
};

function Pill({ x, y, text, fill }: { x: number; y: number; text: string; fill: string }) {
  const w = text.length * 5.2 + 8;
  return (
    <g style={{ pointerEvents: "none" }}>
      <rect x={x - w} y={y} width={w} height={13} rx={6.5} fill={fill} opacity={0.16} />
      <text x={x - w / 2} y={y + 9.5} fontSize={8} fontWeight={700} textAnchor="middle" fill={fill}>
        {text}
      </text>
    </g>
  );
}

export function BlockNode({ block, selected, dimmed, showLabels, hasIssue, onPointerDown }: BlockNodeProps) {
  const accent = CATEGORY_COLOR[block.category];
  const optional = block.status === "optional" || block.status === "deferred";
  const border = selected
    ? accent
    : block.riskLevel === "critical"
      ? "#dc2626"
      : block.riskLevel === "high"
        ? "#ea580c"
        : "#cbd5e1";
  const candidate = block.candidateComponents[0];
  const hasBody = block.height >= 96;

  return (
    <g opacity={dimmed ? 0.28 : 1}>
      {/* Draggable body */}
      <g onPointerDown={(e) => onPointerDown(e, block)} style={{ cursor: "grab" }}>
        <rect
          x={block.x}
          y={block.y}
          width={block.width}
          height={block.height}
          rx={10}
          fill="#ffffff"
          stroke={border}
          strokeWidth={selected ? 2.5 : 1.75}
          strokeDasharray={optional ? "5 4" : undefined}
          strokeOpacity={block.status === "deferred" ? 0.6 : 1}
        />
        {/* Left risk accent stripe for high/critical */}
        {(block.riskLevel === "high" || block.riskLevel === "critical") && (
          <rect x={block.x} y={block.y + 2} width={4} height={block.height - 4} rx={2} fill={RISK_FILL[block.riskLevel]} />
        )}
        <rect x={block.x} y={block.y} width={block.width} height={24} rx={10} fill={accent} opacity={0.12} />
        <text x={block.x + 10} y={block.y + 16} fontSize={11} fontWeight={700} fill={accent}>
          {block.name.length > 22 ? `${block.name.slice(0, 21)}…` : block.name}
        </text>

        {/* Badges */}
        <Pill x={block.x + block.width - 6} y={block.y + 28} text={STATUS_LABEL[block.status]} fill={STATUS_FILL[block.status]} />
        {block.riskLevel !== "low" && (
          <Pill x={block.x + block.width - 6} y={block.y + 44} text={block.riskLevel.toUpperCase()} fill={RISK_FILL[block.riskLevel]} />
        )}

        {/* Category + candidate */}
        {hasBody && (
          <text x={block.x + 10} y={block.y + 38} fontSize={8.5} fill="#64748b">
            {block.category.replace(/_/g, " ")}
          </text>
        )}
        {hasBody && candidate && (
          <text x={block.x + 10} y={block.y + block.height - 8} fontSize={8} fill="#94a3b8">
            ▸ {candidate.length > 26 ? `${candidate.slice(0, 25)}…` : candidate}
          </text>
        )}

        {/* Issue marker */}
        {hasIssue && (
          <g style={{ pointerEvents: "none" }}>
            <circle cx={block.x + 8} cy={block.y + 8} r={5} fill="#dc2626" />
            <text x={block.x + 8} y={block.y + 11} fontSize={8} fontWeight={700} fill="#fff" textAnchor="middle">
              !
            </text>
          </g>
        )}
      </g>

      {/* Ports */}
      {blockPortLayout(block).map(({ port, side, point }) => {
        const anchor = side === "left" ? "start" : side === "right" ? "end" : "middle";
        const lx = side === "left" ? point.x + 6 : side === "right" ? point.x - 6 : point.x;
        const ly = side === "top" ? point.y + 10 : side === "bottom" ? point.y - 4 : point.y + 3;
        return (
          <g key={port.id} style={{ pointerEvents: "none" }}>
            <circle cx={point.x} cy={point.y} r={3.2} fill={ELECTRICAL_COLOR[port.electricalType]} />
            {showLabels && (
              <text x={lx} y={ly} fontSize={8} textAnchor={anchor} fill="#64748b">
                {port.label}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
