"""Simulation / Test Intelligence Layer tests (offline, deterministic)."""

from __future__ import annotations

from tests.conftest import make_project

SERIAL_LOG = (
    "rst:0x1 boot\n"
    "Firmware version: 1.2.0\n"
    "Device ID: 24:6F:28:AA:BB:CC\n"
    "I2C device found at 0x44\n"
    "Sensor SHT3x ready\n"
    "WiFi connected, got IP\n"
    "RSSI: -62\n"
    "Telemetry POST sent 202\n"
    "WiFi disconnected, reconnect\n"
    "RSSI: -88\n"
    "Brownout detected\n"
    "rst:0xc boot\n"
    "rst:0xc boot\n"
    "rst:0xc boot\n"
    "Sensor error: timeout\n"
    "Telemetry POST failed timeout\n"
)

TELEMETRY_CSV = (
    "recorded_at,temperature,humidity,soil_raw,light,signal_strength\n"
    "2026-07-01T00:00:00Z,22.5,55,3100,1200,-60\n"
    "2026-07-01T00:15:00Z,22.7,56,3080,1300,-61\n"
    "2026-07-01T00:30:00Z,22.6,120,3090,65535,-62\n"  # humidity out of bounds + light saturated
    "2026-07-01T00:45:00Z,,,,,\n"  # missing row
    "2026-07-01T01:00:00Z,40.0,58,3050,1250,-90\n"  # temp jump + weak rssi
)

SOIL_LOG = (
    "dry sample 1: 3200\n"
    "dry sample 2: 3180\n"
    "moist sample: 2400\n"
    "wet sample 1: 1400\n"
    "wet sample 2: 1420\n"
)

CONTEXT = {
    "fmea": [{"code": "FMEA-SOIL-001", "failureMode": "Soil probe corrosion"}, {"code": "FMEA-PWR-001", "failureMode": "Power reboot loop"}],
    "tests": [{"id": "tc1", "title": "Soil read sanity"}, {"id": "tc2", "title": "Wi-Fi reconnect"}],
    "requirements": [{"code": "REQ-SOIL-001"}],
}


def _reset():
    import app.test_intelligence.log_parser as lp

    lp._store = None


def _upload(client, pid, name, content, dtype):
    files = {"file": (name, content.encode("utf-8"), "text/plain")}
    return client.post("/test-intel/upload", files=files, data={"project_id": pid, "device_id": "dev-1", "dataset_type": dtype})


def test_serial_log_parsing(client):
    _reset()
    pid = make_project(client)["id"]
    ds = _upload(client, pid, "serial.log", SERIAL_LOG, "serial_log").json()
    res = client.post(f"/test-intel/datasets/{ds['id']}/analyze").json()
    log = res["logSummary"]
    assert log["firmwareVersion"] == "1.2.0"
    assert log["deviceId"].startswith("24:6F")
    assert log["wifiConnects"] >= 1 and log["wifiDisconnects"] >= 1
    assert log["brownouts"] >= 1
    assert log["reboots"] >= 3
    assert "0x44" in log["i2cDevicesFound"]
    # power + wifi analyzers
    assert res["powerStability"]["suspiciousRestarts"] >= 1
    assert res["wifiQuality"]["rssiMin"] == -88
    # repeated reboot anomaly
    assert any(a["anomalyType"] == "repeated_reboot" for a in res["anomalies"])


def test_telemetry_csv_analysis_and_anomalies(client):
    _reset()
    pid = make_project(client)["id"]
    ds = _upload(client, pid, "telemetry.csv", TELEMETRY_CSV, "telemetry_csv").json()
    res = client.post(f"/test-intel/datasets/{ds['id']}/analyze").json()
    signal_names = {s["signalName"] for s in res["signals"]}
    assert {"temperature", "humidity", "soil_raw", "light", "rssi"} <= signal_names
    atypes = {a["anomalyType"] for a in res["anomalies"]}
    assert "humidity_out_of_bounds" in atypes
    assert "light_maxed" in atypes
    assert "weak_rssi" in atypes or any("rssi" in a["signalName"] for a in res["anomalies"])
    # charts built
    charts = client.get(f"/test-intel/datasets/{ds['id']}/charts").json()
    assert any(c["signalName"] == "temperature" for c in charts)


def test_dirty_csv_handled_gracefully(client):
    _reset()
    pid = make_project(client)["id"]
    ds = _upload(client, pid, "dirty.csv", "recorded_at,temperature\nbad,notanumber\n,,\n2026,21.0", "telemetry_csv").json()
    res = client.post(f"/test-intel/datasets/{ds['id']}/analyze").json()
    # Should not error; temperature signal present with some missing.
    temp = next((s for s in res["signals"] if s["signalName"] == "temperature"), None)
    assert temp is not None
    assert temp["missingCount"] >= 1


def test_soil_calibration_analysis(client):
    _reset()
    pid = make_project(client)["id"]
    ds = _upload(client, pid, "soil.log", SOIL_LOG, "soil_test_log").json()
    res = client.post(f"/test-intel/datasets/{ds['id']}/analyze").json()
    cal = res["soilCalibration"]
    assert cal["dryMean"] is not None and cal["wetMean"] is not None
    assert cal["separation"] is not None and cal["separation"] > 800
    assert cal["categoryConfidence"] == "high"
    assert cal["calibrationNeeded"] is False


def test_report_generation_and_links(client):
    _reset()
    pid = make_project(client)["id"]
    ds = _upload(client, pid, "serial.log", SERIAL_LOG, "serial_log").json()
    client.post(f"/test-intel/datasets/{ds['id']}/analyze")
    report = client.post(f"/test-intel/datasets/{ds['id']}/report", json={"projectContext": CONTEXT}).json()
    assert report["summary"]
    assert report["detectedIssues"]
    assert report["recommendations"]
    # power reboot -> FMEA power link
    assert any("power" in l["targetName"].lower() or "reboot" in l["targetName"].lower() for l in report["linkedFmeaItems"])
    assert "manufacturing" in report["disclaimer"].lower()


def test_content_type_limit(client):
    _reset()
    pid = make_project(client)["id"]
    files = {"file": ("x.exe", b"MZ", "application/x-msdownload")}
    res = client.post("/test-intel/upload", files=files, data={"project_id": pid})
    assert res.status_code == 415


def test_audit_and_list(client):
    _reset()
    pid = make_project(client)["id"]
    a = _upload(client, pid, "serial.log", SERIAL_LOG, "serial_log").json()
    b = _upload(client, pid, "serial.log", SERIAL_LOG, "serial_log").json()
    assert a["id"] == b["id"]  # dedupe
    client.post(f"/test-intel/datasets/{a['id']}/analyze")
    datasets = client.get(f"/test-intel/datasets?project_id={pid}").json()
    assert len(datasets) == 1
    events = client.get(f"/audit/events?project_id={pid}").json()
    assert any(e["action"] == "test_intel.analyze" for e in events)
