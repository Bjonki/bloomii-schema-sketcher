import { useCallback, useEffect, useMemo, useState } from "react";
import { FlaskConical, Download, RefreshCw, Loader2, CircleCheck, Sparkles, FileText } from "lucide-react";
import { PanelHeader, Card, SectionCard, Badge, Button, type Tone } from "@/components/ui";
import { useProjectStore } from "@/store/useProjectStore";
import { downloadTextFile } from "@/lib/export/exportTypes";
import {
  TestIntelClient,
  DATASET_TYPE_LABELS,
  type AnalysisResult,
  type AnalysisStatus,
  type ReportLink,
  type TestDataset,
  type TestIntelligenceReport,
} from "@/lib/testIntelligence";
import { TestDataUpload } from "./TestDataUpload";
import { TestAnalysisResults } from "./TestAnalysisResults";
import { SignalQualityCharts } from "./SignalQualityCharts";
import { AnomalyTable } from "./AnomalyTable";

type Tab = "upload" | "runs" | "signals" | "anomalies" | "links" | "reports" | "export";

const STATUS_TONE: Record<AnalysisStatus, Tone> = { not_analyzed: "slate", analyzing: "blue", analyzed: "green", failed: "red" };

/**
 * Simulation / Test Intelligence Layer. Upload collected prototype test data,
 * run deterministic analysis + grounded AI reports, and link findings to FMEA,
 * tests and revisions. NOT a replacement for real lab testing. Local-first.
 */
