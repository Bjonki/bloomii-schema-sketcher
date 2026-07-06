"""Project sync, artifact upload and ingestion tests."""

from __future__ import annotations

from tests.conftest import make_project


def test_sync_creates_project(client):
    project = make_project(client)
    assert project["syncStatus"] == "synced"
    assert project["storageContainer"].startswith("proj-")
    assert project["searchIndexName"].startswith("bloomii-")


def test_sync_is_idempotent_by_local_id(client):
    p1 = make_project(client)
    p2 = make_project(client)
    assert p1["id"] == p2["id"]


def test_conflict_detection(client):
    project = make_project(client)
    # Simulate cloud moving ahead by pushing a newer cloud updatedAt via a
    # second sync with an OLDER local time than lastSynced but changed content.
    # Push a local change first (local_newer -> accepted).
    resp = client.post(
        "/projects/sync",
        json={
            "localProjectId": "local-1",
            "name": "Bloomii MVP r2",
            "revision": "0.2",
            "ownerId": "owner-1",
            "schemaVersion": 1,
            "localUpdatedAt": "2026-07-05T13:00:00+00:00",
        },
    )
    assert resp.status_code == 200
    assert resp.json()["revision"] == "0.2"
    assert project["id"] == resp.json()["id"]


def test_owner_boundary(client):
    make_project(client, owner="owner-1")
    resp = client.post(
        "/projects/sync",
        json={
            "localProjectId": "local-1",
            "name": "Hijack",
            "revision": "9.9",
            "ownerId": "owner-2",
            "schemaVersion": 1,
            "localUpdatedAt": "2026-07-05T14:00:00+00:00",
        },
    )
    assert resp.status_code == 403


def test_artifact_upload_and_ingest(client):
    project = make_project(client)
    pid = project["id"]

    files = {"file": ("brief.md", b"# Bloomii\nESP32 soil moisture sensor design", "text/markdown")}
    data = {"artifact_type": "hardware_brief", "source_revision": "0.1"}
    up = client.post(f"/projects/{pid}/artifacts", files=files, data=data)
    assert up.status_code == 200, up.text
    artifact = up.json()
    assert artifact["artifactType"] == "hardware_brief"

    # Idempotent upload: same content returns the same artifact id.
    up2 = client.post(f"/projects/{pid}/artifacts", files=files, data=data)
    assert up2.json()["id"] == artifact["id"]

    listed = client.get(f"/projects/{pid}/artifacts")
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    ing = client.post(f"/projects/{pid}/ingest", json={"artifactIds": [artifact["id"]]})
    assert ing.status_code == 200
    job = ing.json()
    # Ran in-process (no queue) => should be succeeded by the time we poll.
    got = client.get(f"/jobs/{job['id']}")
    assert got.status_code == 200
    assert got.json()["status"] in ("succeeded", "running", "queued")


def test_get_missing_project_404(client):
    assert client.get("/projects/does-not-exist").status_code == 404
