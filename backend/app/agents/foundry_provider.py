"""Azure AI Foundry Agent Service provider adapter.

When a Foundry project endpoint is configured AND the SDK is available, this
adapter runs the agent through Foundry Agent Service. Otherwise it transparently
falls back to the Azure OpenAI provider (custom orchestration). This keeps the
orchestrator identical whether or not Foundry Agent Service is present.
"""

from __future__ import annotations

from ..config import get_settings
from .azure_openai_provider import AzureOpenAIProvider, ChatResult, estimate_tokens


class FoundryProvider:
    name = "azure_foundry"

    def __init__(self) -> None:
        self.settings = get_settings()
        self._fallback = AzureOpenAIProvider()
        self._agents_client = None

    @property
    def configured(self) -> bool:
        return self.settings.foundry_configured

    def _client(self):
        if self._agents_client is not None:
            return self._agents_client
        if not self.configured:
            return None
        try:
            from azure.ai.agents import AgentsClient  # type: ignore

            from ..azure.credentials import get_credential

            cred = get_credential()
            if cred is None:
                return None
            self._agents_client = AgentsClient(
                endpoint=self.settings.azure_foundry_project_endpoint, credential=cred
            )
            return self._agents_client
        except ImportError:
            return None
        except Exception:
            return None

    def chat(
        self, system: str, user: str, max_tokens: int | None = None, require_live: bool = False
    ) -> ChatResult:
        client = self._client()
        if client is None or not self.settings.azure_foundry_agent_id:
            # Fall back to custom orchestration over Azure OpenAI.
            return self._fallback.chat(system, user, max_tokens, require_live=require_live)
        try:
            thread = client.threads.create()
            client.messages.create(thread_id=thread.id, role="user", content=f"{system}\n\n{user}")
            run = client.runs.create_and_process(
                thread_id=thread.id, agent_id=self.settings.azure_foundry_agent_id
            )
            _ = run
            messages = client.messages.list(thread_id=thread.id)
            text = _extract_text(messages)
            return ChatResult(
                text=text or "(no response from Foundry agent)",
                used_live_model=True,
                model=f"foundry:{self.settings.azure_foundry_agent_id}",
                prompt_tokens_estimate=estimate_tokens(system) + estimate_tokens(user),
                completion_tokens_estimate=estimate_tokens(text),
                provider="azure_foundry",
                deployment=self.settings.azure_foundry_agent_id,
                fallback_used=False,
            )
        except Exception:
            return self._fallback.chat(system, user, max_tokens, require_live=require_live)


def _extract_text(messages) -> str:  # noqa: ANN001
    try:
        for m in messages:
            if getattr(m, "role", "") == "assistant":
                content = getattr(m, "content", None)
                if isinstance(content, str):
                    return content
                if isinstance(content, list) and content:
                    part = content[0]
                    return getattr(getattr(part, "text", None), "value", "") or str(part)
    except Exception:
        pass
    return ""


def get_provider():
    """Prefer Foundry when configured; otherwise Azure OpenAI (custom orchestration)."""
    settings = get_settings()
    if settings.foundry_configured:
        return FoundryProvider()
    return AzureOpenAIProvider()
