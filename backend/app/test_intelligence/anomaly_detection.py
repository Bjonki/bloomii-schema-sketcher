"""Deterministic anomaly detection over parsed signals + log summary.

Simple, explainable rules first (gaps, out-of-range, jumps, stuck values,
saturation, weak RSSI, implausible soil/humidity/light, repeated reboots).
"""

from __future__ import annotations

from .test_intel_types import Anomaly, AnomalyType, LogSummary, Severity

# Plausible physical ranges for the greenhouse sensor signals.
_RANGES: dict[str, tuple[float, float]] = {
    "temperature": (-40, 85),
    "humidity": (0, 100),
    "soil_raw": (0, 4095),
    "light": (0, 65535),
    "rssi": (-100, 0),
    "battery": (0, 100),
}
_JUMP_FACTOR = 0.5  # fraction of full range that counts as a "sudden jump"
_STUCK_RUN = 8


def detect_anomalies(dataset_id: str, columns: dict[str, list[float | None]], log_summary: LogSummary | None) -> list[Anomaly]:
    anomalies: list[Anomaly] = []

    for name, values in columns.items():
        if not any(v is not None for v in values):
            continue
        lo, hi = _RANGES.get(name, (float("-inf"), float("inf")))
        span = (hi - lo) if hi > lo and hi != float("inf") else None

        # 1) Missing gaps (runs of None >= 3).
        anomalies.extend(_missing_gaps(dataset_id, name, values))

        prev: float | None = None
        run_val: float | None = None
        run_len = 0
        for i, v in enumerate(values):
            if v is None:
                prev = None
                run_len = 0
                continue
            # 2) Out of range.
            if v < lo or v > hi:
                anomalies.append(_a(dataset_id, name, AnomalyType.OUT_OF_RANGE, i, v, Severity.ERROR, f"{name}={v} outside plausible range [{lo}, {hi}]"))
            # Signal-specific
            if name == "humidity" and (v > 100 or v < 0):
                anomalies.append(_a(dataset_id, name, AnomalyType.HUMIDITY_OUT_OF_BOUNDS, i, v, Severity.ERROR, f"Humidity {v} outside 0–100 %RH"))
            if name == "light" and v >= 65535:
                anomalies.append(_a(dataset_id, name, AnomalyType.LIGHT_MAXED, i, v, Severity.WARNING, "Light sensor saturated (max value)"))
            if name == "soil_raw" and (v < 0 or v > 4095):
                anomalies.append(_a(dataset_id, name, AnomalyType.IMPLAUSIBLE_SOIL, i, v, Severity.ERROR, f"Soil raw {v} implausible (expect 0–4095)"))
            if name == "rssi" and v < -85:
                anomalies.append(_a(dataset_id, name, AnomalyType.WEAK_RSSI, i, v, Severity.WARNING, f"Weak RSSI {v} dBm"))
            # 3) Sudden jump.
            if prev is not None and span and abs(v - prev) > _JUMP_FACTOR * span:
                anomalies.append(_a(dataset_id, name, AnomalyType.SUDDEN_JUMP, i, v, Severity.WARNING, f"{name} jumped from {prev} to {v}"))
            # 4) Stuck value.
            if v == run_val:
                run_len += 1
                if run_len == _STUCK_RUN:
                    anomalies.append(_a(dataset_id, name, AnomalyType.STUCK_VALUE, i, v, Severity.WARNING, f"{name} stuck at {v} for {_STUCK_RUN}+ samples"))
            else:
                run_val = v
                run_len = 1
            prev = v

    # 5) Repeated reboot from serial log.
    if log_summary and log_summary.reboots >= 3:
        anomalies.append(_a(dataset_id, "power", AnomalyType.REPEATED_REBOOT, None, float(log_summary.reboots), Severity.CRITICAL, f"{log_summary.reboots} reboots detected — possible restart loop"))

    return anomalies


def _missing_gaps(dataset_id: str, name: str, values: list[float | None]) -> list[Anomaly]:
    out: list[Anomaly] = []
    start = None
    for i, v in enumerate(values):
        if v is None:
            if start is None:
                start = i
        else:
            if start is not None and i - start >= 3:
                out.append(_a(dataset_id, name, AnomalyType.MISSING_GAP, start, None, Severity.WARNING, f"Missing {name} for {i - start} samples (index {start}–{i - 1})"))
            start = None
    if start is not None and len(values) - start >= 3:
        out.append(_a(dataset_id, name, AnomalyType.MISSING_GAP, start, None, Severity.WARNING, f"Missing {name} for {len(values) - start} samples at end"))
    return out


def _a(dataset_id: str, signal: str, atype: AnomalyType, index: int | None, value: float | None, severity: Severity, message: str) -> Anomaly:
    return Anomaly(datasetId=dataset_id, signalName=signal, anomalyType=atype, index=index, value=value, severity=severity, message=message)
