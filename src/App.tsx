import { TriangleAlert } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { Inspector } from "@/components/layout/Inspector";
import { useProjectStore, type Section } from "@/store/useProjectStore";
import { ExecutionCockpitPage } from "@/components/cockpit/ExecutionCockpitPage";
import { OverviewPanel } from "@/components/panels/OverviewPanel";
import { BriefPanel } from "@/components/panels/BriefPanel";
import { BriefImporter } from "@/components/import/BriefImporter";
import { ArchitecturePanel } from "@/components/panels/ArchitecturePanel";
import { BlocksPanel } from "@/components/panels/BlocksPanel";
import { ConnectionsPanel } from "@/components/panels/ConnectionsPanel";
import { CanvasPanel } from "@/components/panels/CanvasPanel";
import { BomPanel } from "@/components/panels/BomPanel";
import { PinMapPanel } from "@/components/panels/PinMapPanel";
import { TestPointsPanel } from "@/components/panels/TestPointsPanel";
import { ValidationPanel } from "@/components/panels/ValidationPanel";
import { DecisionsPanel } from "@/components/decisions/DecisionsPanel";
import { ReviewPackPanel } from "@/components/panels/ReviewPackPanel";
import { CopilotPage } from "@/components/copilot2/CopilotPage";
import { ComponentMappingPage } from "@/components/components/ComponentMappingPage";
import { PcbConstraintsPage } from "@/components/pcb/PcbConstraintsPage";
import { FirmwarePage } from "@/components/firmware/FirmwarePage";
import { TelemetryContractPage } from "@/components/telemetry/TelemetryContractPage";
import { TestPlanPage } from "@/components/testing/TestPlanPage";
import { PilotPackPage } from "@/components/pilot/PilotPackPage";
import { TraceabilityPage } from "@/components/traceability/TraceabilityPage";
import { RevisionsPage } from "@/components/revisions/RevisionsPage";
import { ExpertReviewPage } from "@/components/expertReview/ExpertReviewPage";
import { FmeaPage } from "@/components/fmea/FmeaPage";
import { ElectricalBudgetPage } from "@/components/electrical/ElectricalBudgetPage";
import { MechanicalPage } from "@/components/mechanical/MechanicalPage";
import { SensorQualityPage } from "@/components/sensorQuality/SensorQualityPage";
import { BringupPage } from "@/components/bringup/BringupPage";
import { CompliancePage } from "@/components/compliance/CompliancePage";
import { KnowledgeGraphPage } from "@/components/graph/KnowledgeGraphPage";
import { DesignRulesPage } from "@/components/rules/DesignRulesPage";
import { ImpactAnalysisPage } from "@/components/impact/ImpactAnalysisPage";
import { EdaExportPanel } from "@/components/eda/EdaExportPanel";
import { CloudSettingsPage } from "@/components/cloud/CloudSettingsPage";
import { KnowledgeLakePage } from "@/components/knowledge/KnowledgeLakePage";
import { DatasheetLibraryPage } from "@/components/datasheets/DatasheetLibraryPage";
import { FeedbackDocumentImportPage } from "@/components/feedbackDocs/FeedbackDocumentImportPage";
import { AiEngineeringReasoningPage } from "@/components/aiReasoning/AiEngineeringReasoningPage";
import { TestIntelligencePage } from "@/components/testIntelligence/TestIntelligencePage";
import { AgentRunsPage } from "@/components/agents/AgentRunsPage";
import { AgentHomePage } from "@/components/agentHome/AgentHomePage";
import { McpSettingsPage } from "@/components/mcp/McpSettingsPage";
import { PlatformStatusPage } from "@/components/platform/PlatformStatusPage";
import { ExportPanel } from "@/components/export/ExportPanel";

