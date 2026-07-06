"""RAG retrieval service.

Runs hybrid/vector retrieval over a project's Azure AI Search index (or the
local keyword fallback), then grounds an answer with Azure OpenAI. Enforces the
context-chunk cap for cost control. Always returns citations.
"""

from __future__ import annotations

from ..azure import get_openai_client, get_search_index
from ..config import get_settings
from ..models import AiProvenance, CloudProject, RagCitation, RagQueryResult

_SYSTEM = (
    "You are a hardware engineering assistant for the Bloomii greenhouse sensor "
    "platform. Answer ONLY from the provided context. Be precise about "
    "electronics, sensors, firmware and PCB concerns. If the context is "
    "insufficient, say so. Never claim a design is manufacturing-ready — outputs "
    "are review sketches. Stay strictly within hardware engineering scope."
)


class RagService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.search = get_search_index()
        self.openai = get_openai_client()

    def retrieve(self, project: CloudProject, query: str) -> list[dict]:
        top = self.settings.rag_max_context_chunks
        return self.search.search(project.searchIndexName, query, top)

    def query(self, project: CloudProject, query: str, *, require_live: bool = False) -> RagQueryResult:
        chunks = self.retrieve(project, query)
        citations = [
            RagCitation(
                artifactId=str(c.get("artifactId", "")),
                filename=str(c.get("filename", "unknown")),
                snippet=str(c.get("content", ""))[:280],
                score=float(c.get("@search.score", 0.0)),
            )
            for c in chunks
        ]
        search_used = self.search.configured

        if not chunks:
            # No sources to ground on — this is a deterministic "no data" reply,
            # NOT a fallback masquerading as AI (provenance says so explicitly).
            return RagQueryResult(
                answer=(
                    "No indexed artifacts matched this query. Upload and ingest "
                    "project artifacts (brief, datasheets, exports) to enable grounded answers."
                ),
                citations=[],
                usedFallback=not self.openai.configured,
                aiProvenance=AiProvenance(
                    provider="unknown",
                    liveModelCall=False,
                    fallbackUsed=False,
                    fallbackReason="No indexed sources matched; no model call was made.",
                    ragUsed=True,
                    searchUsed=search_used,
                    groundedSourcesCount=0,
                ),
            )

        context = "\n\n".join(
            f"[{i + 1}] {c.get('filename', 'doc')}\n{str(c.get('content', ''))[:1200]}"
            for i, c in enumerate(chunks)
        )
        user = f"Question: {query}\n\nContext:\n{context}"
        outcome = self.openai.chat_detailed(_SYSTEM, user, require_live=require_live)
        return RagQueryResult(
            answer=outcome.text,
            citations=citations,
            usedFallback=outcome.fallback_used,
            aiProvenance=AiProvenance(
                provider="azure_openai_rag" if outcome.live else "fallback",
                deploymentName=outcome.deployment,
                modelName=outcome.model,
                apiVersion=outcome.api_version,
                liveModelCall=outcome.live,
                fallbackUsed=outcome.fallback_used,
                fallbackReason=outcome.fallback_reason,
                requestId=outcome.request_id,
                promptTokens=outcome.prompt_tokens,
                completionTokens=outcome.completion_tokens,
                totalTokens=outcome.total_tokens,
                latencyMs=outcome.latency_ms,
                ragUsed=True,
                searchUsed=search_used,
                groundedSourcesCount=len(chunks),
            ),
        )


_service: RagService | None = None


def get_rag_service() -> RagService:
    global _service
    if _service is None:
        _service = RagService()
    return _service
