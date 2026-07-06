"""Azure AI Hardware Agent Orchestrator route tests (offline, deterministic)."""

from __future__ import annotations

from tests.conftest import make_project


def _reset_agents():
    import app.agents.agent_runs as ar

    ar._store = None


def _context():
    return {
        "currentRevision": {"code": "REV-0.1", "status": "in_review"},
        "pcbConstraints": {"criticalCount": 1, "missing": ["antenna_keepout", "soil_analog_protection"]},
        "fmeaTopRisks": [
            {"code": "FMEA-SOIL-001", "failureMode": "Soil probe corrosion", "criticality": "high", "hasTest": False},
            {"code": "FMEA-PWR-001", "failureMode": "Regulator overheat", "criticality": "critical", "hasTest": True},
        ],
        "expertFeedback": {"unresolvedCritical": 2, "rawFeedbackText": "Antenna too close to ground pour."},
        "componentMapping": {"unmappedCritical": ["esp32", "regulator"]},
        "pilotPack": {"blockingGates": [{"title": "Bring-up not passed"}], "readinessLabel": "Pilot prep, not commercial"},
        "traceabilityGaps": [{"requirementCode": "REQ-SOIL-001", "gapType": "no_test"}],
    }


def _run(client, pid, agent_type, task="review", scope="current_revision"):
    return client.post(
        "/agents/run",
        json={
            "projectId": pid,
            "revisionId": "0.1",
            "agentType": agent_type,
            "input": task,
            "groundingScope": scope,
            "projectContext": _context(),
        },
    )


def test_catalog_lists_agents_and_tools(client):
    cat = client.get("/agents/catalog").json()
    agent_types = {a["type"] for a in cat["agents"]}
    assert "hardware_design_reviewer" in agent_types
    assert len(cat["agents"]) == 10
    tool_names = {t["name"] for t in cat["tools"]}
    assert "searchKnowledgeLake" in tool_names
    assert "proposeAction" in tool_names
    # Forbidden tools are never advertised.
    assert "mutateProject" not in tool_names
    assert "executeCode" not in tool_names


def test_design_reviewer_produces_blockers_and_proposals(client):
    _reset_agents()
    pid = make_project(client)["id"]
    res = _run(client, pid, "hardware_design_reviewer")
    assert res.status_code == 200
    run = res.json()
    assert run["status"] in ("needs_review", "succeeded")
    assert any("critical PCB" in b.lower() or "expert-feedback" in b.lower() for b in run["output"]["blockers"])
    # Proposals present and marked proposed, requiring approval.
    assert run["proposedActions"]
    assert all(a["requiresUserApproval"] for a in run["proposedActions"])
    assert all(a["status"] == "proposed" for a in run["proposedActions"])


def test_test_plan_analyst_proposes_tests_for_uncovered_fmea(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "test_plan_analyst").json()
    types = {a["actionType"] for a in run["proposedActions"]}
    assert "create_test_case" in types


def test_pcb_reviewer_proposes_constraints(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "pcb_constraint_reviewer").json()
    types = {a["actionType"] for a in run["proposedActions"]}
    assert "create_pcb_constraint" in types


def test_compliance_agent_is_conservative(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "compliance_precheck_assistant").json()
    joined = " ".join(run["output"]["warnings"] + run["output"]["assumptions"]).lower()
    assert "awareness" in joined or "not legal advice" in joined


def test_run_never_mutates_and_records_audit(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "hardware_design_reviewer").json()
    events = client.get(f"/audit/events?project_id={pid}").json()
    assert any(e["action"] == "agent.run" for e in events)
    # cost estimate present
    assert "costEstimate" in run
    assert run["costEstimate"]["usedLiveModel"] is False


def test_approve_and_reject_actions_audited(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "test_plan_analyst").json()
    action = run["proposedActions"][0]
    ap = client.post(f"/agents/runs/{run['id']}/actions/{action['id']}/approve", json={"note": "ok"})
    assert ap.status_code == 200
    updated = next(a for a in ap.json()["proposedActions"] if a["id"] == action["id"])
    assert updated["status"] == "approved"

    action2 = run["proposedActions"][-1]
    rj = client.post(f"/agents/runs/{run['id']}/actions/{action2['id']}/reject", json={"note": "no"})
    assert next(a for a in rj.json()["proposedActions"] if a["id"] == action2["id"])["status"] == "rejected"

    events = client.get(f"/audit/events?project_id={pid}").json()
    actions = {e["action"] for e in events}
    assert "agent.action.approve" in actions
    assert "agent.action.reject" in actions


def test_list_and_get_and_export_run(client):
    _reset_agents()
    pid = make_project(client)["id"]
    run = _run(client, pid, "fmea_risk_analyst").json()
    runs = client.get(f"/agents/runs?project_id={pid}").json()
    assert any(r["id"] == run["id"] for r in runs)
    got = client.get(f"/agents/runs/{run['id']}").json()
    assert got["id"] == run["id"]
    exp = client.post(f"/agents/runs/{run['id']}/export").json()
    assert exp["filename"].endswith(".md")
    assert "Proposed actions" in exp["content"]


def test_run_requires_existing_project(client):
    _reset_agents()
    res = client.post("/agents/run", json={"projectId": "nope", "agentType": "hardware_design_reviewer"})
    assert res.status_code == 404
