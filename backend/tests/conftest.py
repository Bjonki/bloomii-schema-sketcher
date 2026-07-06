"""Shared test fixtures.

All tests run in local-first mode (no Azure configured), exercising the
deterministic fallbacks. A fresh app + client is created per test and the
in-memory singletons are reset so tests are isolated.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(monkeypatch) -> TestClient:  # noqa: ANN001
    # Ensure no Azure config leaks in from the environment.
    for var in (
        "AZURE_STORAGE_ACCOUNT",
        "AZURE_AI_SEARCH_ENDPOINT",
        "AZURE_OPENAI_ENDPOINT",
        "DATABASE_URL",
        "AZURE_KEY_VAULT_URL",
        "AZURE_SERVICE_BUS_NAMESPACE",
    ):
        monkeypatch.delenv(var, raising=False)

    # Reset cached singletons so each test starts clean.
    from app.config import get_settings

    get_settings.cache_clear()

    import app.services.repository as repo_mod
    import app.services.audit_service as audit_mod
    import app.services.project_service as proj_mod
    import app.services.artifact_service as art_mod
    import app.services.job_service as job_mod

    repo_mod._repo = None
    audit_mod._audit = None
    proj_mod._service = None
    art_mod._service = None
    job_mod._service = None

    from app.main import create_app

    return TestClient(create_app())


def make_project(client: TestClient, owner: str = "owner-1") -> dict:
    resp = client.post(
        "/projects/sync",
        json={
            "localProjectId": "local-1",
            "name": "Bloomii MVP",
            "revision": "0.1",
            "ownerId": owner,
            "schemaVersion": 1,
            "localUpdatedAt": "2026-07-05T12:00:00+00:00",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()
