"""PostgreSQL connectivity helper.

Provides a lazily-created connection pool when DATABASE_URL is configured. The
actual repositories live in `services/` and fall back to an in-memory store
when the database is not configured (local-first). The connection string should
come from Key Vault via Managed Identity, not from source.
"""

from __future__ import annotations

from typing import Any

from ..config import get_settings


class Database:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._pool: Any | None = None

    @property
    def configured(self) -> bool:
        return self.settings.database_configured

    def pool(self) -> Any | None:
        if not self.configured:
            return None
        if self._pool is not None:
            return self._pool
        try:
            import psycopg_pool  # type: ignore

            self._pool = psycopg_pool.ConnectionPool(
                conninfo=self.settings.database_url, min_size=1, max_size=5, open=True
            )
            return self._pool
        except ImportError:
            return None
        except Exception:
            return None

    def healthy(self) -> bool:
        pool = self.pool()
        if pool is None:
            return False
        try:
            with pool.connection() as conn:
                conn.execute("SELECT 1")
            return True
        except Exception:
            return False


_db: Database | None = None


def get_database() -> Database:
    global _db
    if _db is None:
        _db = Database()
    return _db
