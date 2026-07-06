"""Full analysis orchestration + grounded AI report generation.

Runs the deterministic analyzers over a dataset, then produces a grounded
natural-language report (Azure OpenAI / Foundry, offline fallback) and links
detected issues to FMEA items, test cases and requirements. Never overclaims
validation from limited data.
"""

from __future__ import annotations

from .anomaly_detection import detect_anomalies
from .log_parser import analyze_power_stability, analyze_wifi_quality, parse_serial_log, rssi_chart
from .telemetry_analyzer import (
    analyze_soil_calibration,
    build_charts,
    compute_signal,
    parse_telemetry,
    telemetry_issues,
)
from .test_intel_types import (
    AnalysisResult,
    ChartPoint,
    ChartSeries,
    DatasetType,
    ReportLink,
    TestDataset,
    TestIntelligenceReport,
)

_SERIAL_TYPES = {DatasetType.SERIAL_LOG, DatasetType.POWER_STABILITY_LOG, DatasetType.WIFI_RSSI_LOG}
_SOIL_TYPES = {DatasetType.SOIL_TEST_LOG, DatasetType.CALIBRATION_LOG}


def run_analysis(dataset: TestDataset, text: str) -> AnalysisResult:
    is_jsonl = dataset.datasetType == DatasetType.TELEMETRY_JSONL or dataset.filename.lower().endswith(".jsonl")
    columns, timestamps, row_count = parse_telemetry(text, is_jsonl)

    signals = []
    for name, values in columns.items():
        if any(v is not None for v in values):
            sa = compute_signal(dataset.id, name, values)
            if sa:
                signals.append(sa)

    charts = build_charts(columns, timestamps)

    log_summary, rssi_series = parse_serial_log(text)
    has_log = bool(
        log_summary.bootCount or log_summary.wifiConnects or log_summary.wifiDisconnects
        or rssi_series or log_summary.sensorOk or log_summary.sensorError or log_summary.brownouts
        or log_summary.telemetrySent or log_summary.telemetryFailed
    )

    anomalies = detect_anomalies(dataset.id, columns, log_summary if has_log else None)

    # RSSI from serial when telemetry has none.
    has_telemetry_rssi = any(v is not None for v in columns.get("rssi", []))
    if rssi_series and not has_telemetry_rssi:
        charts.extend(rssi_chart(rssi_series, log_summary.reboots))

    result = AnalysisResult(datasetId=dataset.id, datasetType=dataset.datasetType, rowCount=row_count, signals=signals, anomalies=anomalies, charts=charts)

    if has_log:
        result.logSummary = log_summary
        result.powerStability = analyze_power_stability(text, log_summary)
    rssi_values = [v for v in columns.get("rssi", []) if v is not None] or rssi_series
    if rssi_values:
        result.wifiQuality = analyze_wifi_quality(rssi_values, log_summary)
    if dataset.datasetType in _SOIL_TYPES or " dry" in text.lower() or "wet" in text.lower():
        result.soilCalibration = analyze_soil_calibration(text)

    # Detected issues + warnings.
    issues = telemetry_issues(columns, row_count)
    if has_log:
        if log_summary.reboots >= 3:
            issues.append(f"{log_summary.reboots} reboots in the serial log — check power integrity.")
        if log_summary.brownouts:
            issues.append(f"{log_summary.brownouts} brownout indication(s) in the serial log.")
        if log_summary.sensorError:
            issues.append(f"{log_summary.sensorError} sensor error line(s) in the serial log.")
        if log_summary.telemetryFailed:
            issues.append(f"{log_summary.telemetryFailed} telemetry failures in the serial log.")
    if result.soilCalibration and result.soilCalibration.calibrationNeeded and result.soilCalibration.separation is not None:
        issues.append("Soil dry/wet separation is weak — recalibration recommended.")
    result.detectedIssues = issues

    # Attach anomaly counts to signals.
    counts: dict[str, int] = {}
    for a in anomalies:
        counts[a.signalName] = counts.get(a.signalName, 0) + 1
    for sa in result.signals:
        sa.anomalyCount = counts.get(sa.signalName, 0)

    if row_count == 0 and not has_log:
        result.warnings.append("No structured telemetry or recognizable log lines were parsed — check the file format.")
    return result


