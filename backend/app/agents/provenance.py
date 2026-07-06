"""Build a user-visible AiProvenance record from a provider ChatResult.

Keeps provenance construction in one place so every AI answer reports the same
honest fields (live vs fallback, tokens, latency, grounding).
"""

from __future__ import annotations

from ..models import AiProvenance
from .azure_openai_provider import ChatResult


def provenance_from_chat(
    chat: ChatResult,
    *,
    rag_used: bool = False,
    search_used: bool = False,
    grounded_count: int = 0,
    as_rag: bool = False,
    audit_event_id: str | None = None,
) -> AiProvenance:
    provider = chat.provider
    # The pure RAG endpoint reports a distinct provider when the live model was
    # grounded by AI Search retrieval.
    if as_rag and provider == "azure_openai":
        provider = "azure_openai_rag"
    return AiProvenance(
        provider=provider,  # type: ignore[arg-type]
        deploymentName=chat.deployment,
        modelName=chat.model,
        apiVersion=chat.api_version,
        liveModelCall=chat.used_live_model,
        fallbackUsed=chat.fallback_used,
        fallbackReason=chat.fallback_reason,
        requestId=chat.request_id,
        promptTokens=chat.prompt_tokens,
        completionTokens=chat.completion_tokens,
        totalTokens=chat.total_tokens,
        latencyMs=chat.latency_ms,
        ragUsed=rag_used,
        searchUsed=search_used,
        groundedSourcesCount=grounded_count,
        auditEventId=audit_event_id,
    )
