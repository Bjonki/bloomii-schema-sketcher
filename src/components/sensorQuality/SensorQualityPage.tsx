import { useMemo, useState } from "react";
import { Target, RotateCcw, Download, Plus } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, NoteList, PanelHeader, SectionCard, Th } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  QUALITY_FLAG_LABEL,
  SENSOR_QUALITY_DISCLAIMER,
  SENSOR_TYPES,
  SENSOR_TYPE_LABEL,
  computeAllSensorTrust,
  computeSensorQualityReadiness,
  exportCalibrationLogTemplatesMarkdown,
  exportCalibrationPlan,
  exportDataQualityRulesMarkdown,
  exportFirmwareDataQualityFlags,
  exportSensorTrustReadiness,
  proceduresForSensor,
  summarizeCalibration,
  validateSensorQuality,
  type SensorQualityDeps,
} from "@/lib/sensorQuality";
import { SensorTrustDashboard } from "./SensorTrustDashboard";
import { CalibrationProcedureCard } from "./CalibrationProcedureCard";
import { DataQualityRuleTable } from "./DataQualityRuleTable";
import { SensorPlausibilityPanel } from "./SensorPlausibilityPanel";
import { CalibrationLogTemplate } from "./CalibrationLogTemplate";

type Tab = "trust" | "procedures" | "rules" | "plausibility" | "logs" | "flags" | "export";
const TABS: { key: Tab; label: string }[] = [
  { key: "trust", label: "Sensor Trust Dashboard" },
  { key: "procedures", label: "Calibration Procedures" },
  { key: "rules", label: "Data Quality Rules" },
  { key: "plausibility", label: "Plausibility Rules" },
  { key: "logs", label: "Calibration Logs" },
  { key: "flags", label: "Firmware / Telemetry Flags" },
  { key: "export", label: "Export" },
];