# --------------------------------------------------------------- report -------
def _grounded_summary(dataset: TestDataset, result: AnalysisResult) -> tuple[str, bool]:
    from ..agents.foundry_provider import get_provider

    facts = [f"Dataset type: {dataset.datasetType.value}", f"Rows: {result.rowCount}"]
    for sa in result.signals:
        facts.append(f"{sa.signalName}: min={sa.min} max={sa.max} mean={sa.mean} missing={sa.missingCount} trend={sa.trendSummary} flags={','.join(sa.qualityFlags) or 'none'}")
    if result.logSummary:
        ls = result.logSummary
        facts.append(f"Log: boots={ls.bootCount} reboots={ls.reboots} wifi_disc={ls.wifiDisconnects} brownouts={ls.brownouts} sensor_err={ls.sensorError} telem_fail={ls.telemetryFailed}")
    if result.wifiQuality:
        facts.append(f"Wi-Fi: {result.wifiQuality.conclusion}")
    if result.powerStability:
        facts.append(f"Power: {result.powerStability.conclusion}")
    if result.soilCalibration:
        facts.append(f"Soil calibration: {result.soilCalibration.notes} (confidence {result.soilCalibration.categoryConfidence})")
    facts.append(f"Anomalies: {len(result.anomalies)}")
    facts.append(f"Issues: {'; '.join(result.detectedIssues) or 'none'}")

    system = (
        "You summarize computed hardware test-data analysis for a greenhouse sensor prototype. "
        "Ground your summary ONLY in the provided computed facts. Say what happened, likely causes, "
        "linked risks, and recommended tests/fixes. Do NOT overclaim — limited prototype data is not "
        "full validation, safety, or manufacturing readiness. Hardware engineering only."
    )
    provider = get_provider()
    chat = provider.chat(system, "Computed facts:\n" + "\n".join(facts), max_tokens=700)
    return chat.text, chat.used_live_model


def _links(project_context: dict, result: AnalysisResult) -> tuple[list[ReportLink], list[ReportLink], list[ReportLink]]:
    blob = (" ".join(result.detectedIssues) + " " + " ".join(s.signalName for s in result.signals)).lower()
    if result.logSummary and result.logSummary.reboots >= 3:
        blob += " reboot power"
    fmea_links: list[ReportLink] = []
    for f in project_context.get("fmea", []) if isinstance(project_context.get("fmea"), list) else []:
        if not isinstance(f, dict):
            continue
        fm = str(f.get("failureMode", "")).lower()
        if any(kw in blob and kw in fm for kw in ("soil", "rssi", "wi-fi", "wifi", "antenna", "power", "reboot", "humidity", "temperature", "light", "regulator")):
            fmea_links.append(ReportLink(targetType="fmea", targetId=str(f.get("code", f.get("id", ""))), targetName=str(f.get("failureMode", "")), reason="Empirical evidence relates to this failure mode."))
    test_links: list[ReportLink] = []
    for t in project_context.get("tests", []) if isinstance(project_context.get("tests"), list) else []:
        if isinstance(t, dict):
            title = str(t.get("title", "")).lower()
            if any(sig.signalName in title or (sig.signalName == "rssi" and "wi" in title) for sig in result.signals):
                test_links.append(ReportLink(targetType="test_case", targetId=str(t.get("id", "")), targetName=str(t.get("title", "")), reason="Test relates to an analyzed signal."))
    req_links: list[ReportLink] = []
    for r in project_context.get("requirements", []) if isinstance(project_context.get("requirements"), list) else []:
        if isinstance(r, dict):
            req_links.append(ReportLink(targetType="requirement", targetId=str(r.get("code", r.get("id", ""))), targetName=str(r.get("code", "")), reason="Related requirement."))
    return fmea_links[:6], test_links[:6], req_links[:6]


def _recommendations(result: AnalysisResult) -> list[str]:
    recs: list[str] = []
    if result.powerStability and result.powerStability.suspiciousRestarts:
        recs.append("Add a power-integrity bring-up test (scope the 3V3 rail during Wi-Fi TX).")
    if result.wifiQuality and result.wifiQuality.rssiMean is not None and result.wifiQuality.rssiMean < -75:
        recs.append("Re-run the Wi-Fi range test after confirming the antenna keep-out.")
    if result.soilCalibration and result.soilCalibration.calibrationNeeded:
        recs.append("Recalibrate the soil probe with clean dry/wet references.")
    for sa in result.signals:
        if "stuck_value" in sa.qualityFlags:
            recs.append(f"Investigate a stuck {sa.signalName} reading (possible sensor/wiring fault).")
        if "high_missing_rate" in sa.qualityFlags:
            recs.append(f"Investigate missing {sa.signalName} data (sampling / transport issue).")
    if not recs:
        recs.append("Collect a longer dataset and confirm findings before PCB/greenhouse decisions.")
    return recs


def generate_report(dataset: TestDataset, result: AnalysisResult, project_context: dict) -> TestIntelligenceReport:
    summary, used_live = _grounded_summary(dataset, result)
    fmea_links, test_links, req_links = _links(project_context, result)
    return TestIntelligenceReport(
        datasetId=dataset.id,
        projectId=dataset.projectId,
        summary=summary,
        detectedIssues=result.detectedIssues,
        linkedFmeaItems=fmea_links,
        linkedTestCases=test_links,
        linkedRequirements=req_links,
        recommendations=_recommendations(result),
        chartSignals=[c.signalName for c in result.charts],
        usedLiveModel=used_live,
    )


def synthetic_signal_series(name: str, values: list[float]) -> ChartSeries:
    return ChartSeries(signalName=name, points=[ChartPoint(index=i, value=v) for i, v in enumerate(values)])
