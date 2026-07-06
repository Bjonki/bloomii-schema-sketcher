"""Small retry helper for transient Azure failures."""

from __future__ import annotations

import random
import time
from typing import Callable, TypeVar

T = TypeVar("T")

_TRANSIENT_MARKERS = (
    "timeout",
    "temporarily",
    "throttl",
    "429",
    "500",
    "502",
    "503",
    "504",
    "connection",
)


def is_transient(exc: Exception) -> bool:
    text = str(exc).lower()
    return any(marker in text for marker in _TRANSIENT_MARKERS)


def with_retries(fn: Callable[[], T], *, attempts: int = 3, base_delay: float = 0.2) -> T:
    """Run `fn`, retrying transient failures with exponential backoff + jitter."""
    last: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            return fn()
        except Exception as exc:  # noqa: BLE001 - deliberately broad, re-raised below
            last = exc
            if attempt >= attempts or not is_transient(exc):
                raise
            time.sleep(min(2.0, base_delay * 2 ** (attempt - 1)) + random.uniform(0, 0.1))
    assert last is not None
    raise last
