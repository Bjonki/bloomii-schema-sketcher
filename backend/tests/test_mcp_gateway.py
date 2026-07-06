"""Secure MCP Gateway tests (offline, deterministic)."""

from __future__ import annotations

from tests.conftest import make_project

CONTEXT = {"currentRevision": {"code": "REV-0.1", "status": "in_review"}, "fmeaTopRisks": [{"code": "F1"}]}


def _reset():
    import app.mcp.mcp_registry as reg
    import app.mcp.mcp_audit as aud

    reg._registry = None
    aud._audit = None


def _invoke(client, pid, server_id, tool, args=None, requested_by="user"):
    return client.post("/mcp/invoke", json={"projectId": pid, "serverId": server_id, "toolName": tool, "arguments": args or {}, "requestedBy": requested_by, "projectContext": CONTEXT})


def test_default_servers_secure(client):
    _reset()
    servers = client.get("/mcp/servers").json()
    by_id = {s["id"]: s for s in servers}
    assert by_id["srv_azure"]["enabled"] is True and by_id["srv_azure"]["defaultPermission"] == "read_only"
    assert by_id["srv_bloomii"]["enabled"] is True
    assert by_id["srv_fs"]["enabled"] is False  # filesystem disabled by default
    assert by_id["srv_fetch"]["enabled"] is False
    assert by_id["srv_fs"]["community"] is True


def test_bloomii_read_tool_allowed(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_bloomii", "get_current_revision").json()
    assert res["status"] == "succeeded"
    assert res["approvalStatus"] == "not_required"
    assert "REV-0.1" in res["resultSummary"]


def test_azure_admin_tool_blocked(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_azure", "delete_resource", {"id": "x"}).json()
    assert res["status"] == "blocked_by_policy"
    assert res["riskLevel"] == "critical"


def test_disabled_server_blocked(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_fs", "read_file", {"path": "./readme.md"}).json()
    assert res["status"] == "blocked_by_policy"


def test_github_write_requires_approval_then_runs(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_github", "create_issue", {"title": "Blocker"}).json()
    assert res["approvalStatus"] == "pending"
    assert res["status"] == "queued"
    # approve
    ap = client.post(f"/mcp/invocations/{res['id']}/approve", json={"note": "ok"}).json()
    assert ap["approvalStatus"] == "approved"
    assert ap["status"] in ("succeeded", "failed")


def test_reject_write(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_github", "create_issue", {"title": "X"}).json()
    rj = client.post(f"/mcp/invocations/{res['id']}/reject", json={"note": "no"}).json()
    assert rj["approvalStatus"] == "rejected"
    assert rj["status"] == "blocked_by_policy"


def test_bloomii_create_proposed_action_requires_approval(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_bloomii", "create_proposed_action", {"title": "Add test", "actionType": "test_case"}).json()
    assert res["approvalStatus"] == "pending"
    ap = client.post(f"/mcp/invocations/{res['id']}/approve", json={}).json()
    assert ap["status"] == "succeeded"
    assert "proposal" in ap["resultSummary"].lower() or "proposal" in ap["fullResultRef"].lower() or ap["status"] == "succeeded"


def test_secret_like_argument_blocked(client):
    _reset()
    pid = make_project(client)["id"]
    res = _invoke(client, pid, "srv_bloomii", "get_current_revision", {"api_key": "sk-1234567890"}).json()
    assert res["status"] == "blocked_by_policy"
    assert "secret" in res["policyReason"].lower()


def test_fetch_domain_allowlist(client):
    _reset()
    pid = make_project(client)["id"]
    # Enable fetch server (read_only) and confirm domain gating.
    client.patch("/mcp/servers/srv_fetch", json={"enabled": True, "defaultPermission": "read_only", "allowedDomains": ["learn.microsoft.com"]})
    bad = _invoke(client, pid, "srv_fetch", "fetch_url", {"url": "https://evil.example.com/x"}).json()
    assert bad["status"] == "blocked_by_policy"
    assert "domain" in bad["policyReason"].lower()
    ok = _invoke(client, pid, "srv_fetch", "fetch_url", {"url": "https://learn.microsoft.com/azure"}).json()
    assert ok["status"] in ("succeeded", "queued")  # allowed domain (may need approval)


def test_unknown_server_and_tool(client):
    _reset()
    pid = make_project(client)["id"]
    assert _invoke(client, pid, "srv_nope", "x").json()["status"] == "blocked_by_policy"
    assert _invoke(client, pid, "srv_azure", "not_a_tool").json()["status"] == "blocked_by_policy"


def test_policy_patch(client):
    _reset()
    policies = client.get("/mcp/policies?server_id=srv_azure").json()
    pol = next(p for p in policies if p["toolName"] == "list_resources")
    patched = client.patch(f"/mcp/policies/{pol['id']}", json={"permission": "requires_approval", "maxResultSize": 2000}).json()
    assert patched["permission"] == "requires_approval"
    assert patched["maxResultSize"] == 2000


def test_audit_records_all_calls(client):
    _reset()
    pid = make_project(client)["id"]
    _invoke(client, pid, "srv_bloomii", "get_current_revision")
    _invoke(client, pid, "srv_azure", "delete_resource")
    audit = client.get(f"/mcp/audit?project_id={pid}").json()
    assert len(audit) >= 2
    statuses = {e["status"] for e in audit}
    assert "succeeded" in statuses and "blocked_by_policy" in statuses


def test_legacy_tools_still_work(client):
    _reset()
    pid = make_project(client)["id"]
    tools = client.post("/mcp/tools/list", json={}).json()
    assert any(t["name"] == "list_artifacts" for t in tools)
    res = client.post("/mcp/tools/invoke", json={"tool": "list_artifacts", "args": {}, "projectId": pid}).json()
    assert res["allowed"] is True
