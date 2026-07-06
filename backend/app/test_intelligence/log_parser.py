"""Serial log parsing + Wi-Fi/power analyzers + in-memory store.

Deterministic parsing of ESP32-style serial logs to detect boots, firmware
version, device id, Wi-Fi events, RSSI, sensor status, I2C scan, brownouts and
telemetry outcomes. Handles noisy logs gracefully.
"""

from __future__ import annotations

import re
import threading

from .test_intel_types import (
    AnalysisResult,
    ChartMarker,
    ChartPoint,
    ChartSeries,
    LogSummary,
    PowerStability,
    TestDataset,
    TestIntelligenceReport,
    WifiQuality,
)

_BOOT_RE = re.compile(r"\b(boot|rst:|reset reason|starting|setup\(\))\b", re.IGNORECASE)
_FW_RE = re.compile(r"(?:firmware|fw|version|ver)\s*[:=]?\s*v?(\d+\.\d+(?:\.\d+)?)", re.IGNORECASE)
_DEVID_RE = re.compile(r"(?:device[_ ]?id|deviceid|chip id|mac)\s*[:=]\s*([0-9A-Fa-f:\-]{4,})", re.IGNORECASE)
_WIFI_CONNECT_RE = re.compile(r"\b(wifi|wi-fi).{0,20}(connected|got ip|associated)\b", re.IGNORECASE)
_WIFI_DISCONNECT_RE = re.compile(r"\b(wifi|wi-fi).{0,20}(disconnected|lost|reconnect)\b", re.IGNORECASE)
_RSSI_RE = re.compile(r"rssi\s*[:=]?\s*(-?\d{1,3})", re.IGNORECASE)
_SENSOR_OK_RE = re.compile(r"\bsensor\b.{0,15}\b(ok|ready|init(?:ialized)?)\b", re.IGNORECASE)
_SENSOR_ERR_RE = re.compile(r"\bsensor\b.{0,15}\b(error|fail(?:ed)?|not found|timeout)\b", re.IGNORECASE)
_I2C_RE = re.compile(r"i2c.{0,20}(0x[0-9A-Fa-f]{2})", re.IGNORECASE)
_BROWNOUT_RE = re.compile(r"\b(brownout|brown-out|under-?voltage|power ?fail)\b", re.IGNORECASE)
_TELEM_SENT_RE = re.compile(r"\b(telemetry|payload|post).{0,15}\b(sent|ok|200|202|success)\b", re.IGNORECASE)
_TELEM_FAIL_RE = re.compile(r"\b(telemetry|payload|post).{0,15}\b(fail(?:ed)?|error|timeout|retry)\b", re.IGNORECASE)


def parse_serial_log(text: str) -> tuple[LogSummary, list[float]]:
    summary = LogSummary()
    rssi_series: list[float] = []
    i2c: set[str] = set()

    for line in text.splitlines():
        if _BOOT_RE.search(line):
            summary.bootCount += 1
            summary.reboots += 1
        if not summary.firmwareVersion:
            m = _FW_RE.search(line)
            if m:
                summary.firmwareVersion = m.group(1)
        if not summary.deviceId:
            m = _DEVID_RE.search(line)
            if m:
                summary.deviceId = m.group(1)
        if _WIFI_CONNECT_RE.search(line):
            summary.wifiConnects += 1
        if _WIFI_DISCONNECT_RE.search(line):
            summary.wifiDisconnects += 1
        m = _RSSI_RE.search(line)
        if m:
            try:
                rssi_series.append(float(m.group(1)))
            except ValueError:
                pass
        if _SENSOR_OK_RE.search(line):
            summary.sensorOk += 1
        if _SENSOR_ERR_RE.search(line):
            summary.sensorError += 1
        for m in _I2C_RE.finditer(line):
            i2c.add(m.group(1).lower())
        if _BROWNOUT_RE.search(line):
            summary.brownouts += 1
        if _TELEM_SENT_RE.search(line):
            summary.telemetrySent += 1
        if _TELEM_FAIL_RE.search(line):
            summary.telemetryFailed += 1

    # First boot line is the initial power-on, not a reboot loop signal.
    summary.reboots = max(0, summary.reboots - 1)
    summary.rssiSamples = rssi_series
    summary.i2cDevicesFound = sorted(i2c)
    return summary, rssi_series


