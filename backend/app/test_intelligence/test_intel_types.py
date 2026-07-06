"""Simulation / Test Intelligence Layer — data models.

Uses Azure compute + AI to analyze collected prototype test data (serial logs,
telemetry CSV/JSONL, calibration/field logs) with DETERMINISTIC analysis first,
then optional grounded AI summaries. This is NOT a replacement for real lab
testing — it supports early sanity checks, coverage and analysis of collected
data. Hardware engineering scope only.
"""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4

from pydantic import BaseModel, Field


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:12]}"


# --------------------------------------------------------------------- enums --
class DatasetType(str, Enum):
    SERIAL_LOG = "serial_log"
    TELEMETRY_CSV = "telemetry_csv"
    TELEMETRY_JSONL = "telemetry_jsonl"
    CALIBRATION_LOG = "calibration_log"
    GREENHOUSE_RUN = "greenhouse_run"
    WIFI_RSSI_LOG = "wifi_rssi_log"
    SOIL_TEST_LOG = "soil_test_log"
    POWER_STABILITY_LOG = "power_stability_log"


class ParseStatus(str, Enum):
    NOT_PARSED = "not_parsed"
    PARSING = "parsing"
    PARSED = "parsed"
    FAILED = "failed"


class AnalysisStatus(str, Enum):
    NOT_ANALYZED = "not_analyzed"
    ANALYZING = "analyzing"
    ANALYZED = "analyzed"
    FAILED = "failed"


class AnomalyType(str, Enum):
    MISSING_GAP = "missing_gap"
    OUT_OF_RANGE = "out_of_range"
    SUDDEN_JUMP = "sudden_jump"
    STUCK_VALUE = "stuck_value"
    SATURATION = "saturation"
    REPEATED_REBOOT = "repeated_reboot"
    WEAK_RSSI = "weak_rssi"
    IMPLAUSIBLE_SOIL = "implausible_soil"
    HUMIDITY_OUT_OF_BOUNDS = "humidity_out_of_bounds"
    LIGHT_MAXED = "light_maxed"


class Severity(str, Enum):
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


# -------------------------------------------------------------------- models --
class TestDataset(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("ds"))
    projectId: str
    deviceId: str = ""
    revisionId: str = ""
    datasetType: DatasetType = DatasetType.SERIAL_LOG
    filename: str = ""
    contentType: str = "text/plain"
    blobPath: str = ""
    artifactId: str = ""  # Knowledge Lake link
    hash: str = ""
    rowCount: int = 0
    parseStatus: ParseStatus = ParseStatus.NOT_PARSED
    analysisStatus: AnalysisStatus = AnalysisStatus.NOT_ANALYZED
    createdAt: str = Field(default_factory=now_iso)


class SignalAnalysis(BaseModel):
    datasetId: str
    signalName: str
    sampleCount: int = 0
    min: float | None = None
    max: float | None = None
    mean: float | None = None
    median: float | None = None
    missingCount: int = 0
    anomalyCount: int = 0
    trendSummary: str = ""
    qualityFlags: list[str] = Field(default_factory=list)
    notes: str = ""


class Anomaly(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("anom"))
    datasetId: str = ""
    signalName: str = ""
    anomalyType: AnomalyType
    index: int | None = None
    timestamp: str | None = None
    value: float | None = None
    severity: Severity = Severity.WARNING
    message: str = ""


class ChartMarker(BaseModel):
    index: int
    kind: str  # reboot | gap | offline
    label: str = ""


class ChartPoint(BaseModel):
    index: int
    t: str | None = None
    value: float | None = None


class ChartSeries(BaseModel):
    signalName: str
    unit: str = ""
    points: list[ChartPoint] = Field(default_factory=list)
    markers: list[ChartMarker] = Field(default_factory=list)


class LogSummary(BaseModel):
    bootCount: int = 0
    firmwareVersion: str = ""
    deviceId: str = ""
    wifiConnects: int = 0
    wifiDisconnects: int = 0
    rssiSamples: list[float] = Field(default_factory=list)
    sensorOk: int = 0
    sensorError: int = 0
    i2cDevicesFound: list[str] = Field(default_factory=list)
    brownouts: int = 0
    reboots: int = 0
    telemetrySent: int = 0
    telemetryFailed: int = 0


