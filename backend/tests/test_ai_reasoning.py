"""AI-Enhanced Engineering Reasoning Layer tests (offline, deterministic)."""

from __future__ import annotations

from tests.conftest import make_project

CONTEXT = {
    "architecture": [{"name": "ESP32"}, {"name": "soil connector"}, {"name": "regulator"}],
    "blocks": [{"name": "ESP32"}, {"name": "soil probe"}],
    "fmeaTopRisks": [
        {"code": "FMEA-SOIL-001", "failureMode": "Soil probe corrosion", "criticality": "high", "hasTest": False},
        {"code": "FMEA-PWR-001", "failureMode": "Regulator overheat", "criticality": "critical", "hasTest": True},
    ],
    "requirements": [{"code": "REQ-SOIL-001", "status": "unsatisfied"}],
    "testPlan": {"weakCases": [{"title": "Soil read sanity"}]},
    "sensorQuality": [{"name": "Soil dry/wet calibration", "hasTest": False}],
    "knownRules": [{"ruleId": "no_3v3"}],
    "expertFeedback": [{"text": "antenna keepout missing"}],
    "componentMapping": {"unmappedCritical": ["esp32", "regulator"]},
    "pcbConstraints": {"criticalCount": 1, "missing": ["rf_antenna", "sensor_placement"]},
    "fmea": {"criticalOpen": 1},
    "ruleResults": [{"ruleId": "mcu_no_gnd", "severity": "critical", "message": "MCU missing ground"}],
}


def test_rule_explain_critical_not_suppressible(client):
    pid = make_project(client)["id"]
    res = client.post(
        "/ai-reasoning/rules/explain",
        json={"projectId": pid, "input": {"ruleResult": {"ruleId": "no_3v3", "severity": "critical", "message": "No 3V3 rail"}}, "projectContext": CONTEXT},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["kind"] == "rule_explanation"
    assert body["suppressionReasonable"] is False
    titles = {s["title"] for s in body["sections"]}
    assert "Suggested fixes" in titles
    # critical -> a change-request proposal
    assert any(p["proposalType"] == "change_request" for p in body["proposals"])


def test_rule_explain_warning_suppressible(client):
    pid = make_project(client)["id"]
    res = client.post(
        "/ai-reasoning/rules/explain",
        json={"projectId": pid, "input": {"ruleResult": {"ruleId": "no_tp_soil", "severity": "warning", "message": "No test point on soil"}}, "projectContext": CONTEXT},
    ).json()
    assert res["suppressionReasonable"] is True


def test_rule_suggest_proposes_design_rules(client):
    pid = make_project(client)["id"]
    res = client.post("/ai-reasoning/rules/suggest", json={"projectId": pid, "projectContext": CONTEXT}).json()
    types = {p["proposalType"] for p in res["proposals"]}
    assert "design_rule" in types
    # antenna gap should be proposed (feedback mentions antenna keepout, esp32 present)
    assert any("antenna" in p["title"].lower() for p in res["proposals"])


def test_fmea_enrich_suggests_modes_and_tests(client):
    pid = make_project(client)["id"]
    res = client.post("/ai-reasoning/fmea/enrich", json={"projectId": pid, "projectContext": CONTEXT}).json()
    types = {p["proposalType"] for p in res["proposals"]}
    assert "fmea_item" in types
    # soil risk without test -> mitigation + test
    assert "test_case" in types
    assert res["assumptions"]  # domain-pattern caveat


def test_test_gap_analyzer(client):
    pid = make_project(client)["id"]
    res = client.post("/ai-reasoning/tests/gaps", json={"projectId": pid, "projectContext": CONTEXT}).json()
    assert res["kind"] == "test_gaps"
    assert all(p["proposalType"] == "test_case" for p in res["proposals"])
    # uncovered FMEA + requirement + sensor procedure
    assert len(res["proposals"]) >= 3


def test_impact_summarize_with_change_draft(client):
    pid = make_project(client)["id"]
    res = client.post(
        "/ai-reasoning/impact/summarize",
        json={"projectId": pid, "input": {"impactResult": {"changeDescription": "Move soil ADC to GPIO34", "affectedModules": [{"name": "firmware"}, {"name": "pcb"}], "requiredUpdates": ["Update pin map"], "risks": ["ADC2 conflict"]}}, "projectContext": CONTEXT},
    ).json()
    assert res["kind"] == "impact_narrative"
    section_titles = {s["title"] for s in res["sections"]}
    assert "Revision change draft" in section_titles
    assert any(p["proposalType"] == "change_request" for p in res["proposals"])


def test_pcb_blockers(client):
    pid = make_project(client)["id"]
    res = client.post("/ai-reasoning/pcb/blockers", json={"projectId": pid, "projectContext": CONTEXT}).json()
    assert res["kind"] == "pcb_blockers"
    assert res["sections"]
    assert any(p["proposalType"] == "change_request" for p in res["proposals"])


def test_disclaimer_and_no_manufacturing_claim(client):
    pid = make_project(client)["id"]
    res = client.post("/ai-reasoning/pcb/blockers", json={"projectId": pid, "projectContext": CONTEXT}).json()
    assert "manufacturing-readiness" in res["disclaimer"] or "manufacturing" in res["disclaimer"].lower()


def test_audit_recorded(client):
    pid = make_project(client)["id"]
    client.post("/ai-reasoning/tests/gaps", json={"projectId": pid, "projectContext": CONTEXT})
    events = client.get(f"/audit/events?project_id={pid}").json()
    assert any(e["action"] == "ai_reasoning.tests.gaps" for e in events)


def test_requires_project(client):
    res = client.post("/ai-reasoning/fmea/enrich", json={"projectId": "nope", "projectContext": {}})
    assert res.status_code == 404
