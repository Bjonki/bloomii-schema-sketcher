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

    def chat(self, system: str, user: str, max_tokens: int | None = None) -> ChatResult:
        cap = min(max_tokens or self.settings.agent_max_output_tokens, self.settings.max_tokens_per_request)
        text = self.client.chat(system, user, max_tokens=cap)
        return ChatResult(
            text=text,
            used_live_model=self.client.configured,
            model=self.settings.azure_openai_deployment or "fallback",
            prompt_tokens_estimate=estimate_tokens(system) + estimate_tokens(user),
            completion_tokens_estimate=estimate_tokens(text),
        )
