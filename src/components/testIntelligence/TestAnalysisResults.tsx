import { Card, SectionCard, Badge, type Tone } from "@/components/ui";
import type { AnalysisResult, SignalAnalysis } from "@/lib/testIntelligence";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-greenhouse-100 bg-white px-2.5 py-1.5">
      <p className="text-sm font-semibold text-slate-700">{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}

function SignalRow({ s }: { s: SignalAnalysis }) {
  return (
    <tr className="border-b border-greenhouse-50">
      <td className="py-2 pr-3 font-medium text-slate-700">{s.signalName}</td>
      <td className="py-2 pr-3 tabular-nums text-slate-600">{s.sampleCount}</td>
      <td className="py-2 pr-3 tabular-nums text-slate-600">{s.min ?? "—"}</td>
      <td className="py-2 pr-3 tabular-nums text-slate-600">{s.max ?? "—"}</td>
      <td className="py-2 pr-3 tabular-nums text-slate-600">{s.mean ?? "—"}</td>
      <td className="py-2 pr-3 tabular-nums text-slate-600">{s.median ?? "—"}</td>
      <td className="py-2 pr-3 tabular-nums text-amber-700">{s.missingCount}</td>
      <td className="py-2 pr-3 tabular-nums text-orange-700">{s.anomalyCount}</td>
      <td className="py-2 pr-3 text-slate-500">{s.trendSummary}</td>
      <td className="py-2 pr-3">
        <div className="flex flex-wrap gap-1">{s.qualityFlags.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>
      </td>
    </tr>
  );
}

const CONF_TONE: Record<string, Tone> = { high: "green", medium: "blue", low: "amber" };

/** Deterministic analysis results: signal stats, log summary, and analyzers. */
export function TestAnalysisResults({ result }: { result: AnalysisResult }) {
  return (
    <div className="space-y-4">
      {result.warnings.length > 0 && (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{result.warnings.join(" ")}</Card>
      )}

      {result.detectedIssues.length > 0 && (
        <SectionCard title="Detected issues">
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">{result.detectedIssues.map((i, k) => <li key={k}>{i}</li>)}</ul>
        </SectionCard>
      )}

      {result.signals.length > 0 && (
        <SectionCard title={`Signal statistics (${result.rowCount} rows)`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-greenhouse-100 text-slate-500">
                  <th className="py-1.5 pr-3">Signal</th><th className="py-1.5 pr-3">n</th><th className="py-1.5 pr-3">min</th><th className="py-1.5 pr-3">max</th>
                  <th className="py-1.5 pr-3">mean</th><th className="py-1.5 pr-3">median</th><th className="py-1.5 pr-3">missing</th><th className="py-1.5 pr-3">anom.</th>
                  <th className="py-1.5 pr-3">trend</th><th className="py-1.5 pr-3">flags</th>
                </tr>
              </thead>
              <tbody>{result.signals.map((s) => <SignalRow key={s.signalName} s={s} />)}</tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {result.logSummary && (
        <SectionCard title="Serial log summary">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            <Stat label="Boots" value={result.logSummary.bootCount} />
            <Stat label="Reboots" value={result.logSummary.reboots} />
            <Stat label="Wi-Fi conn." value={result.logSummary.wifiConnects} />
            <Stat label="Wi-Fi disc." value={result.logSummary.wifiDisconnects} />
            <Stat label="Brownouts" value={result.logSummary.brownouts} />
            <Stat label="Sensor err." value={result.logSummary.sensorError} />
            <Stat label="Telem. sent" value={result.logSummary.telemetrySent} />
            <Stat label="Telem. fail" value={result.logSummary.telemetryFailed} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">FW {result.logSummary.firmwareVersion || "—"} · device {result.logSummary.deviceId || "—"} · I2C {result.logSummary.i2cDevicesFound.join(", ") || "none"}</p>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {result.wifiQuality && (
          <SectionCard title="Wi-Fi quality">
            <p className="text-sm text-slate-700">{result.wifiQuality.conclusion}</p>
            <p className="mt-1 text-[11px] text-slate-500">min {result.wifiQuality.rssiMin ?? "—"} · mean {result.wifiQuality.rssiMean ?? "—"} · weak {result.wifiQuality.weakSignalCount} · reconnects {result.wifiQuality.reconnectCount}</p>
          </SectionCard>
        )}
        {result.powerStability && (
          <SectionCard title="Power stability">
            <p className="text-sm text-slate-700">{result.powerStability.conclusion}</p>
            <p className="mt-1 text-[11px] text-slate-500">resets {result.powerStability.resets} · brownouts {result.powerStability.brownoutKeywords} · suspicious {result.powerStability.suspiciousRestarts}</p>
          </SectionCard>
        )}
        {result.soilCalibration && (
          <SectionCard title="Soil dry/wet" actions={<Badge tone={CONF_TONE[result.soilCalibration.categoryConfidence]}>{result.soilCalibration.categoryConfidence}</Badge>}>
            <p className="text-sm text-slate-700">{result.soilCalibration.notes}</p>
            <p className="mt-1 text-[11px] text-slate-500">dry {result.soilCalibration.dryMean ?? "—"} · wet {result.soilCalibration.wetMean ?? "—"} · sep {result.soilCalibration.separation ?? "—"}{result.soilCalibration.calibrationNeeded ? " · recalibrate" : ""}</p>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