const MOBILE_SECTIONS: { value: Section; label: string }[] = [
  { value: "agentHome", label: "Agent Home" },
  { value: "cockpit", label: "Execution Cockpit" },
  { value: "overview", label: "Overview" },
  { value: "brief", label: "Brief" },
  { value: "briefImport", label: "Brief Import" },
  { value: "architecture", label: "Architecture" },
  { value: "blocks", label: "Blocks" },
  { value: "connections", label: "Connections" },
  { value: "canvas", label: "Canvas" },
  { value: "bom", label: "BOM" },
  { value: "pinMap", label: "Pin Map" },
  { value: "testPoints", label: "Test Points" },
  { value: "validation", label: "Validation" },
  { value: "decisions", label: "Decisions" },
  { value: "reviewPack", label: "Review Pack" },
  { value: "copilot", label: "Copilot" },
  { value: "componentMapping", label: "Component Mapping" },
  { value: "pcbConstraints", label: "PCB Constraints" },
  { value: "firmware", label: "Firmware" },
  { value: "telemetryContract", label: "Telemetry Contract" },
  { value: "testPlan", label: "Test Plan" },
  { value: "pilotPack", label: "Pilot Pack" },
  { value: "traceability", label: "Traceability" },
  { value: "revisions", label: "Revisions" },
  { value: "expertReview", label: "Expert Review" },
  { value: "fmea", label: "FMEA" },
  { value: "electrical", label: "Electrical Budget" },
  { value: "mechanical", label: "Enclosure" },
  { value: "sensorQuality", label: "Sensor Quality" },
  { value: "bringup", label: "Bring-Up" },
  { value: "compliance", label: "Compliance" },
  { value: "graph", label: "Knowledge Graph" },
  { value: "rules", label: "Design Rules" },
  { value: "impact", label: "Impact Analysis" },
  { value: "eda", label: "EDA Export" },
  { value: "cloud", label: "Cloud" },
  { value: "knowledge", label: "Knowledge Lake" },
  { value: "datasheets", label: "Datasheet Intelligence" },
  { value: "feedbackDocs", label: "Expert Feedback Import" },
  { value: "aiReasoning", label: "AI Reasoning" },
  { value: "testIntelligence", label: "Test Intelligence" },
  { value: "agents", label: "Hardware AI Agents" },
  { value: "mcp", label: "MCP Gateway" },
  { value: "platform", label: "Cloud Platform" },
  { value: "export", label: "Export" },
];

function ActivePanel({ section }: { section: Section }) {
  switch (section) {
    case "agentHome":
      return <AgentHomePage />;
    case "cockpit":
      return <ExecutionCockpitPage />;
    case "overview":
      return <OverviewPanel />;
    case "brief":
      return <BriefPanel />;
    case "briefImport":
      return <BriefImporter />;
    case "architecture":
      return <ArchitecturePanel />;
    case "blocks":
      return <BlocksPanel />;
    case "connections":
      return <ConnectionsPanel />;
    case "canvas":
      return <CanvasPanel />;
    case "bom":
      return <BomPanel />;
    case "pinMap":
      return <PinMapPanel />;
    case "testPoints":
      return <TestPointsPanel />;
    case "validation":
      return <ValidationPanel />;
    case "decisions":
      return <DecisionsPanel />;
    case "reviewPack":
      return <ReviewPackPanel />;
    case "copilot":
      return <CopilotPage />;
    case "componentMapping":
      return <ComponentMappingPage />;
    case "pcbConstraints":
      return <PcbConstraintsPage />;
    case "firmware":
      return <FirmwarePage />;
    case "telemetryContract":
      return <TelemetryContractPage />;
    case "testPlan":
      return <TestPlanPage />;
    case "pilotPack":
      return <PilotPackPage />;
    case "traceability":
      return <TraceabilityPage />;
    case "revisions":
      return <RevisionsPage />;
    case "expertReview":
      return <ExpertReviewPage />;
    case "fmea":
      return <FmeaPage />;
    case "electrical":
      return <ElectricalBudgetPage />;
    case "mechanical":
      return <MechanicalPage />;
    case "sensorQuality":
      return <SensorQualityPage />;
    case "bringup":
      return <BringupPage />;
    case "compliance":
      return <CompliancePage />;
    case "graph":
      return <KnowledgeGraphPage />;
    case "rules":
      return <DesignRulesPage />;
    case "impact":
      return <ImpactAnalysisPage />;
    case "eda":
      return <EdaExportPanel />;
    case "cloud":
      return <CloudSettingsPage />;
    case "knowledge":
      return <KnowledgeLakePage />;
    case "datasheets":
      return <DatasheetLibraryPage />;
    case "feedbackDocs":
      return <FeedbackDocumentImportPage />;
    case "aiReasoning":
      return <AiEngineeringReasoningPage />;
    case "testIntelligence":
      return <TestIntelligencePage />;
    case "agents":
      return <AgentRunsPage />;
    case "mcp":
      return <McpSettingsPage />;
    case "platform":
      return <PlatformStatusPage />;
    case "export":
      return <ExportPanel />;
  }
}

export default function App() {
  const section = useProjectStore((s) => s.section);
  const setSection = useProjectStore((s) => s.setSection);

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Architecture sketch — not a manufacturing-ready schematic.</strong> Every electronics design must be reviewed by a
            qualified engineer before manufacture. Projects autosave to your browser.
          </span>
        </div>
        <div className="border-b border-greenhouse-100 bg-white px-4 py-2 md:hidden">
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as Section)}
            className="w-full rounded-lg border border-greenhouse-100 px-2.5 py-1.5 text-sm"
          >
            {MOBILE_SECTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-1">
          <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
            <ActivePanel section={section} />
          </main>
          <Inspector />
        </div>
      </div>
    </div>
  );
}
