"""In-memory store for agent runs + daily-run-limit accounting."""

from __future__ import annotations

import threading
from datetime import datetime, timezone

from .agent_types import AgentRun


class AgentRunStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._runs: dict[str, AgentRun] = {}
        self._daily: dict[str, int] = {}  # "YYYY-MM-DD:project" -> count

    def add(self, run: AgentRun) -> AgentRun:
        with self._lock:
            self._runs[run.id] = run
            return run

    def get(self, run_id: str) -> AgentRun | None:
        with self._lock:
            return self._runs.get(run_id)

    def update(self, run: AgentRun) -> AgentRun:
        with self._lock:
            self._runs[run.id] = run
            return run

    def list_for_project(self, project_id: str, limit: int = 100) -> list[AgentRun]:
        with self._lock:
            runs = [r for r in self._runs.values() if r.projectId == project_id]
        runs.sort(key=lambda r: r.createdAt, reverse=True)
        return runs[:limit]

    def daily_count(self, project_id: str) -> int:
        key = f"{datetime.now(timezone.utc):%Y-%m-%d}:{project_id}"
        with self._lock:
            return self._daily.get(key, 0)

    def increment_daily(self, project_id: str) -> int:
        key = f"{datetime.now(timezone.utc):%Y-%m-%d}:{project_id}"
        with self._lock:
            self._daily[key] = self._daily.get(key, 0) + 1
            return self._daily[key]


_store: AgentRunStore | None = None


def get_agent_run_store() -> AgentRunStore:
    global _store
    if _store is None:
        _store = AgentRunStore()
    return _store