def analyze_wifi_quality(rssi_series: list[float], summary: LogSummary, weak_dbm: int = -75) -> WifiQuality:
    wifi = WifiQuality(weakThresholdDbm=weak_dbm, reconnectCount=summary.wifiDisconnects)
    if rssi_series:
        wifi.rssiMin = min(rssi_series)
        wifi.rssiMax = max(rssi_series)
        wifi.rssiMean = round(sum(rssi_series) / len(rssi_series), 1)
        wifi.weakSignalCount = sum(1 for r in rssi_series if r < weak_dbm)
    wifi.offlinePeriods = summary.wifiDisconnects
    if wifi.rssiMean is None:
        wifi.conclusion = "No RSSI samples found in the log."
    elif wifi.rssiMean < weak_dbm:
        wifi.conclusion = f"Weak average RSSI ({wifi.rssiMean} dBm) — check antenna keep-out and placement."
    elif wifi.reconnectCount > 3:
        wifi.conclusion = f"Frequent reconnects ({wifi.reconnectCount}) — investigate Wi-Fi stability."
    else:
        wifi.conclusion = "Wi-Fi signal looks acceptable in this sample."
    return wifi


def analyze_power_stability(text: str, summary: LogSummary) -> PowerStability:
    ps = PowerStability(resets=summary.reboots, brownoutKeywords=summary.brownouts)
    # Uptime drops: a boot appearing shortly after telemetry suggests a restart loop.
    ps.uptimeDrops = summary.reboots
    ps.suspiciousRestarts = summary.reboots if summary.reboots >= 3 else 0
    if summary.brownouts > 0:
        ps.conclusion = f"{summary.brownouts} brownout indication(s) — check the 3V3 rail/regulator and decoupling."
    elif summary.reboots >= 3:
        ps.conclusion = f"{summary.reboots} reboots — possible restart loop; check power integrity and watchdog."
    else:
        ps.conclusion = "No power-stability red flags in this sample."
    return ps


def rssi_chart(rssi_series: list[float], reboots: int) -> list[ChartSeries]:
    if not rssi_series:
        return []
    points = [ChartPoint(index=i, value=v) for i, v in enumerate(rssi_series)]
    markers = [ChartMarker(index=0, kind="reboot", label="boot")] if reboots else []
    return [ChartSeries(signalName="rssi", unit="dBm", points=points, markers=markers)]


# ------------------------------------------------------------------- store ----
class TestIntelStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._datasets: dict[str, TestDataset] = {}
        self._results: dict[str, AnalysisResult] = {}
        self._reports: dict[str, TestIntelligenceReport] = {}
        self._raw: dict[str, str] = {}

    def add_dataset(self, ds: TestDataset) -> TestDataset:
        with self._lock:
            self._datasets[ds.id] = ds
            return ds

    def get_dataset(self, ds_id: str) -> TestDataset | None:
        with self._lock:
            return self._datasets.get(ds_id)

    def list_datasets(self, project_id: str) -> list[TestDataset]:
        with self._lock:
            return [d for d in self._datasets.values() if d.projectId == project_id]

    def find_by_hash(self, project_id: str, hash_: str) -> TestDataset | None:
        with self._lock:
            for d in self._datasets.values():
                if d.projectId == project_id and d.hash == hash_:
                    return d
            return None

    def set_raw(self, ds_id: str, text: str) -> None:
        with self._lock:
            self._raw[ds_id] = text

    def get_raw(self, ds_id: str) -> str:
        with self._lock:
            return self._raw.get(ds_id, "")

    def set_result(self, ds_id: str, result: AnalysisResult) -> None:
        with self._lock:
            self._results[ds_id] = result

    def get_result(self, ds_id: str) -> AnalysisResult | None:
        with self._lock:
            return self._results.get(ds_id)

    def set_report(self, ds_id: str, report: TestIntelligenceReport) -> None:
        with self._lock:
            self._reports[ds_id] = report

    def get_report(self, ds_id: str) -> TestIntelligenceReport | None:
        with self._lock:
            return self._reports.get(ds_id)


_store: TestIntelStore | None = None


def get_test_intel_store() -> TestIntelStore:
    global _store
    if _store is None:
        _store = TestIntelStore()
    return _store
