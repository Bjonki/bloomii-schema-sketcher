import { useMemo, useState } from "react";
import { Zap, RotateCcw, Download, FlaskConical, Activity } from "lucide-react";
import { useProjectStore } from "@/store/useProjectStore";
import { Badge, Button, Card, NoteList, PanelHeader, SectionCard } from "@/components/ui";
import { downloadTextFile, makeFilename } from "@/lib/export";
import {
  DEFAULT_RAIL_NAME,
  DEFAULT_RAIL_VOLTAGE,
  ELECTRICAL_DISCLAIMER,
  collectAllWarnings,
  computePowerBudget,
  computeUsbMargin,
  computeElectricalReadiness,
  exportAdcNote,
  exportAssumptionsCsv,
  exportBatteryNote,
  exportElectricalBudgetReport,
  exportPowerBudgetCsv,
  exportRegulatorNote,
  samplingImpact,
  sortWarnings,
  type ElectricalDeps,
} from "@/lib/electrical";
import { PowerBudgetTable } from "./PowerBudgetTable";
import { RegulatorSizingPanel } from "./RegulatorSizingPanel";
import { BatteryFeasibilityPanel } from "./BatteryFeasibilityPanel";
import { I2CPullupPanel } from "./I2CPullupPanel";
import { AdcInputPanel } from "./AdcInputPanel";
import { LedResistorPanel } from "./LedResistorPanel";
import { ElectricalAssumptionsPanel } from "./ElectricalAssumptionsPanel";

type Tab = "power" | "regulator" | "usb" | "battery" | "i2c" | "adc" | "led" | "assumptions" | "report";
const TABS: { key: Tab; label: string }[] = [
  { key: "power", label: "Power Budget" },
  { key: "regulator", label: "Regulator Sizing" },
  { key: "usb", label: "USB Power Margin" },
  { key: "battery", label: "Battery Feasibility" },
  { key: "i2c", label: "I2C Pullups" },
  { key: "adc", label: "Soil ADC / RC Filter" },
  { key: "led", label: "LED Resistor" },
  { key: "assumptions", label: "Assumptions" },
  { key: "report", label: "Report" },
];

