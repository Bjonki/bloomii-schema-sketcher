"""Health + status route tests."""

from __future__ import annotations


def test_health_ok(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert "version" in body


def test_cloud_status_local_first(client):
    resp = client.get("/cloud/status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["environment"] == "local"
    keys = {c["key"] for c in body["components"]}
    assert {"storage", "database", "search", "openai", "mcp"} <= keys
    # Nothing configured => storage/search/openai are unconfigured (local fallback).
    states = {c["key"]: c["state"] for c in body["components"]}
    assert states["storage"] == "unconfigured"
    assert states["openai"] == "unconfigured"
    assert states["mcp"] == "ok"
