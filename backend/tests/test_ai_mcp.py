"""AI + MCP route tests (deterministic offline fallbacks)."""

from __future__ import annotations

from tests.conftest import make_project


def _seed_indexed_artifact(client, pid):
    files = {"file": ("brief.md", b"soil moisture ADC noise regulator 3v3 esp32 antenna keepout", "text/markdown")}
    data = {"artifact_type": "hardware_brief", "source_revision": "0.1"}
    aid = client.post(f"/projects/{pid}/artifacts", files=files, data=data).json()["id"]
    client.post(f"/projects/{pid}/ingest", json={"artifactIds": [aid]})
    return aid


def test_rag_query_returns_result(client):
    project = make_project(client)
    pid = project["id"]
    _seed_indexed_artifact(client, pid)
    resp = client.post(
        "/ai/rag/query",
        json={"projectId": pid, "query": "soil ADC noise", "agentType": "rag_answer"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "answer" in body
    assert body["usedFallback"] is True  # no Azure OpenAI configured


def test_design_review_agent(client):
    project = make_project(client)
    pid = project["id"]
    _seed_indexed_artifact(client, pid)
    resp = client.post(
        "/ai/design-review",
        json={"projectId": pid, "query": "review the power tree", "agentType": "design_review"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["agentType"] == "design_review"
    assert "summary" in body


def test_ai_requires_existing_project(client):
    resp = client.post("/ai/component-research", json={"projectId": "nope", "query": "x"})
    assert resp.status_code == 404


def test_audit_records_ai_actions(client):
    project = make_project(client)
    pid = project["id"]
    client.post("/ai/rag/query", json={"projectId": pid, "query": "test", "agentType": "rag_answer"})
    events = client.get(f"/audit/events?project_id={pid}").json()
    actions = {e["action"] for e in events}
    assert "ai.rag.query" in actions


def test_mcp_list_and_read_tool(client):
    project = make_project(client)
    pid = project["id"]
    tools = client.post("/mcp/tools/list", json={}).json()
    names = {t["name"] for t in tools}
    assert "list_artifacts" in names

    resp = client.post(
        "/mcp/tools/invoke",
        json={"tool": "list_artifacts", "args": {}, "projectId": pid},
    )
    assert resp.status_code == 200
    assert resp.json()["allowed"] is True


def test_mcp_write_tool_blocked_by_policy(client):
    project = make_project(client)
    pid = project["id"]
    resp = client.post(
        "/mcp/tools/invoke",
        json={"tool": "trigger_reindex", "args": {}, "projectId": pid},
    )
    assert resp.status_code == 200
    body = resp.json()
    # Write tool requires approval AND write-allow flag => denied by default.
    assert body["allowed"] is False
    assert "block" in body["policyReason"].lower() or "approval" in body["policyReason"].lower()


def test_mcp_unknown_tool_denied(client):
    project = make_project(client)
    pid = project["id"]
    resp = client.post(
        "/mcp/tools/invoke",
        json={"tool": "rm_rf", "args": {}, "projectId": pid},
    )
    assert resp.json()["allowed"] is False
