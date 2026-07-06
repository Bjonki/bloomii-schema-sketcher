"""Key Vault secret resolver.

Secrets are resolved at runtime via Managed Identity — never stored in source or
returned to the frontend. Falls back to environment variables for local dev.
"""

from __future__ import annotations

import os
from typing import Any

from ..config import get_settings
from .credentials import get_credential


class KeyVault:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: Any | None = None
        self._cache: dict[str, str] = {}

    @property
    def configured(self) -> bool:
        return self.settings.key_vault_configured

    def _get_client(self) -> Any | None:
        if not self.configured:
            return None
        if self._client is not None:
            return self._client
        cred = get_credential()
        if cred is None:
            return None
        try:
            from azure.keyvault.secrets import SecretClient  # type: ignore

            self._client = SecretClient(
                vault_url=self.settings.azure_key_vault_url, credential=cred
            )
            return self._client
        except ImportError:
            return None

    def get_secret(self, name: str, *, env_fallback: str | None = None) -> str | None:
        if name in self._cache:
            return self._cache[name]
        client = self._get_client()
        if client is not None:
            try:
                value = client.get_secret(name).value
                if value is not None:
                    self._cache[name] = value
                    return value
            except Exception:
                pass
        # Local-dev fallback to an env var (never a hardcoded literal).
        if env_fallback:
            return os.environ.get(env_fallback)
        return None


_kv: KeyVault | None = None


def get_key_vault() -> KeyVault:
    global _kv
    if _kv is None:
        _kv = KeyVault()
    return _kv