export function ElectricalBudgetPage() {
  const project = useProjectStore((s) => s.project);
  const assumptions = useProjectStore((s) => s.electricalAssumptions);
  const consumers = useProjectStore((s) => s.powerConsumers);
  const regulatorInput = useProjectStore((s) => s.regulatorInput);
  const batteryInput = useProjectStore((s) => s.batteryInput);
  const i2cInput = useProjectStore((s) => s.i2cInput);
  const adcInput = useProjectStore((s) => s.adcInput);
  const ledInput = useProjectStore((s) => s.ledInput);
  const firmwareConfig = useProjectStore((s) => s.firmwareConfig);
  const resetElectrical = useProjectStore((s) => s.resetElectrical);
  const addTestCaseWith = useProjectStore((s) => s.addTestCaseWith);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);

  const [tab, setTab] = useState<Tab>("power");
  const [statusMsg, setStatusMsg] = useState("");

  const deps: ElectricalDeps = useMemo(
    () => ({ assumptions, consumers, railName: DEFAULT_RAIL_NAME, voltage: DEFAULT_RAIL_VOLTAGE, regulatorInput, batteryInput, i2cInput, adcInput, ledInput }),
    [assumptions, consumers, regulatorInput, batteryInput, i2cInput, adcInput, ledInput],
  );

  const budget = useMemo(() => computePowerBudget(consumers, assumptions, DEFAULT_RAIL_NAME, DEFAULT_RAIL_VOLTAGE), [consumers, assumptions]);
  const usb = useMemo(() => computeUsbMargin(budget.totalPeakCurrentMa, assumptions), [budget.totalPeakCurrentMa, assumptions]);
  const readiness = useMemo(() => computeElectricalReadiness(deps), [deps]);
  const allWarnings = useMemo(() => collectAllWarnings(deps), [deps]);
  const sampling = useMemo(
    () => samplingImpact({ tempHumidityMin: firmwareConfig.samplingIntervals.tempHumidityMin, soilMin: firmwareConfig.samplingIntervals.soilMin, lightMin: firmwareConfig.samplingIntervals.lightMin, heartbeatMin: firmwareConfig.samplingIntervals.heartbeatMin }),
    [firmwareConfig.samplingIntervals],
  );

  const download = (base: string, ext: string, content: string, mime: string) => {
    downloadTextFile(makeFilename(project, base, ext), content, mime);
    setStatusMsg(`Downloaded ${base}.${ext}`);
  };

  const createTest = (message: string, code: string) => {
    addTestCaseWith("phase_pcb", { title: `Verify: ${message.slice(0, 70)}`, category: "power", priority: "should", notes: `From electrical warning ${code}.` });
    setStatusMsg(`Created a test case for ${code}.`);
  };
  const createFmea = (message: string, code: string, severity: string) => {
    addFmeaItem({ subsystem: "power", failureMode: message.slice(0, 80), effect: message, severity: severity === "critical" ? 8 : 6, occurrence: 4, detection: 5, notes: `From electrical warning ${code}.` });
    setStatusMsg(`Created an FMEA item for ${code}.`);
  };

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Electrical Budget"
        description="Engineering sanity-check calculators for power, regulator, USB, battery, I2C, ADC and LED — assumptions, not a simulator."
        actions={<Button onClick={resetElectrical} variant="amber"><RotateCcw size={14} /> Reset</Button>}
      />

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <Zap size={14} className="mt-0.5 shrink-0" />
        <span>{ELECTRICAL_DISCLAIMER}</span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <Card className="p-3"><div className="text-[11px] text-slate-500">Peak current</div><div className="mt-0.5 text-lg font-bold text-slate-800">{budget.totalPeakCurrentMa} mA</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Est. average</div><div className="mt-0.5 text-lg font-bold text-slate-800">{budget.totalEstimatedAverageCurrentMa} mA</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Regulator margin</div><div className={`mt-0.5 text-lg font-bold ${budget.marginPercent < 20 ? "text-amber-600" : "text-slate-800"}`}>{budget.marginPercent}%</div></Card>
        <Card className="p-3"><div className="text-[11px] text-slate-500">Electrical readiness</div><div className={`mt-0.5 text-lg font-bold ${readiness.critical ? "text-red-600" : "text-slate-800"}`}>{readiness.score}</div></Card>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-greenhouse-100">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-greenhouse-500 text-greenhouse-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "power" && <PowerBudgetTable />}
      {tab === "regulator" && <RegulatorSizingPanel />}
      {tab === "usb" && (
        <div className="space-y-4">
          <SectionCard title="USB power margin" description="Assumed USB supply vs worst-case device peak.">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{usb.supplyCurrentMa} mA</div><div className="text-[10px] text-slate-500">Supply (assumed)</div></div>
              <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{usb.devicePeakCurrentMa} mA</div><div className="text-[10px] text-slate-500">Device peak</div></div>
              <div className="rounded-lg bg-greenhouse-50 p-2"><div className="text-lg font-bold text-slate-800">{usb.marginMa} mA</div><div className="text-[10px] text-slate-500">Margin ({usb.marginPercent}%)</div></div>
            </div>
            <div className="mt-3"><NoteList items={sortWarnings(usb.warnings)} /></div>
          </SectionCard>
          <SectionCard title="Sampling interval impact" description="From the firmware skeleton's sampling intervals (min).">
            <div className="mb-2 flex flex-wrap gap-1.5 text-xs">
              <Badge tone="slate">Temp/RH {sampling.tempHumidityMin} min</Badge>
              <Badge tone="slate">Soil {sampling.soilMin} min</Badge>
              <Badge tone="slate">Light {sampling.lightMin} min</Badge>
              <Badge tone="slate">Heartbeat {sampling.heartbeatMin} min</Badge>
              <Badge tone="blue">Fastest {sampling.fastestIntervalMin} min</Badge>
            </div>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">{sampling.notes.map((n, idx) => <li key={idx}>{n}</li>)}</ul>
          </SectionCard>
        </div>
      )}
      {tab === "battery" && <BatteryFeasibilityPanel />}
      {tab === "i2c" && <I2CPullupPanel />}
      {tab === "adc" && <AdcInputPanel />}
      {tab === "led" && <LedResistorPanel />}
      {tab === "assumptions" && <ElectricalAssumptionsPanel />}

      {tab === "report" && (
        <div className="space-y-4">
          <SectionCard title="All electrical warnings" description={`${allWarnings.length} across all calculators (current assumptions)`}>
            {allWarnings.length === 0 ? (
              <p className="text-sm text-greenhouse-600">No warnings for the current assumptions.</p>
            ) : (
              <ul className="space-y-1.5">
                {allWarnings.map((w) => (
                  <li key={w.id} className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${w.severity === "critical" ? "border-red-200 bg-red-50" : w.severity === "warning" ? "border-amber-200 bg-amber-50" : "border-sky-200 bg-sky-50"}`}>
                    <span className="text-slate-700"><strong>{w.severity.toUpperCase()}:</strong> {w.message}</span>
                    <span className="flex shrink-0 gap-1">
                      <Button onClick={() => createTest(w.message, w.code)}><FlaskConical size={12} /> Test</Button>
                      <Button onClick={() => createFmea(w.message, w.code, w.severity)}><Activity size={12} /> FMEA</Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Exports" description="Deterministic electrical budget artifacts.">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => download("electrical_budget_report", "md", exportElectricalBudgetReport(deps), "text/markdown")}><Download size={14} /> electrical_budget_report.md</Button>
              <Button onClick={() => download("power_budget", "csv", exportPowerBudgetCsv(deps), "text/csv")}><Download size={14} /> power_budget.csv</Button>
              <Button onClick={() => download("regulator_sizing_note", "md", exportRegulatorNote(deps), "text/markdown")}><Download size={14} /> regulator_sizing_note.md</Button>
              <Button onClick={() => download("battery_feasibility_note", "md", exportBatteryNote(deps), "text/markdown")}><Download size={14} /> battery_feasibility_note.md</Button>
              <Button onClick={() => download("soil_adc_filter_note", "md", exportAdcNote(deps), "text/markdown")}><Download size={14} /> soil_adc_filter_note.md</Button>
              <Button onClick={() => download("electrical_assumptions", "csv", exportAssumptionsCsv(assumptions), "text/csv")}><Download size={14} /> electrical_assumptions.csv</Button>
            </div>
          </SectionCard>
        </div>
      )}

      {statusMsg && <p className="text-xs text-greenhouse-700">{statusMsg}</p>}
    </div>
  );
}