class WifiQuality(BaseModel):
    rssiMin: float | None = None
    rssiMean: float | None = None
    rssiMax: float | None = None
    offlinePeriods: int = 0
    reconnectCount: int = 0
    weakSignalCount: int = 0
    weakThresholdDbm: int = -75
    conclusion: str = ""


class PowerStability(BaseModel):
    resets: int = 0
    brownoutKeywords: int = 0
    uptimeDrops: int = 0
    suspiciousRestarts: int = 0
    conclusion: str = ""


class SoilCalibration(BaseModel):
    dryMean: float | None = None
    moistMean: float | None = None
    wetMean: float | None = None
    separation: float | None = None
    overlap: bool = False
    categoryConfidence: str = "low"  # low | medium | high
    calibrationNeeded: bool = True
    notes: str = ""


class AnalysisResult(BaseModel):
    datasetId: str
    datasetType: DatasetType
    rowCount: int = 0
    signals: list[SignalAnalysis] = Field(default_factory=list)
    anomalies: list[Anomaly] = Field(default_factory=list)
    charts: list[ChartSeries] = Field(default_factory=list)
    logSummary: LogSummary | None = None
    wifiQuality: WifiQuality | None = None
    powerStability: PowerStability | None = None
    soilCalibration: SoilCalibration | None = None
    detectedIssues: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ReportLink(BaseModel):
    targetType: str  # fmea | test_case | requirement
    targetId: str
    targetName: str = ""
    reason: str = ""


class TestIntelligenceReport(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("tir"))
    datasetId: str
    projectId: str = ""
    summary: str = ""
    detectedIssues: list[str] = Field(default_factory=list)
    linkedFmeaItems: list[ReportLink] = Field(default_factory=list)
    linkedTestCases: list[ReportLink] = Field(default_factory=list)
    linkedRequirements: list[ReportLink] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    chartSignals: list[str] = Field(default_factory=list)
    usedLiveModel: bool = False
    disclaimer: str = "Analysis of limited prototype data — not full validation, safety, or manufacturing-readiness."
    createdAt: str = Field(default_factory=now_iso)


# ---------------------------------------------------------- requests / apply --
class AnalyzeRequest(BaseModel):
    pass


class ReportRequest(BaseModel):
    # Read-only project snapshot for linking (FMEA codes, test case ids/titles,
    # requirement codes). Assembled by the frontend.
    projectContext: dict = Field(default_factory=dict)


# Column detection aliases for telemetry parsing.
COLUMN_ALIASES: dict[str, list[str]] = {
    "timestamp": ["recorded_at", "received_at", "timestamp", "time", "ts", "datetime"],
    "temperature": ["temperature", "temp", "temp_c", "temperature_c"],
    "humidity": ["humidity", "rh", "humidity_pct", "relative_humidity"],
    "soil_raw": ["soil_raw", "soil", "soil_moisture_raw", "moisture_raw", "soil_adc"],
    "light": ["light", "light_raw", "lux", "illuminance"],
    "rssi": ["signal_strength", "rssi", "wifi_rssi"],
    "battery": ["battery_percent", "battery", "vbat"],
    "sensor_status": ["sensor_status", "sensor_state"],
    "power_status": ["power_status", "reset_reason"],
}

SIGNAL_UNITS: dict[str, str] = {
    "temperature": "°C",
    "humidity": "%RH",
    "soil_raw": "raw",
    "light": "lux",
    "rssi": "dBm",
    "battery": "%",
}

DATASET_TYPE_LABELS: dict[DatasetType, str] = {
    DatasetType.SERIAL_LOG: "Serial log",
    DatasetType.TELEMETRY_CSV: "Telemetry CSV",
    DatasetType.TELEMETRY_JSONL: "Telemetry JSONL",
    DatasetType.CALIBRATION_LOG: "Calibration log",
    DatasetType.GREENHOUSE_RUN: "Greenhouse run",
    DatasetType.WIFI_RSSI_LOG: "Wi-Fi RSSI log",
    DatasetType.SOIL_TEST_LOG: "Soil dry/wet log",
    DatasetType.POWER_STABILITY_LOG: "Power stability log",
}
