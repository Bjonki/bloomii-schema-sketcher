"""Azure OpenAI / Foundry client wrapper.

Wraps chat completion + embeddings behind a small interface. When Azure OpenAI
is not configured (local-first), a deterministic rule-based fallback is used so
agents still return useful, grounded, hardware-focused output without any paid
API call. Token limits from settings are enforced to control cost.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any

from ..config import get_settings
from .credentials import get_credential
from .retry import with_retries

try:  # openai is optional in local-first mode
    from openai import BadRequestError as _BadRequestError  # type: ignore
except Exception:  # pragma: no cover - offline without the openai package
    _BadRequestError = Exception


class LiveAiRequiredError(RuntimeError):
    """Raised when requireLiveAi is set but a live model call is unavailable.

    The caller must surface this as an explicit error rather than silently
    returning deterministic fallback text.
    """

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass
class ChatOutcome:
    """A completion plus honest provenance about how it was produced."""

    text: str
    live: bool
    fallback_used: bool
    fallback_reason: str | None
    model: str | None
    deployment: str | None
    api_version: str | None
    request_id: str | None
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    latency_ms: int


class OpenAIClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: Any | None = None

    @property
    def configured(self) -> bool:
        return self.settings.openai_configured

    def _get_client(self) -> Any | None:
        if not self.configured:
            return None
        if self._client is not None:
            return self._client
        cred = get_credential()
        try:
            from openai import AzureOpenAI  # type: ignore

            if cred is not None:
                try:
                    from azure.identity import get_bearer_token_provider  # type: ignore

                    token_provider = get_bearer_token_provider(
                        cred, "https://cognitiveservices.azure.com/.default"
                    )
                    self._client = AzureOpenAI(
                        azure_endpoint=self.settings.azure_openai_endpoint,
                        api_version=self.settings.azure_openai_api_version,
                        azure_ad_token_provider=token_provider,
                    )
                    return self._client
                except Exception:
                    return None
            return None
        except ImportError:
            return None

    def chat(self, system: str, user: str, *, max_tokens: int | None = None) -> str:
        """Return an assistant completion (deterministic fallback offline)."""
        return self.chat_detailed(system, user, max_tokens=max_tokens).text

    def chat_detailed(
        self,
        system: str,
        user: str,
        *,
        max_tokens: int | None = None,
        require_live: bool = False,
    ) -> ChatOutcome:
        """Return a completion plus honest provenance.

        Never silently reports a fallback as live: `live`/`fallback_used` reflect
        what ACTUALLY happened. When `require_live` is set and the live call is
        unavailable or fails, raise `LiveAiRequiredError` instead of degrading.
        """
        client = self._get_client()
        cap = min(max_tokens or self.settings.max_tokens_per_request, self.settings.max_tokens_per_request)
        deployment = self.settings.azure_openai_deployment
        api_version = self.settings.azure_openai_api_version
        started = time.perf_counter()

        def _elapsed() -> int:
            return int((time.perf_counter() - started) * 1000)

        if client is None:
            reason = (
                "Azure OpenAI not configured (AZURE_OPENAI_ENDPOINT/DEPLOYMENT unset "
                "or managed-identity credential unavailable)."
            )
            if require_live:
                raise LiveAiRequiredError(reason)
            return ChatOutcome(
                text=_fallback_chat(system, user), live=False, fallback_used=True,
                fallback_reason=reason, model=None, deployment=deployment,
                api_version=api_version, request_id=None, prompt_tokens=0,
                completion_tokens=0, total_tokens=0, latency_ms=_elapsed(),
            )

        def _call() -> Any:
            base: dict[str, Any] = {
                "model": deployment,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
            }
            try:
                # Modern models (gpt-5 family / reasoning) use
                # max_completion_tokens and only support the default temperature.
                return client.chat.completions.create(**base, max_completion_tokens=cap)
            except (_BadRequestError, TypeError):
                # Legacy models (e.g. gpt-4o) use max_tokens and allow temperature.
                return client.chat.completions.create(**base, max_tokens=cap, temperature=0.2)

        try:
            resp = with_retries(_call)
            usage = getattr(resp, "usage", None)
            text = (resp.choices[0].message.content or "") if getattr(resp, "choices", None) else ""
            return ChatOutcome(
                text=text, live=True, fallback_used=False, fallback_reason=None,
                model=getattr(resp, "model", None) or deployment,
                deployment=deployment, api_version=api_version,
                request_id=getattr(resp, "id", None),
                prompt_tokens=int(getattr(usage, "prompt_tokens", 0) or 0),
                completion_tokens=int(getattr(usage, "completion_tokens", 0) or 0),
                total_tokens=int(getattr(usage, "total_tokens", 0) or 0),
                latency_ms=_elapsed(),
            )
        except Exception as exc:  # live call failed -> honest fallback
            reason = f"Live model call failed: {type(exc).__name__}: {exc}"[:300]
            if require_live:
                raise LiveAiRequiredError(reason) from exc
            return ChatOutcome(
                text=_fallback_chat(system, user), live=False, fallback_used=True,
                fallback_reason=reason, model=deployment, deployment=deployment,
                api_version=api_version, request_id=None, prompt_tokens=0,
                completion_tokens=0, total_tokens=0, latency_ms=_elapsed(),
            )

    def embed(self, texts: list[str]) -> list[list[float]]:
        client = self._get_client()
        if client is None or not self.settings.azure_openai_embedding_deployment:
            return [_hash_embedding(t) for t in texts]

        def _call() -> list[list[float]]:
            resp = client.embeddings.create(
                model=self.settings.azure_openai_embedding_deployment,
                input=texts,
            )
            return [d.embedding for d in resp.data]

        try:
            return with_retries(_call)
        except Exception:
            return [_hash_embedding(t) for t in texts]


def _fallback_chat(system: str, user: str) -> str:
    """Deterministic, honest fallback used when no model is deployed."""
    return (
        "[Local fallback — no Azure OpenAI deployment configured]\n"
        "This is a deterministic response. Deploy a model and set "
        "AZURE_OPENAI_ENDPOINT/DEPLOYMENT to enable live hardware-intelligence.\n\n"
        f"Focus: {user[:400]}"
    )


def _hash_embedding(text: str, dim: int = 16) -> list[float]:
    """Tiny deterministic pseudo-embedding for offline similarity."""
    vec = [0.0] * dim
    for i, ch in enumerate(text):
        vec[i % dim] += (ord(ch) % 17) / 17.0
    norm = sum(v * v for v in vec) ** 0.5 or 1.0
    return [v / norm for v in vec]


_client: OpenAIClient | None = None


def get_openai_client() -> OpenAIClient:
    global _client
    if _client is None:
        _client = OpenAIClient()
    return _client
