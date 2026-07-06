import { useMemo, useState } from "react";
import { Download, Copy, Check, RotateCcw, TriangleAlert, FileCode2, ClipboardList } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import {
  FIRMWARE_DISCLAIMER,
  FRAMEWORK_LABEL,
  firmwareFolderName,
  generateBringupChecklist,
  generateFirmwareBundle,
  generateFirmwareProject,
  firmwareReadme,
  validateFirmware,
} from "@/lib/firmware";
import { copyToClipboard, downloadTextFile, makeFilename } from "@/lib/export";
import { Badge, Button, PanelHeader, SeverityDot } from "@/components/ui";
import { FirmwareConfigForm } from "./FirmwareConfigForm";
import { FirmwarePreview } from "./FirmwarePreview";
import { FirmwareChecklist } from "./FirmwareChecklist";

type Tab = "config" | "files" | "checklist";

export function FirmwarePage() {
  const project = useProjectStore((s) => s.project);
  const config = useProjectStore((s) => s.firmwareConfig);
  const reset = useProjectStore((s) => s.resetFirmwareConfig);

  const [tab, setTab] = useState<Tab>("config");
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState("");

  const files = useMemo(() => generateFirmwareProject(project, config), [project, config]);
  const issues = useMemo(() => validateFirmware(project, config), [project, config]);
  const rootName = firmwareFolderName(project);

  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const warnCount = issues.filter((i) => i.severity === "warning").length;

  const download = (kind: "bundle" | "readme" | "checklist") => {
    let content = "";
    let file = "";
    let mime = "text/plain";
    if (kind === "bundle") {
      content = generateFirmwareBundle(project, config);
      file = makeFilename(project, "bloomii_firmware_skeleton", "txt");
    } else if (kind === "readme") {
      content = firmwareReadme(project, config);
      file = makeFilename(project, "bloomii_firmware_readme", "md");
      mime = "text/markdown";
    } else {
      content = generateBringupChecklist(project, config);
      file = makeFilename(project, "bloomii_firmware_bringup", "md");
      mime = "text/markdown";
    }
    downloadTextFile(file, content, mime);
    setStatus(`Downloaded ${file}.`);
  };

  const copyBundle = async () => {
    if (await copyToClipboard(generateFirmwareBundle(project, config))) {
      setCopied("bundle");
      setTimeout(() => setCopied(""), 1500);
    }
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "config", label: "Config" },
    { id: "files", label: `Files (${files.length})` },
    { id: "checklist", label: "Bring-up Checklist" },
  ];

  return (
    <div>
      <PanelHeader
        title="Firmware"
        description="Generate a starter firmware project for the Bloomii MVP device from the current pin map, sensors and telemetry contract. A bring-up scaffold, not production-ready."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="slate">{FRAMEWORK_LABEL[config.targetFramework]}</Badge>
            <Badge tone="red">{criticalCount} critical</Badge>
            <Badge tone="amber">{warnCount} warning</Badge>
            <Button onClick={reset} title="Restore default firmware config">
              <RotateCcw size={13} /> Reset
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" />
        <span>{FIRMWARE_DISCLAIMER}</span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => download("bundle")} variant="primary">
          <Download size={13} /> Download skeleton bundle
        </Button>
        <Button onClick={copyBundle}>
          {copied === "bundle" ? <Check size={13} /> : <Copy size={13} />} Copy bundle
        </Button>
        <Button onClick={() => download("readme")}>
          <FileCode2 size={13} /> README .md
        </Button>
        <Button onClick={() => download("checklist")}>
          <ClipboardList size={13} /> Bring-up .md
        </Button>
      </div>

      {status && <p className="mb-3 text-xs text-greenhouse-600">{status}</p>}

      {issues.length > 0 && (
        <div className="mb-4 rounded-xl border border-greenhouse-100 bg-white p-4 shadow-card">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Firmware validation ({issues.length})</h3>
          <ul className="space-y-1.5">
            {issues.map((i) => (
              <li key={i.id} className="flex items-start gap-2 text-xs text-slate-600">
                <span className="mt-1">
                  <SeverityDot severity={i.severity === "critical" ? "critical" : i.severity === "warning" ? "warning" : "info"} />
                </span>
                <span>
                  <strong className="text-slate-700">{i.message}</strong> <span className="text-slate-400">{i.recommendation}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 flex gap-1 border-b border-greenhouse-100">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "border-greenhouse-600 text-greenhouse-800" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "config" && <FirmwareConfigForm />}
      {tab === "files" && <FirmwarePreview files={files} rootName={rootName} />}
      {tab === "checklist" && <FirmwareChecklist />}
    </div>
  );
}
