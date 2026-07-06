"""Knowledge Lake + RAG route tests (offline, deterministic fallbacks)."""

from __future__ import annotations

from tests.conftest import make_project


def _reset_knowledge():
    import app.knowledge.ingestion_pipeline as ip
    import app.knowledge.search_index as si

    ip._store = None
    si._index = None


def _upload(client, pid, name, content, ctype, atype="hardware_brief", tags=""):
    files = {"file": (name, content, ctype)}
    data = {"project_id": pid, "artifact_type": atype, "tags": tags, "auto_ingest": "true"}
    return client.post("/knowledge/artifacts/upload", files=files, data=data)


def test_upload_ingest_and_chunks(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    md = b"# Power Tree\n\nThe 3V3 regulator feeds the ESP32.\n\n## Antenna\n\nKeep a 15mm keepout around the antenna."
    up = _upload(client, pid, "brief.md", md, "text/markdown")
    assert up.status_code == 200, up.text
    art = up.json()
    assert art["artifactType"] == "hardware_brief"

    ing = client.post(f"/knowledge/artifacts/{art['id']}/ingest")
    assert ing.status_code == 200
    assert ing.json()["chunkCount"] >= 1

    chunks = client.get(f"/knowledge/artifacts/{art['id']}/chunks").json()
    assert len(chunks) >= 1
    assert any("antenna" in c["text"].lower() for c in chunks)
    assert chunks[0]["sourceCitation"]["artifactId"] == art["id"]


def test_dedupe_by_hash(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    md = b"# Same\n\ncontent"
    a = _upload(client, pid, "a.md", md, "text/markdown").json()
    b = _upload(client, pid, "a.md", md, "text/markdown").json()
    assert a["id"] == b["id"]


def test_search_and_rag(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    _upload(client, pid, "brief.md", b"# Antenna keepout\n\nMaintain antenna keepout of 15mm on the PCB edge.", "text/markdown", atype="pcb_constraints")
    client.post("/knowledge/reindex", params={"project_id": pid})

    sr = client.post("/knowledge/search", json={"projectId": pid, "query": "antenna keepout", "topK": 5, "mode": "hybrid"})
    assert sr.status_code == 200
    assert len(sr.json()["results"]) >= 1

    rag = client.post(
        "/knowledge/rag/query",
        json={"projectId": pid, "query": "What does the source say about antenna keepout?", "scope": "all_revisions"},
    )
    assert rag.status_code == 200
    body = rag.json()
    assert len(body["citations"]) >= 1
    assert body["retrievedChunks"]
    assert "limitations" in body


def test_rag_no_sources(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    rag = client.post("/knowledge/rag/query", json={"projectId": pid, "query": "anything", "scope": "current_revision"})
    assert rag.status_code == 200
    body = rag.json()
    assert body["citations"] == []
    assert body["confidence"] == "low"
    assert body["suggestedNextActions"]


def test_rag_refuses_business_questions(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    rag = client.post("/knowledge/rag/query", json={"projectId": pid, "query": "What pricing should we set for the market?"})
    body = rag.json()
    assert "hardware" in body["answer"].lower()
    assert body["citations"] == []


def test_scope_filters_datasheets_only(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    _upload(client, pid, "internal.md", b"# Internal\n\nsoil probe connector durability notes", "text/markdown", atype="expert_feedback")
    _upload(client, pid, "sensor.md", b"# Sensor\n\nsoil probe connector rated 5000 mating cycles", "text/markdown", atype="datasheet")
    client.post("/knowledge/reindex", params={"project_id": pid})

    rag = client.post(
        "/knowledge/rag/query",
        json={"projectId": pid, "query": "soil probe connector durability", "scope": "datasheets_only"},
    )
    body = rag.json()
    # Only datasheet-type sources should be cited.
    for c in body["citations"]:
        assert c["artifactType"] in ("datasheet", "app_note", "esp32_module_doc", "sensor_doc", "connector_datasheet", "regulator_datasheet")


def test_project_scope_isolation(client):
    _reset_knowledge()
    p1 = make_project(client, owner="owner-1")["id"]
    # Second project via different local id.
    resp = client.post(
        "/projects/sync",
        json={"localProjectId": "local-2", "name": "P2", "revision": "0.1", "ownerId": "owner-1", "schemaVersion": 1, "localUpdatedAt": "2026-07-05T12:00:00+00:00"},
    )
    p2 = resp.json()["id"]
    _upload(client, p1, "secret.md", b"# Secret\n\nproject one only antenna keepout", "text/markdown")
    client.post("/knowledge/reindex", params={"project_id": p1})

    sr = client.post("/knowledge/search", json={"projectId": p2, "query": "antenna keepout", "topK": 5, "mode": "hybrid"})
    assert sr.json()["results"] == []  # no cross-project leakage


def test_content_type_and_size_limits(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    bad = _upload(client, pid, "x.exe", b"MZ", "application/x-msdownload")
    assert bad.status_code == 415


def test_index_status(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    _upload(client, pid, "a.md", b"# A\n\nhello world regulator", "text/markdown")
    client.post("/knowledge/reindex", params={"project_id": pid})
    st = client.get("/knowledge/index/status", params={"project_id": pid}).json()
    assert st["artifactCount"] == 1
    assert st["chunkCount"] >= 1
    assert st["indexName"].startswith("bloomii-kb-")


def test_delete_artifact(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    art = _upload(client, pid, "a.md", b"# A\n\ncontent", "text/markdown").json()
    d = client.delete(f"/knowledge/artifacts/{art['id']}")
    assert d.status_code == 200
    assert d.json()["deleted"] is True
    assert client.get(f"/knowledge/artifacts/{art['id']}").status_code == 404


def test_audit_records_rag(client):
    _reset_knowledge()
    pid = make_project(client)["id"]
    client.post("/knowledge/rag/query", json={"projectId": pid, "query": "regulator thermal"})
    events = client.get(f"/audit/events?project_id={pid}").json()
    assert any(e["action"] == "knowledge.rag.query" for e in events)
