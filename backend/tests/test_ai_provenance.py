"""AI provenance tests (offline / deterministic).

With no Azure OpenAI configured, every AI answer must honestly report a
non-live provider, and `requireLiveAi` must produce an explicit error rather
than a silent deterministic fallback.
"""

from __future__ import annotations

from tests.conftest import make_project


def _reset_agents():
    import app.agents.agent_runs as ar

    ar._store = None


def test_rag_query_includes_provenance(client):
    project = make_project(client)
    resp = client.post(
        "/ai/rag/query",
        json={"projectId": project["id"], "query": "test", "requireLiveAi": False},
    )
    assert resp.status_code == 200, resp.text
    prov = resp.json()["aiProvenance"]
    assert prov is not None
    # Offline: no live model call, provider is not a live one.
    assert prov["liveModelCall"] is False
    assert prov["provider"] in ("unknown", "fallback")
    assert prov["ragUsed"] is True


def test_agent_run_includes_provenance_and_audit(client):
    _reset_agents()
    project = make_project(client)
    resp = client.post(
        "/agents/run",
        json={
            "projectId": project["id"],
            "revisionId": "0.1",
            "agentType": "hardware_design_reviewer",
            "input": "review",
            "groundingScope": "current_revision",
            "projectContext": {},
        },
    )
    assert resp.status_code == 200, resp.text
    prov = resp.json()["aiProvenance"]
    assert prov is not None
    assert prov["liveModelCall"] is False
    assert prov["fallbackUsed"] is True
    assert prov["fallbackReason"]
    assert prov["auditEventId"]  # provenance is linked to an audit event


def test_require_live_ai_errors_when_offline(client):
    _reset_agents()
    project = make_project(client)
    resp = client.post(
        "/agents/run",
        json={
            "projectId": project["id"],
            "revisionId": "0.1",
            "agentType": "hardware_design_reviewer",
            "input": "review",
            "groundingScope": "current_revision",
            "projectContext": {},
            "requireLiveAi": True,
        },
    )
    # No live model available offline -> explicit error, never a silent fallback.
    assert resp.status_code == 502, resp.text
    assert "Live AI required" in resp.json()["detail"]


def test_verify_endpoint_reports_non_live_offline(client):
    resp = client.get("/ai/verify")
    assert resp.status_code == 200, resp.text
    prov = resp.json()
    assert prov["liveModelCall"] is False
    assert prov["provider"] in ("unknown", "fallback")

    # requireLive=true must fail loudly when the model is unavailable.
    resp2 = client.get("/ai/verify?requireLive=true")
    assert resp2.status_code == 502, resp2.text
