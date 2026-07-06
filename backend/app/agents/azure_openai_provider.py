"""Azure OpenAI provider for the agent orchestrator.

Wraps the shared Azure OpenAI client (chat completions). Offline it returns a
deterministic fallback, so agents remain useful and testable without a live
model. Provides a cheap token estimate for cost display.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..azure import get_openai_client
from ..config import get_settings


@dataclass
class ChatResult:
    text: str
    used_live_model: bool
    model: str
    prompt_tokens_estimate: int
    completion_tokens_estimate: int
    # --- honest provenance -------------------------------------------------
    provider: str = "azure_openai"
    deployment: str | None = None
    api_version: str | None = None
    fallback_used: bool = False
    fallback_reason: str | None = None
    request_id: str | None = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0
    latency_ms: int = 0


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


class AzureOpenAIProvider:
    name = "azure_openai"

    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = get_openai_client()

    @property
    def configured(self) -> bool:
        return self.client.configured

    def chat(
        self, system: str, user: str, max_tokens: int | None = None, require_live: bool = False
    ) -> ChatResult:
        cap = min(max_tokens or self.settings.agent_max_output_tokens, self.settings.max_tokens_per_request)
        outcome = self.client.chat_detailed(system, user, max_tokens=cap, require_live=require_live)
        return ChatResult(
            text=outcome.text,
            used_live_model=outcome.live,
            model=outcome.model or self.settings.azure_openai_deployment or "fallback",
            prompt_tokens_estimate=outcome.prompt_tokens or (estimate_tokens(system) + estimate_tokens(user)),
            completion_tokens_estimate=outcome.completion_tokens or estimate_tokens(outcome.text),
            provider="azure_openai" if outcome.live else "fallback",
            deployment=outcome.deployment,
            api_version=outcome.api_version,
            fallback_used=outcome.fallback_used,
            fallback_reason=outcome.fallback_reason,
            request_id=outcome.request_id,
            prompt_tokens=outcome.prompt_tokens,
            completion_tokens=outcome.completion_tokens,
            total_tokens=outcome.total_tokens,
            latency_ms=outcome.latency_ms,
        )