function StatCard({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone ?? "text-slate-800"}`}>{value}</div>
    </Card>
  );
}

export function SensorQualityPage() {
  const project = useProjectStore((s) => s.project);
  const telemetryContract = useProjectStore((s) => s.telemetryContract);
  const procedures = useProjectStore((s) => s.calibrationProcedures);
  const rules = useProjectStore((s) => s.dataQualityRules);
  const flags = useProjectStore((s) => s.sensorQualityFlags);
  const plausibilityRanges = useProjectStore((s) => s.plausibilityRanges);
  const trustStates = useProjectStore((s) => s.sensorTrustStates);
  const addCalibrationProcedure = useProjectStore((s) => s.addCalibrationProcedure);
  const createTestFromCalibration = useProjectStore((s) => s.createTestFromCalibration);
  const resetSensorQuality = useProjectStore((s) => s.resetSensorQuality);

  const [tab, setTab] = useState<Tab>("trust");
  const [statusMsg, setStatusMsg] = useState("");

  const deps: SensorQualityDeps = useMemo(
    () => ({ project, telemetryContract, procedures, rules, plausibilityRanges, trustStates }),
    [project, telemetryContract, procedures, rules, plausibilityRanges, trustStates],
  );
  const summary = useMemo(() => summarizeCalibration(procedures, rules, trustStates), [procedures, rules, trustStates]);
  const readiness = useMemo(() => computeSensorQualityReadiness(deps), [deps]);
  const warnings = useMemo(() => validateSensorQuality(deps), [deps]);
  const trust = useMemo(() => computeAllSensorTrust(procedures, rules, trustStates), [procedures, rules, trustStates]);

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Sensor Quality"
        description="Calibration procedures, plausibility rules, data-quality flags and field-test logs so Bloomii never blindly trusts raw readings."
        actions={<Button onClick={resetSensorQuality} variant="amber"><RotateCcw size={14} /> Reset</Button>}
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Target size={14} className="mt-0.5 shrink-0" />
        <span>{SENSOR_QUALITY_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Procedures" value={summary.procedures} />
        <StatCard label="Rules" value={summary.rules} />
        <StatCard label="Sensors covered" value={`${summary.sensorsCovered}/${summary.sensorsTotal}`} />
        <StatCard label="Uncalibrated" value={summary.uncalibrated} tone={summary.uncalibrated ? "text-amber-600" : undefined} />
        <StatCard label="Pilot-ready" value={summary.pilotReady} />
        <StatCard label="Readiness" value={readiness.score} tone={readiness.criticalOrError ? "text-red-600" : undefined} />
      </div>

      {warnings.length > 0 && (
        <SectionCard title="Data-quality validation" description="Missing calibration/plausibility coverage.">
          <NoteList items={warnings.map((wn) => ({ id: wn.id, severity: wn.severity === "error" ? "critical" : wn.severity === "info" ? "info" : "warning", message: `${wn.message} → ${wn.recommendation}` }))} />
        </SectionCard>
      )}

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "trust" && <SensorTrustDashboard />}

      {tab === "procedures" && (
        <div className="space-y-4">
          <div className="flex justify-end"><Button onClick={addCalibrationProcedure}><Plus size={13} /> Add procedure</Button></div>
          {SENSOR_TYPES.map((sensor) => {
            const procs = proceduresForSensor(procedures, sensor);
            if (procs.length === 0) return null;
            return (
              <div key={sensor}>
                <h3 className="mb-2 text-sm font-semibold text-greenhouse-800">{SENSOR_TYPE_LABEL[sensor]}</h3>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {procs.map((p) => (
                    <CalibrationProcedureCard key={p.id} procedure={p} onCreateTest={() => { createTestFromCalibration(p.id); setStatusMsg(`Created a test case from ${p.code}.`); }} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "rules" && <DataQualityRuleTable />}
      {tab === "plausibility" && <SensorPlausibilityPanel />}
      {tab === "logs" && <CalibrationLogTemplate />}

      {tab === "flags" && (
        <SectionCard
          title="Firmware / telemetry data-quality flags"
          description="Flag values firmware sets + how the app/backend should handle them."
          actions={<Button onClick={() => download("firmware_data_quality_flags", "md", exportFirmwareDataQualityFlags(flags, rules), "text/markdown")}><Download size={14} /> Export</Button>}
        >
          <div className="overflow-x-auto rounded-xl border border-greenhouse-100 bg-white">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead><tr className="border-b border-greenhouse-100"><Th>Flag</Th><Th>Field</Th><Th>Meaning</Th><Th>User handling</Th><Th>Developer handling</Th></tr></thead>
              <tbody>
                {flags.map((f) => (
                  <tr key={f.id} className="border-b border-greenhouse-50 align-top">
                    <td className="py-2 pl-3 pr-3"><Badge tone={f.flagValue === "ok" ? "green" : f.flagValue === "sensor_error" || f.flagValue === "disconnected" || f.flagValue === "implausible" ? "red" : "amber"}>{QUALITY_FLAG_LABEL[f.flagValue]}</Badge></td>
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-slate-600">{f.fieldName}</td>
                    <td className="py-2 pr-3 text-xs text-slate-600">{f.meaning}</td>
                    <td className="py-2 pr-3 text-xs text-slate-500">{f.recommendedUserHandling}</td>
                    <td className="py-2 pr-3 text-xs text-slate-500">{f.recommendedDeveloperHandling}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic sensor-quality artifacts.">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => download("sensor_calibration_plan", "md", exportCalibrationPlan(procedures), "text/markdown")}><Download size={14} /> sensor_calibration_plan.md</Button>
            <Button onClick={() => download("data_quality_rules", "md", exportDataQualityRulesMarkdown(rules), "text/markdown")}><Download size={14} /> data_quality_rules.md</Button>
            <Button onClick={() => download("firmware_data_quality_flags", "md", exportFirmwareDataQualityFlags(flags, rules), "text/markdown")}><Download size={14} /> firmware_data_quality_flags.md</Button>
            <Button onClick={() => download("calibration_log_templates", "md", exportCalibrationLogTemplatesMarkdown(useProjectStore.getState().calibrationLogTemplates), "text/markdown")}><Download size={14} /> calibration_log_templates.md</Button>
            <Button onClick={() => download("sensor_trust_readiness", "md", exportSensorTrustReadiness(trust, warnings), "text/markdown")}><Download size={14} /> sensor_trust_readiness.md</Button>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">Individual calibration log CSVs are on the Calibration Logs tab.</p>
        </SectionCard>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}
    </div>
  );
}
