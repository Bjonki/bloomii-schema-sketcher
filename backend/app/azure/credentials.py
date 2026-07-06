"""Azure credential helpers.

Uses Managed Identity in Azure via `DefaultAzureCredential`. For local dev it
falls back to a client secret ONLY if explicitly provided (never in prod). The
azure-identity SDK is imported lazily so the backend can run fully offline (no
Azure packages required) in local-first mode.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from ..config import get_settings


@lru_cache
def get_credential() -> Any | None:
    """Return a token credential, or None when running fully offline.

    Order of preference:
      1. Managed Identity / workload identity (in Azure) via DefaultAzureCredential.
      2. Client secret (LOCAL dev only) if AZURE_CLIENT_SECRET is set.
      3. None — local-first mode; Azure clients report "unconfigured".
    """
    settings = get_settings()
    try:
        from azure.identity import (  # type: ignore
            ClientSecretCredential,
            DefaultAzureCredential,
        )
    except ImportError:
        return None

    if (
        settings.environment == "local"
        and settings.azure_client_secret
        and settings.azure_tenant_id
        and settings.azure_client_id
    ):
        return ClientSecretCredential(
            tenant_id=settings.azure_tenant_id,
            client_id=settings.azure_client_id,
            client_secret=settings.azure_client_secret,
        )

    try:
        # managed_identity_client_id lets a user-assigned identity be selected.
        if settings.azure_client_id:
            return DefaultAzureCredential(managed_identity_client_id=settings.azure_client_id)
        return DefaultAzureCredential()
    except Exception:
        return None