export function TestIntelligencePage() {
  const cloudConfig = useProjectStore((s) => s.cloudConfig);
  const project = useProjectStore((s) => s.project);
  const fmeaItems = useProjectStore((s) => s.fmeaItems);
  const testPlan = useProjectStore((s) => s.testPlan);
  const traceabilityRequirements = useProjectStore((s) => s.traceabilityRequirements);
  const currentRevisionId = useProjectStore((s) => s.currentRevisionId);
  const addFmeaItem = useProjectStore((s) => s.addFmeaItem);
  const addChangeRequest = useProjectStore((s) => s.addChangeRequest);
  const updateTestCase = useProjectStore((s) => s.updateTestCase);

  const client = useMemo(() => new TestIntelClient({ config: cloudConfig }), [cloudConfig]);
  const enabled = cloudConfig.enabled && cloudConfig.backendUrl.trim().length > 0;

  const [tab, setTab] = useState<Tab>("upload");
  const [datasets, setDatasets] = useState<TestDataset[]>([]);
  const [selected, setSelected] = useState<TestDataset | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [report, setReport] = useState<TestIntelligenceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [appliedIssues, setAppliedIssues] = useState<string[]>([]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  const projectContext = useMemo(
    () => ({
      fmea: fmeaItems.map((f) => ({ code: f.fmeaCode, failureMode: f.failureMode })),
      tests: testPlan.testCases.map((t) => ({ id: t.id, title: t.title })),
      requirements: traceabilityRequirements.map((r) => ({ code: r.requirementCode })),
    }),
    [fmeaItems, testPlan.testCases, traceabilityRequirements],
  );

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const res = await client.list(project.id);
    if (res.ok) setDatasets(res.value);
  }, [client, enabled, project.id]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  const openDataset = useCallback(
    async (ds: TestDataset) => {
      setSelected(ds);
      setAnalysis(null);
      setReport(null);
      setLoading(true);
      let res = await client.getAnalysis(ds.id);
      if (!res.ok) res = await client.analyze(ds.id);
      if (res.ok) setAnalysis(res.value);
      const rep = await client.getReport(ds.id);
      if (rep.ok) setReport(rep.value);
      setLoading(false);
      void refresh();
      setTab("signals");
    },
    [client, refresh],
  );

  const generateReport = useCallback(async () => {
    if (!selected) return;
    if (cloudConfig.costWarningEnabled) {
      const proceed = window.confirm("Generate an AI test report? This may use paid Azure OpenAI / Foundry tokens.");
      if (!proceed) return;
    }
    setLoading(true);
    const res = await client.makeReport(selected.id, projectContext);
    setLoading(false);
    if (res.ok) setReport(res.value);
  }, [client, selected, projectContext, cloudConfig.costWarningEnabled]);

  // ---- Apply findings to the project ---------------------------------------
  const createFmeaFromIssue = (issue: string) => {
    addFmeaItem({ failureMode: issue.slice(0, 80), effect: issue, notes: `From test intelligence (${selected?.filename ?? "dataset"}).` });
    setAppliedIssues((p) => [...p, issue]);
    flash("FMEA item created from empirical finding.");
  };
  const createChangeFromIssue = (issue: string) => {
    addChangeRequest(currentRevisionId, { title: issue.slice(0, 70), description: `Empirical finding: ${issue}\nFrom test intelligence (${selected?.filename ?? "dataset"}).` });
    setAppliedIssues((p) => [...p, `chg:${issue}`]);
    flash("Change request created from empirical finding.");
  };
  const markTestFailed = (link: ReportLink) => {
    if (link.targetId) updateTestCase(link.targetId, { status: "failed", notes: `Marked failed from test intelligence: ${link.reason}` });
    flash(`Test ${link.targetName} marked failed.`);
  };

  // ---- Exports --------------------------------------------------------------
  const exportReport = () => {
    if (!report) return flash("Generate the report first.");
    const lines = [
      `# Test intelligence report — ${selected?.filename ?? "dataset"}`,
      "",
      report.summary,
      "",
      "## Detected issues",
      ...report.detectedIssues.map((i) => `- ${i}`),
      "",
      "## Recommendations",
      ...report.recommendations.map((r) => `- ${r}`),
      "",
      "## Linked FMEA",
      ...report.linkedFmeaItems.map((l) => `- ${l.targetId} ${l.targetName}`),
      "## Linked tests",
      ...report.linkedTestCases.map((l) => `- ${l.targetName}`),
      "",
      `_${report.disclaimer}_`,
    ];
    downloadTextFile("test_intelligence_report.md", lines.join("\n"), "text/markdown");
  };

  const exportTelemetryCsv = () => {
    if (!analysis) return;
    const rows = ["signal,samples,min,max,mean,median,missing,anomalies,trend,flags"];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    for (const s of analysis.signals) rows.push([s.signalName, s.sampleCount, s.min ?? "", s.max ?? "", s.mean ?? "", s.median ?? "", s.missingCount, s.anomalyCount, esc(s.trendSummary), esc(s.qualityFlags.join(" "))].join(","));
    downloadTextFile("telemetry_analysis.csv", rows.join("\n"), "text/csv");
  };

  const exportAnomalyCsv = () => {
    if (!analysis) return;
    const rows = ["severity,type,signal,index,value,message"];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    for (const a of analysis.anomalies) rows.push([a.severity, a.anomalyType, a.signalName, a.index ?? "", a.value ?? "", esc(a.message)].join(","));
    downloadTextFile("anomaly_report.csv", rows.join("\n"), "text/csv");
  };

  const exportSignalSummary = () => {
    if (!analysis) return;
    const lines = ["# Signal quality summary", "", ...analysis.signals.map((s) => `- **${s.signalName}**: min ${s.min ?? "—"}, max ${s.max ?? "—"}, mean ${s.mean ?? "—"}, missing ${s.missingCount}, anomalies ${s.anomalyCount}, trend ${s.trendSummary}${s.qualityFlags.length ? `, flags: ${s.qualityFlags.join(", ")}` : ""}`)];
    downloadTextFile("signal_quality_summary.md", lines.join("\n"), "text/markdown");
  };

  const exportWifi = () => {
    if (!analysis?.wifiQuality) return flash("No Wi-Fi analysis in this dataset.");
    const w = analysis.wifiQuality;
    downloadTextFile("wifi_quality_report.md", ["# Wi-Fi quality report", "", w.conclusion, "", `- RSSI min/mean/max: ${w.rssiMin ?? "—"} / ${w.rssiMean ?? "—"} / ${w.rssiMax ?? "—"} dBm`, `- Weak (< ${w.weakThresholdDbm} dBm): ${w.weakSignalCount}`, `- Reconnects: ${w.reconnectCount}`, `- Offline periods: ${w.offlinePeriods}`].join("\n"), "text/markdown");
  };

  const exportSoil = () => {
    if (!analysis?.soilCalibration) return flash("No soil calibration analysis in this dataset.");
    const c = analysis.soilCalibration;
    downloadTextFile("soil_calibration_analysis.md", ["# Soil calibration analysis", "", c.notes, "", `- Dry mean: ${c.dryMean ?? "—"}`, `- Moist mean: ${c.moistMean ?? "—"}`, `- Wet mean: ${c.wetMean ?? "—"}`, `- Separation: ${c.separation ?? "—"}`, `- Confidence: ${c.categoryConfidence}`, `- Recalibrate: ${c.calibrationNeeded ? "yes" : "no"}`].join("\n"), "text/markdown");
  };

  const exportPower = () => {
    if (!analysis?.powerStability) return flash("No power analysis in this dataset.");
    const p = analysis.powerStability;
    downloadTextFile("power_stability_report.md", ["# Power stability report", "", p.conclusion, "", `- Resets: ${p.resets}`, `- Brownout keywords: ${p.brownoutKeywords}`, `- Uptime drops: ${p.uptimeDrops}`, `- Suspicious restarts: ${p.suspiciousRestarts}`].join("\n"), "text/markdown");
  };

  const TABS: { id: Tab; label: string }[] = [
    { id: "upload", label: "Upload Data" },
    { id: "runs", label: "Analysis Runs" },
    { id: "signals", label: "Signal Quality" },
    { id: "anomalies", label: "Anomalies" },
    { id: "links", label: "Linked Risks/Tests" },
    { id: "reports", label: "Reports" },
    { id: "export", label: "Export" },
  ];

  return (
    <div className="space-y-4">
      <PanelHeader
        title="Test Intelligence"
        description="Analyze collected prototype data (serial logs, telemetry, calibration/field logs). Deterministic analysis first, grounded AI reports second. This supports sanity checks and coverage — not full validation."
        actions={<Badge tone={enabled ? "green" : "slate"}><FlaskConical size={13} /> {enabled ? "Cloud on" : "Local-first (offline)"}</Badge>}
      />

      {!enabled && <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">This layer needs the Azure cloud backbone. Enable cloud in the <strong>Cloud</strong> settings page.</Card>}
      {toast && <div className="flex items-center gap-2 rounded-lg border border-greenhouse-200 bg-greenhouse-50 px-3 py-2 text-sm text-greenhouse-800"><CircleCheck size={15} /> {toast}</div>}

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${tab === t.id ? "border-greenhouse-300 bg-greenhouse-50 text-greenhouse-800" : "border-greenhouse-100 bg-white text-slate-600 hover:bg-greenhouse-50"}`}>{t.label}</button>
        ))}
      </div>

      {selected && tab !== "upload" && tab !== "runs" && (
        <p className="text-xs text-slate-500">Dataset: <span className="font-medium text-slate-700">{selected.filename}</span> ({DATASET_TYPE_LABELS[selected.datasetType]})</p>
      )}

      {tab === "upload" && <TestDataUpload client={client} enabled={enabled} projectId={project.id} revision={project.revision} onUploaded={() => { void refresh(); setTab("runs"); }} />}

      {tab === "runs" && (
        <SectionCard title={`Analysis runs (${datasets.length})`} actions={<Button variant="ghost" onClick={refresh} disabled={!enabled || loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</Button>}>
          {datasets.length === 0 ? (
            <p className="text-sm text-slate-500">No datasets yet. Upload test data.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-greenhouse-100 text-slate-500"><th className="py-1.5 pr-3">File</th><th className="py-1.5 pr-3">Type</th><th className="py-1.5 pr-3">Device</th><th className="py-1.5 pr-3">Rows</th><th className="py-1.5 pr-3">Status</th><th className="py-1.5 pr-3"></th></tr></thead>
                <tbody>
                  {datasets.map((d) => (
                    <tr key={d.id} className={`border-b border-greenhouse-50 ${selected?.id === d.id ? "bg-greenhouse-50/50" : ""}`}>
                      <td className="py-2 pr-3 font-medium text-slate-700"><span className="flex items-center gap-1.5"><FileText size={13} className="text-slate-400" />{d.filename}</span></td>
                      <td className="py-2 pr-3 text-slate-500">{DATASET_TYPE_LABELS[d.datasetType]}</td>
                      <td className="py-2 pr-3 text-slate-500">{d.deviceId || "—"}</td>
                      <td className="py-2 pr-3 tabular-nums text-slate-600">{d.rowCount}</td>
                      <td className="py-2 pr-3"><Badge tone={STATUS_TONE[d.analysisStatus]}>{d.analysisStatus}</Badge></td>
                      <td className="py-2 pr-3"><Button variant="ghost" onClick={() => void openDataset(d)}>Open</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {loading && (tab === "signals" || tab === "reports") && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>}

      {tab === "signals" && analysis && (
        <div className="space-y-4">
          <SignalQualityCharts charts={analysis.charts} />
          <TestAnalysisResults result={analysis} />
        </div>
      )}
      {tab === "signals" && !analysis && !loading && <p className="text-sm text-slate-500">Open a dataset from Analysis Runs.</p>}

      {tab === "anomalies" && (analysis ? <SectionCard title={`Anomalies (${analysis.anomalies.length})`}><AnomalyTable anomalies={analysis.anomalies} /></SectionCard> : <p className="text-sm text-slate-500">Open a dataset first.</p>)}

      {tab === "links" && (
        <div className="space-y-4">
          {!analysis ? (
            <p className="text-sm text-slate-500">Open a dataset first.</p>
          ) : (
            <>
              <SectionCard title="Empirical findings → project" description="Turn detected issues into project records. Approve each — nothing is applied automatically.">
                {analysis.detectedIssues.length === 0 ? (
                  <p className="text-sm text-greenhouse-700">No issues detected.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {analysis.detectedIssues.map((issue, i) => (
                      <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm">
                        <span className="text-slate-700">{issue}</span>
                        <span className="flex gap-1.5">
                          <Button variant="ghost" onClick={() => createFmeaFromIssue(issue)} disabled={appliedIssues.includes(issue)}>Add FMEA</Button>
                          <Button variant="ghost" onClick={() => createChangeFromIssue(issue)} disabled={appliedIssues.includes(`chg:${issue}`)}>Add change</Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              {report && (report.linkedFmeaItems.length > 0 || report.linkedTestCases.length > 0) && (
                <SectionCard title="Linked risks & tests" description="From the AI report. Mark linked tests failed when the data shows a failure.">
                  <div className="space-y-1.5">
                    {report.linkedFmeaItems.map((l) => <div key={l.targetId} className="rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm"><Badge tone="violet">FMEA</Badge> <span className="ml-1 text-slate-700">{l.targetId} {l.targetName}</span></div>)}
                    {report.linkedTestCases.map((l) => (
                      <div key={l.targetId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-greenhouse-100 bg-white px-3 py-2 text-sm">
                        <span><Badge tone="blue">Test</Badge> <span className="ml-1 text-slate-700">{l.targetName}</span></span>
                        <Button variant="danger" onClick={() => markTestFailed(l)}>Mark failed</Button>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </>
          )}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-4">
          <SectionCard title="AI test report" description="Grounded in the computed analysis. Does not claim full validation.">
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={generateReport} disabled={!enabled || !selected || loading}>{loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Generate report</Button>
              {!selected && <span className="text-xs text-slate-400">Open a dataset first.</span>}
            </div>
          </SectionCard>
          {report && (
            <Card className="p-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{report.summary}</p>
              {report.recommendations.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Recommendations</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">{report.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
              )}
              {!report.usedLiveModel && <Badge tone="slate">offline summary</Badge>}
              <p className="mt-2 text-[11px] text-slate-400">{report.disclaimer}</p>
            </Card>
          )}
        </div>
      )}

      {tab === "export" && (
        <SectionCard title="Exports" description="Deterministic analysis + report artifacts.">
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={exportReport} disabled={!report}><Download size={14} /> Report (.md)</Button>
            <Button variant="ghost" onClick={exportTelemetryCsv} disabled={!analysis}><Download size={14} /> Telemetry (.csv)</Button>
            <Button variant="ghost" onClick={exportAnomalyCsv} disabled={!analysis}><Download size={14} /> Anomalies (.csv)</Button>
            <Button variant="ghost" onClick={exportSignalSummary} disabled={!analysis}><Download size={14} /> Signal summary (.md)</Button>
            <Button variant="ghost" onClick={exportWifi} disabled={!analysis?.wifiQuality}><Download size={14} /> Wi-Fi (.md)</Button>
            <Button variant="ghost" onClick={exportSoil} disabled={!analysis?.soilCalibration}><Download size={14} /> Soil (.md)</Button>
            <Button variant="ghost" onClick={exportPower} disabled={!analysis?.powerStability}><Download size={14} /> Power (.md)</Button>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
