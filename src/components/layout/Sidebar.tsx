import {
  LayoutDashboard,
  Gauge,
  FileText,
  FileInput,
  Network,
  Boxes,
  Cable,
  CircuitBoard,
  Cpu,
  Share2,
  FlaskConical,
  ShieldCheck,
  Compass,
  ClipboardList,
  Sparkles,
  Puzzle,
  Ruler,
  Code2,
  Radio,
  TestTubes,
  PackageCheck,
  GitCompareArrows,
  GitBranch,
  MessageSquareText,
  Activity,
  Zap,
  Box,
  Target,
  Wrench,
  ShieldAlert,
  Waypoints,
  Gavel,
  Radar,
  CircuitBoard as CircuitBoardIcon,
  Cloud,
  Library,
  ScanText,
  Inbox,
  BrainCircuit,
  LineChart,
  Bot,
  Plug,
  LayoutGrid,
  Download,
  Sprout,
  Home,
  type LucideIcon,
} from "lucide-react";
import { useProjectStore, type Section } from "@/store/useProjectStore";

const ITEMS: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "agentHome", label: "Agent Home", icon: Home },
  { id: "cockpit", label: "Execution Cockpit", icon: Gauge },
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "brief", label: "Brief", icon: FileText },
  { id: "briefImport", label: "Brief Import", icon: FileInput },
  { id: "architecture", label: "Architecture", icon: Network },
  { id: "blocks", label: "Blocks", icon: Boxes },
  { id: "connections", label: "Connections", icon: Cable },
  { id: "canvas", label: "Canvas", icon: CircuitBoard },
  { id: "bom", label: "BOM", icon: Cpu },
  { id: "pinMap", label: "Pin Map", icon: Share2 },
  { id: "testPoints", label: "Test Points", icon: FlaskConical },
  { id: "validation", label: "Validation", icon: ShieldCheck },
  { id: "decisions", label: "Decisions", icon: Compass },
  { id: "reviewPack", label: "Review Pack", icon: ClipboardList },
  { id: "copilot", label: "Copilot", icon: Sparkles },
  { id: "componentMapping", label: "Component Mapping", icon: Puzzle },
  { id: "pcbConstraints", label: "PCB Constraints", icon: Ruler },
  { id: "firmware", label: "Firmware", icon: Code2 },
  { id: "telemetryContract", label: "Telemetry Contract", icon: Radio },
  { id: "testPlan", label: "Test Plan", icon: TestTubes },
  { id: "pilotPack", label: "Pilot Pack", icon: PackageCheck },
  { id: "traceability", label: "Traceability", icon: GitCompareArrows },
  { id: "revisions", label: "Revisions", icon: GitBranch },
  { id: "expertReview", label: "Expert Review", icon: MessageSquareText },
  { id: "fmea", label: "FMEA", icon: Activity },
  { id: "electrical", label: "Electrical Budget", icon: Zap },
  { id: "mechanical", label: "Enclosure", icon: Box },
  { id: "sensorQuality", label: "Sensor Quality", icon: Target },
  { id: "bringup", label: "Bring-Up", icon: Wrench },
  { id: "compliance", label: "Compliance", icon: ShieldAlert },
  { id: "graph", label: "Knowledge Graph", icon: Waypoints },
  { id: "rules", label: "Design Rules", icon: Gavel },
  { id: "impact", label: "Impact Analysis", icon: Radar },
  { id: "eda", label: "EDA Export", icon: CircuitBoardIcon },
  { id: "cloud", label: "Cloud", icon: Cloud },
  { id: "knowledge", label: "Knowledge Lake", icon: Library },
  { id: "datasheets", label: "Datasheet Intelligence", icon: ScanText },
  { id: "feedbackDocs", label: "Expert Feedback Import", icon: Inbox },
  { id: "aiReasoning", label: "AI Reasoning", icon: BrainCircuit },
  { id: "testIntelligence", label: "Test Intelligence", icon: LineChart },
  { id: "agents", label: "Hardware AI Agents", icon: Bot },
  { id: "mcp", label: "MCP Gateway", icon: Plug },
  { id: "platform", label: "Cloud Platform", icon: LayoutGrid },
  { id: "export", label: "Export", icon: Download },
];

export function Sidebar() {
  const section = useProjectStore((s) => s.section);
  const setSection = useProjectStore((s) => s.setSection);

  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r border-greenhouse-900/40 bg-greenhouse-800 text-greenhouse-50 md:flex">
      <div className="flex items-center gap-2.5 px-4 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-greenhouse-600 text-white" aria-hidden>
          <Sprout size={20} strokeWidth={2.2} />
        </span>
        <div className="leading-tight">
          <div className="text-sm font-bold">Bloomii</div>
          <div className="text-[11px] text-greenhouse-200">Schematic Sketcher</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 px-2 py-2">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSection(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active ? "bg-greenhouse-600 text-white shadow-sm" : "text-greenhouse-100 hover:bg-greenhouse-700"
              }`}
            >
              <Icon size={16} strokeWidth={2} aria-hidden />
              {item.label}
            </button>
          );
        })}
      </nav>
      <div className="px-4 py-3 text-[10px] leading-relaxed text-greenhouse-300">
        Architecture sketches for expert review. Not manufacturing-ready.
      </div>
    </aside>
  );
}
