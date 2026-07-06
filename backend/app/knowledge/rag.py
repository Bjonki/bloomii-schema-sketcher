"""Grounded RAG synthesis for hardware Q&A.

Answer rules (enforced in the system prompt + post-processing):
  - Always cite retrieved sources; if none are good, say so.
  - Distinguish source-backed facts from recommendations.
  - Never invent exact component specs.
  - Never claim safety / regulatory compliance.
  - Hardware engineering scope only — refuse business questions.
  - Prefer conservative hardware language.
"""

from __future__ import annotations

from ..azure import get_openai_client
from .knowledge_types import (
    AnswerStyle,
    RagAnswer,
    RagQuery,
    RetrievedChunk,
    SearchRequest,
    SourceCitation,
)
from .retrieval import resolve_scope_filters, search_knowledge

_SYSTEM = (
    "You are the Bloomii Hardware Knowledge assistant for a greenhouse sensor "
    "platform (ESP32, soil/temp/humidity/light sensors, PCB, firmware, telemetry, "
    "enclosure). Answer ONLY from the provided source chunks.\n"
    "Rules:\n"
    "1. Always ground claims in the sources and reference them as [n].\n"
    "2. If the sources are insufficient, say so plainly — do not guess.\n"
    "3. Clearly separate SOURCE-BACKED FACTS from RECOMMENDATIONS.\n"
    "4. Never invent exact component specifications, part numbers or values not in the sources.\n"
    "5. Never assert safety, regulatory or compliance conformance.\n"
    "6. Stay strictly within hardware engineering. Refuse business/marketing/pricing questions.\n"
    "7. Use conservative, review-oriented hardware language. Nothing is manufacturing-ready."
)

_STYLE_GUIDANCE = {
    AnswerStyle.CONCISE: "Answer in 2-4 tight sentences.",
    AnswerStyle.ENGINEERING_REVIEW: "Give a structured engineering review: findings, then open questions.",
    AnswerStyle.RISK_ANALYSIS: "Focus on risks: likelihood, impact, and what evidence in the sources supports each.",
    AnswerStyle.ACTION_PLAN: "Return an ordered action plan of concrete, verifiable hardware steps.",
}

_BUSINESS_TERMS = ("pricing", "market", "revenue", "investor", "go-to-market", "gtm", "valuation", "customer acquisition")


def _looks_business(query: str) -> bool:
    q = query.lower()
    return any(term in q for term in _BUSINESS_TERMS)


def run_rag(query: RagQuery) -> RagAnswer:
    if _looks_business(query.query):
        return RagAnswer(
            answer=(
                "This knowledge module answers hardware-engineering questions only. "
                "Business questions (pricing, market, funding, GTM) are out of scope here."
            ),
            citations=[],
            retrievedChunks=[],
            confidence="high",
            limitations=["Question is outside the hardware-engineering scope of this module."],
            suggestedNextActions=[],
            scope=query.scope,
        )

    filters = resolve_scope_filters(query.scope, query.filters, query.revisionId)
    search_req = SearchRequest(
        projectId=query.projectId,
        query=query.query,
        topK=query.topK,
        mode="hybrid",
        filters=filters,
    )
    search = search_knowledge(search_req)
    chunks = search.results

    if not chunks:
        return RagAnswer(
            answer=(
                "No indexed sources matched this question within the selected scope. "
                "Upload and ingest the relevant artifacts (or widen the scope) and try again."
            ),
            citations=[],
            retrievedChunks=[],
            confidence="low",
            limitations=["No source chunks were retrieved for this query/scope."],
            suggestedNextActions=[
                "Upload the relevant datasheet or internal artifact.",
                "Re-run ingestion, then retry the query.",
                "Try scope 'all_revisions' if the answer may live in an earlier revision.",
            ],
            usedFallback=not get_openai_client().configured,
            scope=query.scope,
        )

    context = _build_context(chunks)
    style = _STYLE_GUIDANCE.get(query.answerStyle, _STYLE_GUIDANCE[AnswerStyle.ENGINEERING_REVIEW])
    user = (
        f"Question: {query.query}\n\n"
        f"Answer style: {style}\n\n"
        f"Sources (cite as [n]):\n{context}\n\n"
        "Begin with a one-line direct answer, then details. End with a line "
        "'SOURCES USED:' listing the [n] you relied on."
    )
    client = get_openai_client()
    answer_text = client.chat(_SYSTEM, user)

    citations = _dedupe_citations(chunks)
    confidence = _confidence(chunks)
    limitations = _limitations(chunks, client.configured)
    next_actions = _suggest_actions(query, chunks)

    if query.requireCitations and not citations:
        answer_text += "\n\n[No citations available — treat this as unverified.]"

    return RagAnswer(
        answer=answer_text,
        citations=citations,
        retrievedChunks=chunks,
        confidence=confidence,
        limitations=limitations,
        suggestedNextActions=next_actions,
        usedFallback=not client.configured,
        scope=query.scope,
    )


def _build_context(chunks: list[RetrievedChunk]) -> str:
    parts = []
    for i, c in enumerate(chunks, start=1):
        loc = c.sectionTitle or ""
        if c.pageNumber:
            loc = f"{loc} p.{c.pageNumber}".strip()
        header = f"[{i}] {c.filename} ({c.artifactType.value}{f' — {loc}' if loc else ''})"
        parts.append(f"{header}\n{c.text[:1200]}")
    return "\n\n".join(parts)


def _dedupe_citations(chunks: list[RetrievedChunk]) -> list[SourceCitation]:
    seen: set[tuple[str, str | None, int | None]] = set()
    out: list[SourceCitation] = []
    for c in chunks:
        key = (c.artifactId, c.sectionTitle, c.pageNumber)
        if key in seen:
            continue
        seen.add(key)
        out.append(c.citation)
    return out


def _confidence(chunks: list[RetrievedChunk]) -> str:
    if not chunks:
        return "low"
    top = chunks[0].score
    distinct_artifacts = len({c.artifactId for c in chunks})
    if top >= 0.5 and distinct_artifacts >= 2:
        return "high"
    if top >= 0.2 or distinct_artifacts >= 2:
        return "medium"
    return "low"


def _limitations(chunks: list[RetrievedChunk], model_configured: bool) -> list[str]:
    lims: list[str] = []
    if not model_configured:
        lims.append("No live model configured — answer synthesized by a deterministic fallback.")
    if len({c.artifactId for c in chunks}) == 1:
        lims.append("All evidence comes from a single artifact — corroborate with additional sources.")
    if all(c.score < 0.2 for c in chunks):
        lims.append("Retrieval scores are low — sources may be only loosely related.")
    lims.append("Answers are review sketches, not verified specs, safety or compliance statements.")
    return lims


def _suggest_actions(query: RagQuery, chunks: list[RetrievedChunk]) -> list[str]:
    types = {c.artifactType.value for c in chunks}
    actions: list[str] = []
    if "fmea" in types or "risk" in query.query.lower():
        actions.append("Add an FMEA item for any unmitigated risk surfaced above.")
    if "test_plan" in types or "test" in query.query.lower():
        actions.append("Add a test case to cover the discussed behavior before the next stage.")
    if any(t in types for t in ("datasheet", "component_mapping", "bom")):
        actions.append("Record a component note / confirm the exact part before PCB.")
    if "pcb_constraints" in types or "keepout" in query.query.lower():
        actions.append("Capture a PCB constraint referencing the cited source.")
    if not actions:
        actions.append("Review the cited sources and log any decision or open question.")
    return actions
