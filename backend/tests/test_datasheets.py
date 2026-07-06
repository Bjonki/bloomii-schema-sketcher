"""Datasheet + Component Intelligence Pipeline tests (offline, deterministic)."""

from __future__ import annotations

from tests.conftest import make_project

ESP32_DS = (
    b"ESP32-WROOM-32 Module Datasheet\n"
    b"Espressif Systems\n"
    b"Supply voltage: 3.0 V to 3.6 V. Operating voltage VDD.\n"
    b"Peak current: 500 mA during Wi-Fi transmit.\n"
    b"Deep sleep current: 10 uA.\n"
    b"Wi-Fi 802.11 b/g/n and Bluetooth BLE supported.\n"
    b"On-board PCB antenna. Keep-out area of 15 mm required around the antenna, no copper.\n"
    b"Operating temperature: -40 C to +85 C.\n"
    b"Package: SMD castellated module.\n"
    b"Programming via UART TXD/RXD pins. Strapping pins GPIO0, GPIO2.\n"
    b"ADC2 cannot be used when Wi-Fi is enabled.\n"
)

REG_DS = (
    b"AMS1117-3.3 LDO Regulator\n"
    b"Input voltage: 4.5 V to 12 V. Output voltage 3.3 V.\n"
    b"Output current: 1000 mA maximum.\n"
    b"Dropout voltage 1.1 V.\n"
    b"Operating temperature: -40 C to +125 C.\n"
)


def _reset():
    import app.datasheets.datasheet_parser as dp

    dp._store = None


def _upload(client, pid, name, content, role="unknown"):
    files = {"file": (name, content, "text/plain")}
    data = {"project_id": pid, "component_role": role, "auto_process": "true"}
    return client.post("/datasheets/upload", files=files, data=data)


def test_upload_parse_extract_esp32(client):
    _reset()
    pid = make_project(client)["id"]
    up = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module")
    assert up.status_code == 200, up.text
    doc = up.json()
    assert doc["componentRole"] == "esp32_module"

    spec = client.post(f"/datasheets/{doc['id']}/extract").json()
    names = {f["name"] for f in spec["extractedFields"]}
    assert "Supply voltage" in names
    assert "Peak current" in names
    assert any("keepout" in n.lower() or "keep-out" in n.lower() for n in names)
    # Every field cites a source page and is unverified.
    for f in spec["extractedFields"]:
        assert f["verificationStatus"] == "extracted_unverified"
        assert f["sourcePage"] is not None
    # Value extraction worked for supply voltage.
    supply = next(f for f in spec["extractedFields"] if f["name"] == "Supply voltage")
    assert "3.0 V to 3.6 V" in supply["value"]


def test_content_type_limit(client):
    _reset()
    pid = make_project(client)["id"]
    files = {"file": ("x.exe", b"MZ", "application/x-msdownload")}
    res = client.post("/datasheets/upload", files=files, data={"project_id": pid})
    assert res.status_code == 415


def test_role_guessing(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _upload(client, pid, "ams1117.txt", REG_DS, "unknown").json()
    client.post(f"/datasheets/{doc['id']}/parse")
    refreshed = next(d for d in client.get(f"/datasheets?project_id={pid}").json() if d["id"] == doc["id"])
    assert refreshed["componentRole"] == "regulator"


def test_validation_warnings(client):
    _reset()
    pid = make_project(client)["id"]
    # Minimal doc: missing current, antenna keepout for an ESP32.
    doc = _upload(client, pid, "weak.txt", b"ESP32 module. Some text.", "esp32_module").json()
    spec = client.post(f"/datasheets/{doc['id']}/extract").json()
    joined = " ".join(spec["warnings"]).lower()
    assert "current" in joined or "keep-out" in joined or "confidence" in joined


def test_verify_and_apply_only_verified(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module").json()
    spec = client.post(f"/datasheets/{doc['id']}/extract").json()
    supply = next(f for f in spec["extractedFields"] if f["name"] == "Supply voltage")

    # Apply before verifying -> nothing applied, field skipped.
    pre = client.post(
        f"/datasheets/{doc['id']}/apply",
        json={"specId": spec["id"], "targetModule": "electrical_budget", "fieldIds": [supply["id"]], "candidateComponentId": "esp32"},
    ).json()
    assert pre["proposals"] == []
    assert supply["id"] in pre["skippedUnverified"]

    # Verify the field.
    client.post(
        f"/datasheets/{doc['id']}/verify",
        json={"specId": spec["id"], "verifications": [{"fieldId": supply["id"], "verificationStatus": "user_verified"}]},
    )
    post = client.post(
        f"/datasheets/{doc['id']}/apply",
        json={"specId": spec["id"], "targetModule": "electrical_budget", "fieldIds": [supply["id"]], "candidateComponentId": "esp32"},
    ).json()
    assert len(post["proposals"]) == 1
    prop = post["proposals"][0]
    assert prop["targetModule"] == "electrical_budget"
    assert prop["sourceCitations"]
    assert prop["requiresUserApproval"] is True


def test_apply_pcb_constraint(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module").json()
    spec = client.post(f"/datasheets/{doc['id']}/extract").json()
    keepout = next(f for f in spec["extractedFields"] if "keep" in f["name"].lower())
    client.post(
        f"/datasheets/{doc['id']}/verify",
        json={"specId": spec["id"], "verifications": [{"fieldId": keepout["id"], "verificationStatus": "expert_verified"}]},
    )
    res = client.post(
        f"/datasheets/{doc['id']}/apply",
        json={"specId": spec["id"], "targetModule": "pcb_constraints", "fieldIds": [keepout["id"]], "candidateComponentId": "esp32"},
    ).json()
    assert res["proposals"][0]["targetModule"] == "pcb_constraints"


def test_audit_records(client):
    _reset()
    pid = make_project(client)["id"]
    doc = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module").json()
    client.post(f"/datasheets/{doc['id']}/extract")
    events = client.get(f"/audit/events?project_id={pid}").json()
    actions = {e["action"] for e in events}
    assert "datasheet.upload" in actions
    assert "datasheet.extract" in actions


def test_dedupe_and_list(client):
    _reset()
    pid = make_project(client)["id"]
    a = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module").json()
    b = _upload(client, pid, "esp32.txt", ESP32_DS, "esp32_module").json()
    assert a["id"] == b["id"]
    docs = client.get(f"/datasheets?project_id={pid}").json()
    assert len(docs) == 1
