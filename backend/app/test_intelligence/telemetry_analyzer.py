"""Telemetry CSV/JSONL analysis + soil calibration analyzer.

Parses telemetry into per-signal series (handling missing/dirty rows), computes
robust statistics + trends, builds chart series, and analyzes soil dry/wet
separation. Deterministic — no fabricated values.
"""

from __future__ import annotations

import json
from statistics import median as _median

from .test_intel_types import (
    COLUMN_ALIASES,
    SIGNAL_UNITS,
    ChartPoint,
    ChartSeries,
    SignalAnalysis,
    SoilCalibration,
)

_CANONICAL_NUMERIC = ["temperature", "humidity", "soil_raw", "light", "rssi", "battery"]


def _to_float(value) -> float | None:  # noqa: ANN001
    if value is None:
        return None
    s = str(value).strip()
    if s == "" or s.lower() in ("na", "n/a", "null", "none", "nan"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _canonical_for(header: str) -> str | None:
    low = header.strip().lower()
    for canonical, aliases in COLUMN_ALIASES.items():
        if low in aliases:
            return canonical
    return None


def parse_telemetry(text: str, is_jsonl: bool) -> tuple[dict[str, list[float | None]], list[str | None], int]:
    """Return (columns{canonical: [values]}, timestamps, rowCount). Robust to dirty rows."""
    columns: dict[str, list[float | None]] = {c: [] for c in _CANONICAL_NUMERIC}
    timestamps: list[str | None] = []
    row_count = 0

    if is_jsonl or text.lstrip().startswith("{"):
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(obj, dict):
                continue
            row_count += 1
            _ingest_row({str(k).lower(): v for k, v in obj.items()}, columns, timestamps)
        return columns, timestamps, row_count

    # CSV
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        return columns, timestamps, 0
    header = [h.strip() for h in lines[0].split(",")]
    canon_by_idx = {i: _canonical_for(h) for i, h in enumerate(header)}
    ts_idx = next((i for i, h in enumerate(header) if _canonical_for(h) == "timestamp"), None)
    for raw in lines[1:]:
        cells = raw.split(",")
        row_count += 1
        row: dict[str, object] = {}
        for i, cell in enumerate(cells):
            canonical = canon_by_idx.get(i)
            if canonical and canonical != "timestamp":
                row[canonical] = cell
        _ingest_row(row, columns, timestamps, ts=(cells[ts_idx].strip() if ts_idx is not None and ts_idx < len(cells) else None))
    return columns, timestamps, row_count


def _ingest_row(row: dict, columns: dict[str, list[float | None]], timestamps: list, ts: str | None = None) -> None:  # noqa: ANN001
    # Map any aliased keys in a JSONL object to canonical.
    normalized: dict[str, object] = {}
    for key, value in row.items():
        canonical = _canonical_for(str(key)) or (key if key in columns else None)
        if canonical and canonical in columns:
            normalized[canonical] = value
        elif canonical == "timestamp":
            ts = ts or (str(value) if value is not None else None)
    for canonical in _CANONICAL_NUMERIC:
        columns[canonical].append(_to_float(normalized.get(canonical)))
    timestamps.append(ts)


def compute_signal(dataset_id: str, name: str, values: list[float | None]) -> SignalAnalysis | None:
    present = [v for v in values if v is not None]
    if not present and not values:
        return None
    sa = SignalAnalysis(datasetId=dataset_id, signalName=name, sampleCount=len(values), missingCount=len(values) - len(present))
    if present:
        sa.min = round(min(present), 3)
        sa.max = round(max(present), 3)
        sa.mean = round(sum(present) / len(present), 3)
        sa.median = round(_median(present), 3)
        sa.trendSummary = _trend(present)
        sa.qualityFlags = _quality_flags(name, present, sa.missingCount, len(values))
    else:
        sa.trendSummary = "no numeric samples"
        sa.qualityFlags = ["no_data"]
    return sa


def _trend(values: list[float]) -> str:
    if len(values) < 6:
        return "insufficient samples for trend"
    third = len(values) // 3
    early = sum(values[:third]) / third
    late = sum(values[-third:]) / third
    delta = late - early
    scale = (max(values) - min(values)) or 1.0
    if abs(delta) < 0.1 * scale:
        return "stable"
    return "rising" if delta > 0 else "falling"


def _quality_flags(name: str, present: list[float], missing: int, total: int) -> list[str]:
    flags: list[str] = []
    if total and missing / total > 0.2:
        flags.append("high_missing_rate")
    if len(set(round(v, 2) for v in present)) == 1 and len(present) > 5:
        flags.append("stuck_value")
    if name == "humidity" and (max(present) > 100 or min(present) < 0):
        flags.append("humidity_out_of_bounds")
    if name == "light" and max(present) >= 65535:
        flags.append("light_saturated")
    if name == "rssi" and (sum(1 for v in present if v < -75) / len(present)) > 0.3:
        flags.append("weak_rssi")
    return flags


def build_charts(columns: dict[str, list[float | None]], timestamps: list[str | None]) -> list[ChartSeries]:
    charts: list[ChartSeries] = []
    for name in _CANONICAL_NUMERIC:
        values = columns.get(name, [])
        if not any(v is not None for v in values):
            continue
        points = [ChartPoint(index=i, t=timestamps[i] if i < len(timestamps) else None, value=v) for i, v in enumerate(values)]
        charts.append(ChartSeries(signalName=name, unit=SIGNAL_UNITS.get(name, ""), points=points))
    return charts


def telemetry_issues(columns: dict[str, list[float | None]], row_count: int) -> list[str]:
    issues: list[str] = []
    if row_count == 0:
        issues.append("No telemetry rows parsed — check the file format.")
    hum = [v for v in columns.get("humidity", []) if v is not None]
    if hum and any(v > 100 or v < 0 for v in hum):
        issues.append("Humidity values outside 0–100 %RH detected.")
    light = [v for v in columns.get("light", []) if v is not None]
    if light and max(light) >= 65535:
        issues.append("Light sensor saturation (max value) detected.")
    rssi = [v for v in columns.get("rssi", []) if v is not None]
    if rssi and (sum(1 for v in rssi if v < -75) / len(rssi)) > 0.3:
        issues.append("Frequent weak RSSI (< -75 dBm) periods.")
    return issues


# ---------------------------------------------------- soil dry/wet analyzer ---
def analyze_soil_calibration(text: str) -> SoilCalibration:
    groups: dict[str, list[float]] = {"dry": [], "moist": [], "wet": []}
    for line in text.splitlines():
        low = line.lower()
        label = "dry" if "dry" in low else "wet" if "wet" in low else "moist" if ("moist" in low or "damp" in low) else None
        if label is None:
            continue
        for token in line.replace(",", " ").split():
            v = _to_float(token)
            if v is not None:
                groups[label].append(v)
                break
    cal = SoilCalibration()
    means = {}
    for label, vals in groups.items():
        if vals:
            means[label] = sum(vals) / len(vals)
    cal.dryMean = round(means["dry"], 1) if "dry" in means else None
    cal.moistMean = round(means["moist"], 1) if "moist" in means else None
    cal.wetMean = round(means["wet"], 1) if "wet" in means else None

    if cal.dryMean is not None and cal.wetMean is not None:
        cal.separation = round(abs(cal.dryMean - cal.wetMean), 1)
        dry_vals, wet_vals = groups["dry"], groups["wet"]
        cal.overlap = bool(dry_vals and wet_vals and (min(max(dry_vals), max(wet_vals)) >= max(min(dry_vals), min(wet_vals))))
        if cal.separation > 800 and not cal.overlap:
            cal.categoryConfidence = "high"
            cal.calibrationNeeded = False
            cal.notes = "Clear dry/wet separation."
        elif cal.separation > 300:
            cal.categoryConfidence = "medium"
            cal.notes = "Moderate separation — set thresholds carefully."
        else:
            cal.categoryConfidence = "low"
            cal.notes = "Weak separation / overlap — recalibrate or improve probe contact."
    else:
        cal.notes = "Need labelled dry and wet samples to assess separation."
    return cal
